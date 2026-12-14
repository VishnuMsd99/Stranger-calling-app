import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { db } from '../db/adapter';
import { requireAdmin, signAdminToken } from '../middleware/auth';
import { getPlatformSettings, updatePlatformSettings } from '../services/settings';
import { emitToUser } from '../socket';

export const adminRouter = Router();

adminRouter.post('/login', async (req, res) => {
  try {
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    if (body.email.toLowerCase() !== config.adminEmail.toLowerCase() || body.password !== config.adminPassword) {
      res.status(401).json({ error: 'Invalid admin credentials' });
      return;
    }
    const token = signAdminToken(config.adminEmail);
    res.json({ token, email: config.adminEmail });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Login failed' });
  }
});

adminRouter.get('/overview', requireAdmin, async (_req, res) => {
  const [usersStats, activeCalls, revenueRow, pendingKyc, openReports, openAppeals, pendingPayouts, settings] =
    await Promise.all([
      db.queryOne<{
        total_users: number | string;
        online_boys: number | string;
        online_hosts: number | string;
      }>(`SELECT
            COUNT(*) as total_users,
            SUM(CASE WHEN gender = 'MALE' AND is_online = 1 THEN 1 ELSE 0 END) as online_boys,
            SUM(CASE WHEN gender = 'FEMALE' AND is_verified_host = 1 AND is_online = 1 THEN 1 ELSE 0 END) as online_hosts
          FROM users WHERE deleted_at IS NULL`),
      db.query(
        `SELECT c.*, u1.nickname as caller_nickname, u1.public_handle as caller_handle,
                u2.nickname as callee_nickname, u2.public_handle as callee_handle
         FROM calls c
         JOIN users u1 ON u1.id = c.caller_id
         JOIN users u2 ON u2.id = c.callee_id
         WHERE c.status IN ('RINGING', 'ACTIVE')
         ORDER BY c.started_at DESC`
      ),
      db.queryOne<{ total_revenue_paise: number | string | null; total_gst_paise: number | string | null }>(
        "SELECT SUM(amount_inr_paise) as total_revenue_paise, SUM(gst_inr_paise) as total_gst_paise FROM payment_orders WHERE status = 'PAID'"
      ),
      db.query(
        `SELECT hv.*, u.nickname, u.public_handle, u.languages
         FROM host_verifications hv
         JOIN users u ON u.id = hv.user_id
         ORDER BY CASE WHEN hv.status = 'PENDING' THEN 0 ELSE 1 END, hv.created_at DESC
         LIMIT 50`
      ),
      db.query(
        `SELECT r.*, u1.nickname as reporter_nickname, u2.nickname as reported_nickname, u2.trust_score as reported_trust_score, u2.is_banned as reported_is_banned
         FROM reports r
         JOIN users u1 ON u1.id = r.reporter_id
         JOIN users u2 ON u2.id = r.reported_user_id
         ORDER BY CASE WHEN r.status = 'OPEN' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 50`
      ),
      db.query(
        `SELECT a.*, u.nickname, u.public_handle, u.is_banned
         FROM appeals a
         JOIN users u ON u.id = a.user_id
         ORDER BY CASE WHEN a.status = 'OPEN' THEN 0 ELSE 1 END, a.created_at DESC
         LIMIT 50`
      ),
      db.query(
        `SELECT p.*, u.nickname, u.public_handle
         FROM payout_requests p
         JOIN users u ON u.id = p.host_id
         ORDER BY CASE WHEN p.status = 'PENDING' THEN 0 ELSE 1 END, p.created_at DESC
         LIMIT 50`
      ),
      getPlatformSettings(),
    ]);

  res.json({
    kpis: {
      totalUsers: Number(usersStats?.total_users ?? 0),
      onlineBoys: Number(usersStats?.online_boys ?? 0),
      onlineHosts: Number(usersStats?.online_hosts ?? 0),
      activeCallsCount: activeCalls.length,
      totalRevenuePaise: Number(revenueRow?.total_revenue_paise ?? 0),
      totalGstPaise: Number(revenueRow?.total_gst_paise ?? 0),
    },
    activeCalls,
    kycQueue: pendingKyc,
    reports: openReports,
    appeals: openAppeals,
    payouts: pendingPayouts,
    settings,
  });
});

// Live Moderation Kill-Switch (Mandatory Play Store Live Stream/Call Requirement)
adminRouter.post('/calls/:callId/kill', requireAdmin, async (req, res) => {
  const callId = String(req.params.callId);
  const call = await db.queryOne<{ id: string; caller_id: string; callee_id: string }>(
    'SELECT id, caller_id, callee_id FROM calls WHERE id = $1',
    [callId]
  );
  if (!call) {
    res.status(404).json({ error: 'Call not found' });
    return;
  }

  const now = new Date().toISOString();
  await db.withTransaction(async (tx) => {
    await tx.execute("UPDATE calls SET status = 'KILLED', ended_at = $1, end_reason = 'ADMIN_KILL_SWITCH' WHERE id = $2", [
      now,
      call.id,
    ]);
    await tx.execute('UPDATE users SET is_busy = 0 WHERE id IN ($1, $2)', [call.caller_id, call.callee_id]);
  });

  emitToUser(call.caller_id, 'call:force-ended', { callId: call.id, reason: 'ADMIN_KILL_SWITCH' });
  emitToUser(call.callee_id, 'call:force-ended', { callId: call.id, reason: 'ADMIN_KILL_SWITCH' });

  res.json({ killed: true, callId: call.id });
});

// Female Listener/Host KYC Approval
adminRouter.post('/kyc/:kycId/decision', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        decision: z.enum(['APPROVED', 'REJECTED']),
        notes: z.string().max(300).optional(),
      })
      .parse(req.body);

    const kyc = await db.queryOne<{ id: string; user_id: string }>('SELECT id, user_id FROM host_verifications WHERE id = $1', [
      String(req.params.kycId),
    ]);
    if (!kyc) {
      res.status(404).json({ error: 'KYC record not found' });
      return;
    }

    const now = new Date().toISOString();
    await db.withTransaction(async (tx) => {
      await tx.execute(
        'UPDATE host_verifications SET status = $1, reviewer_notes = $2, reviewed_at = $3 WHERE id = $4',
        [body.decision, body.notes ?? '', now, kyc.id]
      );
      await tx.execute(
        'UPDATE users SET kyc_status = $1, is_verified_host = $2 WHERE id = $3',
        [body.decision, body.decision === 'APPROVED' ? 1 : 0, kyc.user_id]
      );
    });

    res.json({ updated: true, decision: body.decision });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'KYC update failed' });
  }
});

// 24h SLA Report Action (Warn / Strike / Ban / Dismiss)
adminRouter.post('/reports/:reportId/resolve', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        action: z.enum(['DISMISS', 'STRIKE_25', 'BAN_USER']),
        notes: z.string().max(300).optional(),
      })
      .parse(req.body);

    const report = await db.queryOne<{ id: string; reported_user_id: string }>(
      'SELECT id, reported_user_id FROM reports WHERE id = $1',
      [String(req.params.reportId)]
    );
    if (!report) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }

    const now = new Date().toISOString();
    await db.withTransaction(async (tx) => {
      await tx.execute(
        `UPDATE reports SET status = $1, admin_action = $2, resolved_at = $3 WHERE id = $4`,
        [body.action === 'DISMISS' ? 'DISMISSED' : 'ACTIONED', `${body.action}: ${body.notes ?? ''}`, now, report.id]
      );
      if (body.action === 'STRIKE_25') {
        await tx.execute('UPDATE users SET trust_score = MAX(0, trust_score - 25) WHERE id = $1', [
          report.reported_user_id,
        ]);
      } else if (body.action === 'BAN_USER') {
        await tx.execute('UPDATE users SET is_banned = 1, is_online = 0, trust_score = 0 WHERE id = $1', [
          report.reported_user_id,
        ]);
      }
    });

    res.json({ resolved: true, action: body.action });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Report action failed' });
  }
});

// Transparent Appeal Resolution
adminRouter.post('/appeals/:appealId/resolve', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        decision: z.enum(['APPROVED', 'REJECTED']),
        response: z.string().max(300).optional(),
      })
      .parse(req.body);

    const appeal = await db.queryOne<{ id: string; user_id: string }>('SELECT id, user_id FROM appeals WHERE id = $1', [
      String(req.params.appealId),
    ]);
    if (!appeal) {
      res.status(404).json({ error: 'Appeal not found' });
      return;
    }

    const now = new Date().toISOString();
    await db.withTransaction(async (tx) => {
      await tx.execute('UPDATE appeals SET status = $1, admin_response = $2, resolved_at = $3 WHERE id = $4', [
        body.decision,
        body.response ?? '',
        now,
        appeal.id,
      ]);
      if (body.decision === 'APPROVED') {
        await tx.execute('UPDATE users SET is_banned = 0, trust_score = 75 WHERE id = $1', [appeal.user_id]);
      }
    });

    res.json({ resolved: true, decision: body.decision });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Appeal resolution failed' });
  }
});

// Approve / Mark Paid Host Payout (RazorpayX / UPI Settlement)
adminRouter.post('/payouts/:payoutId/process', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        status: z.enum(['PAID', 'REJECTED']),
        providerPayoutId: z.string().optional(),
      })
      .parse(req.body);

    const payout = await db.queryOne<{ id: string; host_id: string; gross_paise: number; status: string }>(
      'SELECT id, host_id, gross_paise, status FROM payout_requests WHERE id = $1',
      [String(req.params.payoutId)]
    );
    if (!payout || payout.status !== 'PENDING') {
      res.status(404).json({ error: 'Pending payout request not found' });
      return;
    }

    const now = new Date().toISOString();
    await db.withTransaction(async (tx) => {
      await tx.execute(
        'UPDATE payout_requests SET status = $1, provider_payout_id = $2, processed_at = $3 WHERE id = $4',
        [body.status, body.providerPayoutId ?? `rzpx_${crypto.randomBytes(5).toString('hex')}`, now, payout.id]
      );
      if (body.status === 'REJECTED') {
        await tx.execute('UPDATE users SET host_earnings_paise = host_earnings_paise + $1 WHERE id = $2', [
          payout.gross_paise,
          payout.host_id,
        ]);
      }
    });

    res.json({ processed: true, status: body.status });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Payout processing failed' });
  }
});

// Dynamic Pricing & Commission Settings
adminRouter.put('/settings', requireAdmin, async (req, res) => {
  try {
    const body = z.record(z.string(), z.union([z.string(), z.number()])).parse(req.body);
    const strUpdates: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      strUpdates[k] = String(v);
    }
    const updated = await updatePlatformSettings(strUpdates);
    res.json({ settings: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Settings update failed' });
  }
});

// GST & TDS Finance CSV Export
adminRouter.get('/finance/export', requireAdmin, async (_req, res) => {
  const orders = await db.query<{
    id: string;
    user_id: string;
    provider: string;
    amount_inr_paise: number;
    gst_inr_paise: number;
    coins_credited: number;
    status: string;
    created_at: string;
  }>('SELECT * FROM payment_orders ORDER BY created_at DESC LIMIT 500');

  const lines = ['order_id,user_id,provider,amount_inr,gst_inr,coins_credited,status,created_at'];
  for (const o of orders) {
    lines.push(
      [
        o.id,
        o.user_id,
        o.provider,
        (Number(o.amount_inr_paise) / 100).toFixed(2),
        (Number(o.gst_inr_paise) / 100).toFixed(2),
        o.coins_credited,
        o.status,
        o.created_at,
      ].join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="koode-finance-ledger.csv"');
  res.send(lines.join('\n'));
});

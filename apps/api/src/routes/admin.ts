import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { db } from '../db/adapter';
import { requireAdmin, signAdminToken } from '../middleware/auth';
import { ADMIN_NOTIFICATION_TEMPLATES, broadcastTemplatePush } from '../services/push';
import { getPlatformSettings, updatePlatformSettings } from '../services/settings';
import { broadcastAnnouncement, broadcastHostsChanged, emitToUser } from '../socket';

export const adminRouter = Router();

function getIstDateKeyFromMs(ms = Date.now()): string {
  return new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
}

function getIstDayStartIso(offsetDays = 0): string {
  const istDate = getIstDateKeyFromMs(Date.now() + offsetDays * 86_400_000);
  return new Date(`${istDate}T00:00:00.000+05:30`).toISOString();
}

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
  const todayStartIso = getIstDayStartIso(0);
  const weekStartIso = getIstDayStartIso(-6);
  const todayKey = getIstDateKeyFromMs();

  const [
    usersStats,
    activeCalls,
    recentCalls,
    revenueRow,
    todayRevenueRow,
    callsStatsRow,
    payoutsPaidRow,
    pendingKyc,
    openReports,
    openAppeals,
    pendingPayouts,
    recentOrders,
    coinPacks,
    promoCodes,
    supportTickets,
    deletionRequests,
    usersList,
    hostsList,
    weeklyOrders,
    weeklyCalls,
    settings,
  ] = await Promise.all([
    db.queryOne<{
      total_users: number | string;
      online_boys: number | string;
      online_hosts: number | string;
      verified_hosts: number | string;
      banned_users: number | string;
    }>(`SELECT
          COUNT(*) as total_users,
          SUM(CASE WHEN gender = 'MALE' AND is_online = 1 THEN 1 ELSE 0 END) as online_boys,
          SUM(CASE WHEN gender = 'FEMALE' AND is_verified_host = 1 AND is_online = 1 THEN 1 ELSE 0 END) as online_hosts,
          SUM(CASE WHEN gender = 'FEMALE' AND is_verified_host = 1 THEN 1 ELSE 0 END) as verified_hosts,
          SUM(CASE WHEN is_banned = 1 THEN 1 ELSE 0 END) as banned_users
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
    db.query(
      `SELECT c.id, c.caller_id, c.callee_id, c.call_type, c.match_mode, c.language, c.status,
              c.duration_seconds, c.billable_seconds, c.coins_charged, c.host_earned_paise,
              c.end_reason, c.started_at, c.ended_at,
              u1.nickname as caller_nickname, u1.public_handle as caller_handle,
              u2.nickname as callee_nickname, u2.public_handle as callee_handle
       FROM calls c
       JOIN users u1 ON u1.id = c.caller_id
       JOIN users u2 ON u2.id = c.callee_id
       WHERE c.status IN ('ENDED', 'KILLED', 'MISSED')
       ORDER BY COALESCE(c.ended_at, c.started_at) DESC
       LIMIT 60`
    ),
    db.queryOne<{ total_revenue_paise: number | string | null; total_gst_paise: number | string | null }>(
      "SELECT COALESCE(SUM(amount_inr_paise), 0) as total_revenue_paise, COALESCE(SUM(gst_inr_paise), 0) as total_gst_paise FROM payment_orders WHERE status = 'PAID'"
    ),
    db.queryOne<{ today_revenue_paise: number | string | null }>(
      "SELECT COALESCE(SUM(amount_inr_paise), 0) as today_revenue_paise FROM payment_orders WHERE status = 'PAID' AND created_at >= $1",
      [todayStartIso]
    ),
    db.queryOne<{
      total_calls: number | string | null;
      total_billable_seconds: number | string | null;
      total_host_earned_paise: number | string | null;
    }>(
      `SELECT COUNT(*) as total_calls,
              COALESCE(SUM(billable_seconds), 0) as total_billable_seconds,
              COALESCE(SUM(host_earned_paise), 0) as total_host_earned_paise
       FROM calls`
    ),
    db.queryOne<{ total_paid_paise: number | string | null }>(
      "SELECT COALESCE(SUM(net_paise), 0) as total_paid_paise FROM payout_requests WHERE status = 'PAID'"
    ),
    db.query(
      `SELECT hv.*, u.nickname, u.public_handle, u.languages, u.phone
       FROM host_verifications hv
       JOIN users u ON u.id = hv.user_id
       WHERE u.deleted_at IS NULL
       ORDER BY CASE WHEN hv.status = 'PENDING' THEN 0 ELSE 1 END, hv.created_at DESC
       LIMIT 50`
    ),
    db.query(
      `SELECT r.*, u1.nickname as reporter_nickname, u1.public_handle as reporter_handle,
              u2.nickname as reported_nickname, u2.public_handle as reported_handle,
              u2.trust_score as reported_trust_score, u2.is_banned as reported_is_banned
       FROM reports r
       JOIN users u1 ON u1.id = r.reporter_id
       JOIN users u2 ON u2.id = r.reported_user_id
       WHERE u1.deleted_at IS NULL AND u2.deleted_at IS NULL
       ORDER BY CASE WHEN r.status = 'OPEN' THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT 50`
    ),
    db.query(
      `SELECT a.*, u.nickname, u.public_handle, u.phone, u.is_banned, u.trust_score
       FROM appeals a
       JOIN users u ON u.id = a.user_id
       WHERE u.deleted_at IS NULL
       ORDER BY CASE WHEN a.status = 'OPEN' THEN 0 ELSE 1 END, a.created_at DESC
       LIMIT 50`
    ),
    db.query(
      `SELECT p.*, u.nickname, u.public_handle, u.phone
       FROM payout_requests p
       JOIN users u ON u.id = p.host_id
       WHERE u.deleted_at IS NULL
       ORDER BY CASE WHEN p.status = 'PENDING' THEN 0 ELSE 1 END, p.created_at DESC
       LIMIT 50`
    ),
    db.query(
      `SELECT po.*, u.nickname, u.public_handle, u.phone, cp.title as pack_title
       FROM payment_orders po
       JOIN users u ON u.id = po.user_id
       LEFT JOIN coin_packs cp ON cp.id = po.pack_id
       WHERE u.deleted_at IS NULL
       ORDER BY po.created_at DESC
       LIMIT 50`
    ),
    db.query(
      `SELECT * FROM coin_packs
       WHERE NOT (id IN ('pack-welcome', 'pack-starter', 'pack-popular', 'pack-value', 'pack-vip') AND is_active = 0)
       ORDER BY price_inr_paise ASC`
    ),
    db.query('SELECT * FROM promo_codes ORDER BY created_at DESC LIMIT 50'),
    db.query(
      `SELECT st.*, u.nickname, u.public_handle, u.phone
       FROM support_tickets st
       JOIN users u ON u.id = st.user_id
       WHERE u.deleted_at IS NULL
       ORDER BY CASE WHEN st.status = 'OPEN' THEN 0 ELSE 1 END, st.created_at DESC
       LIMIT 50`
    ),
    db.query('SELECT * FROM deletion_requests ORDER BY created_at DESC LIMIT 30'),
    db.query(
      `SELECT id, phone, public_handle, nickname, gender, role, languages, bio, availability_hours,
              is_verified_host, kyc_status, coin_balance, host_earnings_paise, trust_score,
              is_online, is_busy, is_banned, created_at
       FROM users
       WHERE deleted_at IS NULL
       ORDER BY is_online DESC, created_at DESC
       LIMIT 100`
    ),
    db.query(
      `SELECT id, phone, public_handle, nickname, gender, role, languages, bio, availability_hours,
              is_verified_host, kyc_status, coin_balance, host_earnings_paise, trust_score,
              is_online, is_busy, is_banned, created_at
       FROM users
       WHERE gender = 'FEMALE' AND deleted_at IS NULL
       ORDER BY is_online DESC, CASE WHEN kyc_status = 'PENDING' THEN 0 ELSE 1 END, is_verified_host DESC, created_at DESC
       LIMIT 60`
    ),
    db.query<{
      id: string;
      user_id: string;
      nickname: string;
      public_handle: string;
      pack_title: string | null;
      provider: string;
      amount_inr_paise: number | string;
      gst_inr_paise: number | string;
      coins_credited: number | string;
      status: string;
      created_at: string;
    }>(
      `SELECT po.id, po.user_id, po.provider, po.amount_inr_paise, po.gst_inr_paise, po.coins_credited, po.status, po.created_at,
              u.nickname, u.public_handle, cp.title as pack_title
       FROM payment_orders po
       JOIN users u ON u.id = po.user_id
       LEFT JOIN coin_packs cp ON cp.id = po.pack_id
       WHERE po.created_at >= $1 AND u.deleted_at IS NULL
       ORDER BY po.created_at DESC`,
      [weekStartIso]
    ),
    db.query<{
      caller_id: string;
      callee_id: string;
      duration_seconds: number | string;
      billable_seconds: number | string;
      coins_charged: number | string;
      host_earned_paise: number | string;
      status: string;
      started_at: string;
      caller_nickname: string;
      caller_handle: string;
      callee_nickname: string;
      callee_handle: string;
    }>(
      `SELECT c.caller_id, c.callee_id, c.duration_seconds, c.billable_seconds, c.coins_charged,
              c.host_earned_paise, c.status, c.started_at,
              u1.nickname as caller_nickname, u1.public_handle as caller_handle,
              u2.nickname as callee_nickname, u2.public_handle as callee_handle
       FROM calls c
       JOIN users u1 ON u1.id = c.caller_id
       JOIN users u2 ON u2.id = c.callee_id
       WHERE c.started_at >= $1`,
      [weekStartIso]
    ),
    getPlatformSettings(),
  ]);

  const dailyMap = new Map<string, { revenuePaise: number; callSeconds: number; callsCount: number }>();
  const orderedDays: Array<{ date: string; label: string }> = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const key = getIstDateKeyFromMs(Date.now() + offset * 86_400_000);
    dailyMap.set(key, { revenuePaise: 0, callSeconds: 0, callsCount: 0 });
    orderedDays.push({ date: key, label: key.slice(5) });
  }

  const createEmptyPeriod = () => ({
    revenuePaise: 0,
    gstPaise: 0,
    rechargeCount: 0,
    callsCount: 0,
    completedCallsCount: 0,
    missedCallsCount: 0,
    talkSeconds: 0,
    billableSeconds: 0,
    coinsCharged: 0,
    hostEarnedPaise: 0,
    platformNetPaise: 0,
  });
  const todayStats = createEmptyPeriod();
  const weeklyStats = createEmptyPeriod();
  const todayOrders: typeof weeklyOrders = [];

  for (const ord of weeklyOrders) {
    if (ord.status !== 'PAID') continue;
    const rev = Number(ord.amount_inr_paise || 0);
    const gst = Number(ord.gst_inr_paise || 0);
    const key = getIstDateKeyFromMs(new Date(ord.created_at).getTime());
    const bucket = dailyMap.get(key);
    if (bucket) bucket.revenuePaise += rev;

    weeklyStats.revenuePaise += rev;
    weeklyStats.gstPaise += gst;
    weeklyStats.rechargeCount += 1;
    if (key === todayKey) {
      todayStats.revenuePaise += rev;
      todayStats.gstPaise += gst;
      todayStats.rechargeCount += 1;
      todayOrders.push(ord);
    }
  }

  type TalkLeader = {
    userId: string;
    nickname: string;
    publicHandle: string;
    callsCount: number;
    totalSeconds: number;
    amountValue: number;
  };
  const hostWeekMap = new Map<string, TalkLeader>();
  const hostTodayMap = new Map<string, TalkLeader>();
  const callerWeekMap = new Map<string, TalkLeader>();
  const callerTodayMap = new Map<string, TalkLeader>();

  const bumpLeader = (
    map: Map<string, TalkLeader>,
    userId: string,
    nickname: string,
    publicHandle: string,
    sec: number,
    amountDelta: number
  ) => {
    const prev = map.get(userId) ?? {
      userId,
      nickname,
      publicHandle,
      callsCount: 0,
      totalSeconds: 0,
      amountValue: 0,
    };
    prev.callsCount += 1;
    prev.totalSeconds += sec;
    prev.amountValue += amountDelta;
    map.set(userId, prev);
  };

  for (const call of weeklyCalls) {
    const key = getIstDateKeyFromMs(new Date(call.started_at).getTime());
    const dur = Number(call.duration_seconds || 0);
    const billSec = Number(call.billable_seconds || 0);
    const coins = Number(call.coins_charged || 0);
    const earned = Number(call.host_earned_paise || 0);
    const isCompleted = call.status === 'ENDED' || call.status === 'KILLED';
    const isMissed = call.status === 'MISSED';

    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.callSeconds += billSec;
      bucket.callsCount += 1;
    }

    weeklyStats.callsCount += 1;
    if (isCompleted) weeklyStats.completedCallsCount += 1;
    if (isMissed) weeklyStats.missedCallsCount += 1;
    weeklyStats.talkSeconds += dur;
    weeklyStats.billableSeconds += billSec;
    weeklyStats.coinsCharged += coins;
    weeklyStats.hostEarnedPaise += earned;

    if (key === todayKey) {
      todayStats.callsCount += 1;
      if (isCompleted) todayStats.completedCallsCount += 1;
      if (isMissed) todayStats.missedCallsCount += 1;
      todayStats.talkSeconds += dur;
      todayStats.billableSeconds += billSec;
      todayStats.coinsCharged += coins;
      todayStats.hostEarnedPaise += earned;
    }

    if (dur > 0) {
      bumpLeader(hostWeekMap, call.callee_id, call.callee_nickname, call.callee_handle, dur, earned);
      bumpLeader(callerWeekMap, call.caller_id, call.caller_nickname, call.caller_handle, dur, coins);
      if (key === todayKey) {
        bumpLeader(hostTodayMap, call.callee_id, call.callee_nickname, call.callee_handle, dur, earned);
        bumpLeader(callerTodayMap, call.caller_id, call.caller_nickname, call.caller_handle, dur, coins);
      }
    }
  }

  todayStats.platformNetPaise = todayStats.revenuePaise - todayStats.hostEarnedPaise;
  weeklyStats.platformNetPaise = weeklyStats.revenuePaise - weeklyStats.hostEarnedPaise;

  const sortLeaders = (map: Map<string, TalkLeader>, kind: 'host' | 'caller') =>
    [...map.values()]
      .sort((a, b) => b.totalSeconds - a.totalSeconds || b.amountValue - a.amountValue)
      .slice(0, 8)
      .map((item) => ({
        userId: item.userId,
        nickname: item.nickname,
        publicHandle: item.publicHandle,
        callsCount: item.callsCount,
        totalSeconds: item.totalSeconds,
        totalMinutes: Math.floor(item.totalSeconds / 60),
        ...(kind === 'host' ? { earnedPaise: item.amountValue } : { coinsSpent: item.amountValue }),
      }));

  const dailyMetrics = orderedDays.map((d) => {
    const bucket = dailyMap.get(d.date)!;
    return {
      date: d.date,
      label: d.label,
      revenuePaise: bucket.revenuePaise,
      callMinutes: Math.round(bucket.callSeconds / 60),
      callsCount: bucket.callsCount,
    };
  });

  res.json({
    kpis: {
      totalUsers: Number(usersStats?.total_users ?? 0),
      onlineBoys: Number(usersStats?.online_boys ?? 0),
      onlineHosts: Number(usersStats?.online_hosts ?? 0),
      verifiedHosts: Number(usersStats?.verified_hosts ?? 0),
      bannedUsers: Number(usersStats?.banned_users ?? 0),
      activeCallsCount: activeCalls.length,
      totalRevenuePaise: Number(revenueRow?.total_revenue_paise ?? 0),
      todayRevenuePaise: todayStats.revenuePaise || Number(todayRevenueRow?.today_revenue_paise ?? 0),
      todayRechargeCount: todayStats.rechargeCount,
      totalGstPaise: Number(revenueRow?.total_gst_paise ?? 0),
      totalCallsCount: Number(callsStatsRow?.total_calls ?? 0),
      totalBillableMinutes: Math.floor(Number(callsStatsRow?.total_billable_seconds ?? 0) / 60),
      totalHostEarnedPaise: Number(callsStatsRow?.total_host_earned_paise ?? 0),
      totalPayoutsPaidPaise: Number(payoutsPaidRow?.total_paid_paise ?? 0),
    },
    periodStats: {
      today: todayStats,
      weekly: weeklyStats,
    },
    leaderboards: {
      topHostsToday: sortLeaders(hostTodayMap, 'host'),
      topHostsWeekly: sortLeaders(hostWeekMap, 'host'),
      topCallersToday: sortLeaders(callerTodayMap, 'caller'),
      topCallersWeekly: sortLeaders(callerWeekMap, 'caller'),
    },
    activeCalls,
    recentCalls,
    kycQueue: pendingKyc,
    reports: openReports,
    appeals: openAppeals,
    payouts: pendingPayouts,
    recentOrders,
    todayOrders,
    coinPacks,
    promoCodes,
    supportTickets,
    deletionRequests,
    users: usersList,
    hosts: hostsList,
    dailyMetrics,
    settings,
  });
});

// User Call & Ledger Detail Drawer
adminRouter.get('/users/:userId/details', requireAdmin, async (req, res) => {
  const userId = String(req.params.userId);
  const user = await db.queryOne(
    `SELECT id, phone, public_handle, nickname, gender, role, languages, bio, availability_hours,
            is_verified_host, kyc_status, coin_balance, host_earnings_paise, trust_score,
            is_online, is_busy, is_banned, created_at
     FROM users
     WHERE id = $1 AND deleted_at IS NULL`,
    [userId]
  );
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const [recentCalls, orders, transactions, referralRow] = await Promise.all([
    db.query(
      `SELECT c.id, c.call_type, c.duration_seconds, c.billable_seconds, c.coins_charged,
              c.host_earned_paise, c.status, c.end_reason, c.started_at,
              u1.nickname as caller_nickname, u2.nickname as callee_nickname
       FROM calls c
       JOIN users u1 ON u1.id = c.caller_id
       JOIN users u2 ON u2.id = c.callee_id
       WHERE c.caller_id = $1 OR c.callee_id = $1
       ORDER BY c.started_at DESC
       LIMIT 20`,
      [userId]
    ),
    db.query(
      `SELECT po.id, po.provider, po.amount_inr_paise, po.coins_credited, po.status, po.created_at,
              cp.title as pack_title
       FROM payment_orders po
       LEFT JOIN coin_packs cp ON cp.id = po.pack_id
       WHERE po.user_id = $1
       ORDER BY po.created_at DESC
       LIMIT 15`,
      [userId]
    ),
    db.query(
      'SELECT id, ledger_type, tx_type, amount, description, created_at FROM wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
      [userId]
    ),
    db.queryOne<{ cnt: number | string }>(
      'SELECT COUNT(*) AS cnt FROM referral_redemptions WHERE inviter_id = $1',
      [userId]
    ),
  ]);

  res.json({
    user,
    recentCalls,
    orders,
    transactions,
    invitedCount: Number(referralRow?.cnt ?? 0),
  });
});

// Search & Filter Users Directory
adminRouter.get('/users', requireAdmin, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';

  const whereClauses: string[] = ['deleted_at IS NULL'];
  const params: unknown[] = [];

  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    whereClauses.push(
      `(LOWER(nickname) LIKE LOWER($${idx}) OR LOWER(public_handle) LIKE LOWER($${idx}) OR phone LIKE $${idx})`
    );
  }

  if (filter === 'online') {
    whereClauses.push('is_online = 1');
  } else if (filter === 'hosts') {
    whereClauses.push("gender = 'FEMALE'");
  } else if (filter === 'callers') {
    whereClauses.push("gender = 'MALE'");
  } else if (filter === 'suspended') {
    whereClauses.push('is_banned = 1');
  }

  const users = await db.query(
    `SELECT id, phone, public_handle, nickname, gender, role, languages, bio, availability_hours,
            is_verified_host, kyc_status, coin_balance, host_earnings_paise, trust_score,
            is_online, is_busy, is_banned, created_at
     FROM users
     WHERE ${whereClauses.join(' AND ')}
     ORDER BY is_online DESC, created_at DESC
     LIMIT 150`,
    params
  );

  res.json({ users });
});

// User Management Actions (Adjust Coins, Ban/Unban, Verify/Revoke Host, Force Offline, Reset Trust)
adminRouter.post('/users/:userId/action', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        action: z.enum([
          'ADJUST_COINS',
          'SET_COINS',
          'BAN',
          'UNBAN',
          'VERIFY_HOST',
          'REVOKE_HOST',
          'FORCE_OFFLINE',
          'RESET_TRUST',
        ]),
        coinDelta: z.number().int().min(-100000).max(100000).optional(),
        coinBalance: z.number().int().min(0).max(1000000).optional(),
        reason: z.string().max(200).optional(),
      })
      .parse(req.body);

    const userId = String(req.params.userId);
    const user = await db.queryOne<{
      id: string;
      gender: string;
      coin_balance: number;
      nickname: string;
      deleted_at: string | null;
    }>('SELECT id, gender, coin_balance, nickname, deleted_at FROM users WHERE id = $1', [userId]);

    if (!user || user.deleted_at) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const now = new Date().toISOString();

    if (body.action === 'ADJUST_COINS') {
      const delta = body.coinDelta ?? 0;
      if (delta === 0) {
        res.status(400).json({ error: 'Provide a non-zero coin adjustment' });
        return;
      }
      const nextBalance = Math.max(0, Number(user.coin_balance) + delta);
      const appliedDelta = nextBalance - Number(user.coin_balance);

      await db.withTransaction(async (tx) => {
        await tx.execute('UPDATE users SET coin_balance = $1 WHERE id = $2', [nextBalance, user.id]);
        await tx.execute(
          `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
           VALUES ($1, $2, 'COIN', 'ADMIN_ADJUST', $3, $4, $5, $6)`,
          [
            crypto.randomUUID(),
            user.id,
            appliedDelta,
            'admin',
            body.reason?.trim() || `Admin coin adjustment (${appliedDelta > 0 ? '+' : ''}${appliedDelta})`,
            now,
          ]
        );
      });

      emitToUser(user.id, 'wallet:updated', { coinBalance: nextBalance });
      res.json({ updated: true, action: body.action, coinBalance: nextBalance });
      return;
    }

    if (body.action === 'SET_COINS') {
      const targetBalance = body.coinBalance;
      if (targetBalance === undefined || Number.isNaN(targetBalance) || targetBalance < 0) {
        res.status(400).json({ error: 'Provide a valid non-negative coin balance' });
        return;
      }
      const nextBalance = Math.max(0, Math.round(targetBalance));
      const appliedDelta = nextBalance - Number(user.coin_balance);

      await db.withTransaction(async (tx) => {
        await tx.execute('UPDATE users SET coin_balance = $1 WHERE id = $2', [nextBalance, user.id]);
        if (appliedDelta !== 0) {
          await tx.execute(
            `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
             VALUES ($1, $2, 'COIN', 'ADMIN_ADJUST', $3, $4, $5, $6)`,
            [
              crypto.randomUUID(),
              user.id,
              appliedDelta,
              'admin',
              body.reason?.trim() || `Admin set balance to ${nextBalance}c`,
              now,
            ]
          );
        }
      });

      emitToUser(user.id, 'wallet:updated', { coinBalance: nextBalance });
      res.json({ updated: true, action: body.action, coinBalance: nextBalance });
      return;
    }

    if (body.action === 'BAN') {
      await db.execute('UPDATE users SET is_banned = 1, is_online = 0, is_busy = 0, trust_score = 0 WHERE id = $1', [
        user.id,
      ]);
      emitToUser(user.id, 'call:force-ended', { callId: '', reason: 'ACCOUNT_SUSPENDED' });
      broadcastHostsChanged();
    } else if (body.action === 'UNBAN') {
      await db.execute('UPDATE users SET is_banned = 0, trust_score = 75 WHERE id = $1', [user.id]);
      broadcastHostsChanged();
    } else if (body.action === 'VERIFY_HOST') {
      if (user.gender !== 'FEMALE') {
        res.status(400).json({ error: 'Only female accounts can be marked as verified hosts' });
        return;
      }
      await db.execute("UPDATE users SET is_verified_host = 1, kyc_status = 'APPROVED' WHERE id = $1", [user.id]);
      broadcastHostsChanged();
    } else if (body.action === 'REVOKE_HOST') {
      await db.execute("UPDATE users SET is_verified_host = 0, kyc_status = 'REJECTED', is_online = 0 WHERE id = $1", [
        user.id,
      ]);
      broadcastHostsChanged();
    } else if (body.action === 'FORCE_OFFLINE') {
      await db.execute('UPDATE users SET is_online = 0, is_busy = 0 WHERE id = $1', [user.id]);
      broadcastHostsChanged();
    } else if (body.action === 'RESET_TRUST') {
      await db.execute('UPDATE users SET trust_score = 100 WHERE id = $1', [user.id]);
    }

    res.json({ updated: true, action: body.action });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'User action failed' });
  }
});

// Full User / Host Profile & Balance Editor
adminRouter.post('/users/:userId/edit', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        nickname: z.string().trim().min(2).max(30).optional(),
        gender: z.enum(['MALE', 'FEMALE']).optional(),
        bio: z.string().max(300).optional(),
        languages: z.array(z.string().trim().min(1).max(16)).min(1).max(8).optional(),
        availabilityHours: z.string().max(80).optional(),
        coinBalance: z.number().int().min(0).max(5000000).optional(),
        hostEarningsPaise: z.number().int().min(0).max(500000000).optional(),
        trustScore: z.number().int().min(0).max(100).optional(),
        isVerifiedHost: z.boolean().optional(),
        isOnline: z.boolean().optional(),
        isBanned: z.boolean().optional(),
      })
      .parse(req.body);

    const userId = String(req.params.userId);
    const existing = await db.queryOne<{
      id: string;
      nickname: string;
      gender: 'MALE' | 'FEMALE';
      role: 'CALLER' | 'HOST' | 'ADMIN';
      bio: string;
      languages: string;
      availability_hours: string;
      coin_balance: number | string;
      host_earnings_paise: number | string;
      trust_score: number | string;
      is_verified_host: number | string;
      kyc_status: string;
      is_online: number | string;
      is_banned: number | string;
      deleted_at: string | null;
    }>('SELECT * FROM users WHERE id = $1', [userId]);

    if (!existing || existing.deleted_at) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const nextGender = body.gender ?? existing.gender;
    const nextRole =
      existing.role === 'ADMIN' ? 'ADMIN' : nextGender === 'FEMALE' ? 'HOST' : 'CALLER';
    const nextNickname = body.nickname ?? existing.nickname;
    const nextBio = body.bio ?? existing.bio;
    const nextLanguages = body.languages ? JSON.stringify(body.languages) : existing.languages;
    const nextAvail = body.availabilityHours ?? existing.availability_hours;
    const prevCoins = Number(existing.coin_balance || 0);
    const nextCoins = body.coinBalance ?? prevCoins;
    const prevEarn = Number(existing.host_earnings_paise || 0);
    const nextEarn = body.hostEarningsPaise ?? prevEarn;
    const nextTrust = body.trustScore ?? Number(existing.trust_score || 100);
    const nextBanned = body.isBanned !== undefined ? (body.isBanned ? 1 : 0) : Number(existing.is_banned || 0);
    const nextVerified =
      nextGender === 'FEMALE'
        ? body.isVerifiedHost !== undefined
          ? body.isVerifiedHost
            ? 1
            : 0
          : Number(existing.is_verified_host || 0)
        : 0;
    const nextKycStatus =
      nextVerified === 1
        ? 'APPROVED'
        : nextGender === 'FEMALE' && body.isVerifiedHost === false
          ? 'NONE'
          : existing.kyc_status;
    const nextOnline =
      nextBanned === 1
        ? 0
        : body.isOnline !== undefined
          ? body.isOnline
            ? 1
            : 0
          : Number(existing.is_online || 0);

    const now = new Date().toISOString();
    await db.withTransaction(async (tx) => {
      await tx.execute(
        `UPDATE users
         SET nickname = $1,
             gender = $2,
             role = $3,
             bio = $4,
             languages = $5,
             availability_hours = $6,
             coin_balance = $7,
             host_earnings_paise = $8,
             trust_score = $9,
             is_verified_host = $10,
             kyc_status = $11,
             is_online = $12,
             is_banned = $13,
             is_busy = CASE WHEN $13 = 1 THEN 0 ELSE is_busy END
         WHERE id = $14`,
        [
          nextNickname,
          nextGender,
          nextRole,
          nextBio,
          nextLanguages,
          nextAvail,
          nextCoins,
          nextEarn,
          nextTrust,
          nextVerified,
          nextKycStatus,
          nextOnline,
          nextBanned,
          userId,
        ]
      );

      if (nextCoins !== prevCoins) {
        await tx.execute(
          `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
           VALUES ($1, $2, 'COIN', 'ADMIN_ADJUST', $3, 'admin-edit', $4, $5)`,
          [crypto.randomUUID(), userId, nextCoins - prevCoins, `Admin set coin balance to ${nextCoins}c`, now]
        );
      }

      if (nextEarn !== prevEarn) {
        await tx.execute(
          `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
           VALUES ($1, $2, 'HOST_EARNING', 'ADMIN_ADJUST', $3, 'admin-edit', $4, $5)`,
          [
            crypto.randomUUID(),
            userId,
            nextEarn - prevEarn,
            `Admin adjusted host earnings to ₹${(nextEarn / 100).toFixed(2)}`,
            now,
          ]
        );
      }
    });

    if (nextCoins !== prevCoins || nextEarn !== prevEarn) {
      emitToUser(userId, 'wallet:updated', { coinBalance: nextCoins, hostEarningsPaise: nextEarn });
    }
    if (nextBanned === 1 && Number(existing.is_banned || 0) === 0) {
      emitToUser(userId, 'call:force-ended', { callId: '', reason: 'ACCOUNT_SUSPENDED' });
    }
    broadcastHostsChanged();

    res.json({ updated: true, coinBalance: nextCoins, hostEarningsPaise: nextEarn });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user details' });
  }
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
  broadcastHostsChanged();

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

    broadcastHostsChanged();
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
        const target = await tx.queryOne<{ trust_score: number }>('SELECT trust_score FROM users WHERE id = $1', [
          report.reported_user_id,
        ]);
        const nextScore = Math.max(0, Number(target?.trust_score ?? 100) - 25);
        await tx.execute('UPDATE users SET trust_score = $1 WHERE id = $2', [nextScore, report.reported_user_id]);
      } else if (body.action === 'BAN_USER') {
        await tx.execute('UPDATE users SET is_banned = 1, is_online = 0, is_busy = 0, trust_score = 0 WHERE id = $1', [
          report.reported_user_id,
        ]);
      }
    });

    if (body.action === 'BAN_USER') {
      broadcastHostsChanged();
    }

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

// Resolve Account Deletion Request Log
adminRouter.post('/deletion-requests/:reqId/resolve', requireAdmin, async (req, res) => {
  try {
    const body = z.object({ status: z.enum(['PROCESSED', 'DISMISSED']) }).parse(req.body);
    await db.execute('UPDATE deletion_requests SET status = $1 WHERE id = $2', [
      body.status,
      String(req.params.reqId),
    ]);
    res.json({ updated: true, status: body.status });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Deletion request update failed' });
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
        [
          body.status,
          body.providerPayoutId?.trim() || `rzpx_${crypto.randomBytes(5).toString('hex')}`,
          now,
          payout.id,
        ]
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

// Create & Manage Coin Packs
adminRouter.post('/packs', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        title: z.string().min(2).max(50),
        coins: z.number().int().min(10).max(500000),
        bonusCoins: z.number().int().min(0).max(500000),
        priceInrPaise: z.number().int().min(100).max(10000000),
        originalPriceInrPaise: z.number().int().min(0).max(10000000).optional(),
        playSku: z.string().min(2).max(60),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);

    const id = `pack-${crypto.randomBytes(4).toString('hex')}`;
    await db.execute(
      `INSERT INTO coin_packs (id, title, coins, bonus_coins, price_inr_paise, original_price_inr_paise, play_sku, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        body.title.trim(),
        body.coins,
        body.bonusCoins,
        body.priceInrPaise,
        body.originalPriceInrPaise ?? 0,
        body.playSku.trim(),
        body.isActive === false ? 0 : 1,
      ]
    );
    res.json({ created: true, id });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create pack' });
  }
});

adminRouter.put('/packs/:packId', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        title: z.string().min(2).max(50),
        coins: z.number().int().min(10).max(500000),
        bonusCoins: z.number().int().min(0).max(500000),
        priceInrPaise: z.number().int().min(100).max(10000000),
        originalPriceInrPaise: z.number().int().min(0).max(10000000).optional(),
        playSku: z.string().min(2).max(60),
        isActive: z.boolean(),
      })
      .parse(req.body);

    await db.execute(
      `UPDATE coin_packs
       SET title = $1, coins = $2, bonus_coins = $3, price_inr_paise = $4, original_price_inr_paise = $5, play_sku = $6, is_active = $7
       WHERE id = $8`,
      [
        body.title.trim(),
        body.coins,
        body.bonusCoins,
        body.priceInrPaise,
        body.originalPriceInrPaise ?? 0,
        body.playSku.trim(),
        body.isActive ? 1 : 0,
        String(req.params.packId),
      ]
    );
    res.json({ updated: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update pack' });
  }
});

adminRouter.delete('/packs/:packId', requireAdmin, async (req, res) => {
  try {
    const packId = String(req.params.packId);
    const ref = await db.queryOne<{ cnt: number | string }>(
      'SELECT COUNT(*) AS cnt FROM payment_orders WHERE pack_id = $1',
      [packId]
    );
    if (Number(ref?.cnt ?? 0) === 0) {
      await db.execute('DELETE FROM coin_packs WHERE id = $1', [packId]);
      res.json({ deleted: true, archived: false });
    } else {
      await db.execute('UPDATE coin_packs SET is_active = 0 WHERE id = $1', [packId]);
      res.json({ deleted: false, archived: true });
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete pack' });
  }
});

// Create & Toggle Promo Codes
adminRouter.post('/promos', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        code: z.string().min(3).max(24),
        bonusCoins: z.number().int().min(5).max(50000),
        maxUses: z.number().int().min(1).max(100000),
      })
      .parse(req.body);

    const cleanCode = body.code.replace(/[^A-Z0-9_-]/gi, '').toUpperCase();
    if (cleanCode.length < 3) {
      res.status(400).json({ error: 'Promo code must be at least 3 alphanumeric characters' });
      return;
    }

    const id = `promo-${crypto.randomBytes(4).toString('hex')}`;
    await db.execute(
      `INSERT INTO promo_codes (id, code, bonus_coins, max_uses, used_count, is_active, created_at)
       VALUES ($1, $2, $3, $4, 0, 1, $5)`,
      [id, cleanCode, body.bonusCoins, body.maxUses, new Date().toISOString()]
    );
    res.json({ created: true, id, code: cleanCode });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create promo code' });
  }
});

adminRouter.post('/promos/:promoId/toggle', requireAdmin, async (req, res) => {
  const promoId = String(req.params.promoId);
  const row = await db.queryOne<{ is_active: number }>('SELECT is_active FROM promo_codes WHERE id = $1', [promoId]);
  if (!row) {
    res.status(404).json({ error: 'Promo code not found' });
    return;
  }
  const nextActive = row.is_active ? 0 : 1;
  await db.execute('UPDATE promo_codes SET is_active = $1 WHERE id = $2', [nextActive, promoId]);
  res.json({ updated: true, isActive: Boolean(nextActive) });
});

// Reply & Resolve Support Ticket
adminRouter.post('/support/:ticketId/reply', requireAdmin, async (req, res) => {
  try {
    const body = z.object({ reply: z.string().min(2).max(500) }).parse(req.body);
    await db.execute(
      "UPDATE support_tickets SET admin_reply = $1, status = 'RESOLVED', resolved_at = $2 WHERE id = $3",
      [body.reply.trim(), new Date().toISOString(), String(req.params.ticketId)]
    );
    res.json({ resolved: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reply to ticket' });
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
    broadcastAnnouncement({ text: updated.announcementText, active: updated.announcementActive });
    res.json({ settings: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Settings update failed' });
  }
});

// Notification Templates & FCM Broadcast
adminRouter.get('/notifications/templates', requireAdmin, (_req, res) => {
  res.json({ templates: ADMIN_NOTIFICATION_TEMPLATES });
});

adminRouter.post('/notifications/send', requireAdmin, async (req, res) => {
  try {
    const body = z
      .object({
        audience: z.enum(['ALL', 'MALE', 'FEMALE']).default('ALL'),
        title: z.string().trim().min(2).max(120),
        body: z.string().trim().min(2).max(280),
        templateId: z.string().trim().max(40).optional(),
      })
      .parse(req.body);

    const result = await broadcastTemplatePush(body);
    for (const uid of result.userIds) {
      emitToUser(uid, 'push:notice', {
        type: 'ADMIN_TEMPLATE',
        templateId: body.templateId ?? 'custom',
        title: body.title,
        body: body.body,
      });
    }
    res.json({
      sent: true,
      audience: body.audience,
      targetUsers: result.targetUsers,
      tokenUsers: result.tokenUsers,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send notification' });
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
  res.setHeader('Content-Disposition', 'attachment; filename="finance-ledger.csv"');
  res.send(lines.join('\n'));
});

// Call Logs CSV Export
adminRouter.get('/calls/export', requireAdmin, async (_req, res) => {
  const calls = await db.query<{
    id: string;
    caller_handle: string;
    callee_handle: string;
    call_type: string;
    match_mode: string;
    language: string;
    status: string;
    duration_seconds: number;
    billable_seconds: number;
    coins_charged: number;
    host_earned_paise: number;
    end_reason: string | null;
    started_at: string;
    ended_at: string | null;
  }>(
    `SELECT c.id, u1.public_handle as caller_handle, u2.public_handle as callee_handle,
            c.call_type, c.match_mode, c.language, c.status, c.duration_seconds, c.billable_seconds,
            c.coins_charged, c.host_earned_paise, c.end_reason, c.started_at, c.ended_at
     FROM calls c
     JOIN users u1 ON u1.id = c.caller_id
     JOIN users u2 ON u2.id = c.callee_id
     ORDER BY c.started_at DESC
     LIMIT 1000`
  );

  const lines = [
    'call_id,caller_handle,callee_handle,call_type,match_mode,language,status,duration_sec,billable_sec,coins_charged,host_earned_inr,end_reason,started_at,ended_at',
  ];
  for (const c of calls) {
    lines.push(
      [
        c.id,
        c.caller_handle,
        c.callee_handle,
        c.call_type,
        c.match_mode,
        c.language,
        c.status,
        c.duration_seconds,
        c.billable_seconds,
        c.coins_charged,
        (Number(c.host_earned_paise) / 100).toFixed(2),
        c.end_reason ?? '',
        c.started_at,
        c.ended_at ?? '',
      ].join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="call-logs.csv"');
  res.send(lines.join('\n'));
});

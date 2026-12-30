import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { db } from '../db/adapter';
import { AuthenticatedRequest, requireUser, signUserToken } from '../middleware/auth';
import {
  completeOtpRegistration,
  loginOrCreateVerifiedPhoneUser,
  loginWithGoogleIdToken,
  normalizePhone,
  sendOtp,
  verifyOtpAndLogin,
} from '../services/auth';
import { toSelfProfile, UserRow } from '../types';

export const authRouter = Router();

const truecallerSessions = new Map<
  string,
  { status: 'PENDING' | 'VERIFIED' | 'REJECTED'; token?: string; user?: ReturnType<typeof toSelfProfile>; createdAt: number }
>();

function pruneTruecallerSessions() {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [k, v] of truecallerSessions.entries()) {
    if (v.createdAt < cutoff) truecallerSessions.delete(k);
  }
}

function isAllowedTruecallerEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && (parsed.hostname === 'truecaller.com' || parsed.hostname.endsWith('.truecaller.com'));
  } catch {
    return false;
  }
}

authRouter.post('/truecaller/callback', async (req, res) => {
  pruneTruecallerSessions();
  const body = req.body as {
    requestId?: string;
    accessToken?: string;
    endpoint?: string;
    status?: string;
    gender?: 'MALE' | 'FEMALE';
  };
  const requestId = typeof body?.requestId === 'string' ? body.requestId.trim() : '';
  if (!requestId) {
    res.status(400).json({ error: 'Missing requestId' });
    return;
  }

  if (body?.status === 'user_rejected') {
    truecallerSessions.set(requestId, { status: 'REJECTED', createdAt: Date.now() });
    res.json({ received: true });
    return;
  }

  const accessToken = typeof body?.accessToken === 'string' ? body.accessToken.trim() : '';
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
  if (!accessToken || !isAllowedTruecallerEndpoint(endpoint)) {
    res.status(400).json({ error: 'Invalid Truecaller callback payload' });
    return;
  }

  try {
    const tcResp = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!tcResp.ok) {
      truecallerSessions.set(requestId, { status: 'REJECTED', createdAt: Date.now() });
      res.status(401).json({ error: 'Truecaller token verification failed' });
      return;
    }

    const tcProfile = (await tcResp.json()) as {
      phoneNumbers?: Array<string | number>;
      firstName?: string;
      lastName?: string;
      gender?: string;
    };
    const rawPhone = String(tcProfile.phoneNumbers?.[0] ?? '').trim();
    if (!rawPhone) {
      truecallerSessions.set(requestId, { status: 'REJECTED', createdAt: Date.now() });
      res.status(400).json({ error: 'No phone number returned by Truecaller' });
      return;
    }

    const inferredGender =
      body.gender === 'FEMALE' || tcProfile.gender?.toUpperCase() === 'FEMALE' ? 'FEMALE' : 'MALE';
    const { user } = await loginOrCreateVerifiedPhoneUser({
      phone: rawPhone,
      nickname: tcProfile.firstName ? tcProfile.firstName.slice(0, 20) : undefined,
      gender: inferredGender,
      acceptTerms: true,
      confirm18Plus: true,
    });
    const token = signUserToken(user);
    truecallerSessions.set(requestId, {
      status: 'VERIFIED',
      token,
      user: toSelfProfile(user),
      createdAt: Date.now(),
    });
    res.json({ verified: true, token, user: toSelfProfile(user) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Truecaller verification error' });
  }
});

authRouter.get('/truecaller/status/:requestId', (req, res) => {
  pruneTruecallerSessions();
  const session = truecallerSessions.get(String(req.params.requestId));
  if (!session) {
    res.json({ status: 'PENDING' });
    return;
  }
  if (session.status === 'VERIFIED') {
    truecallerSessions.delete(String(req.params.requestId));
  }
  res.json(session);
});

authRouter.post('/otp/send', async (req, res) => {
  try {
    const body = z.object({ phone: z.string().min(8).max(16) }).parse(req.body);
    const result = await sendOtp(body.phone);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to send OTP';
    const isRateLimit = msg.startsWith('Please wait ') || msg.startsWith('Too many OTP requests');
    res.status(isRateLimit ? 429 : 400).json({ error: msg });
  }
});

authRouter.post('/otp/verify', async (req, res) => {
  try {
    const body = z
      .object({
        phone: z.string().min(8).max(16),
        code: z.string().min(4).max(8),
        nickname: z.string().min(2).max(24).optional(),
        gender: z.enum(['MALE', 'FEMALE']).optional(),
        languages: z.array(z.string().min(2).max(8)).optional(),
        acceptTerms: z.boolean().optional(),
        confirm18Plus: z.boolean().optional(),
      })
      .parse(req.body);

    const result = await verifyOtpAndLogin(body);
    if (result.requiresProfileSetup || !result.user) {
      res.json({
        requiresProfileSetup: true,
        isNewUser: true,
        registrationToken: result.registrationToken,
      });
      return;
    }
    const token = signUserToken(result.user);
    res.json({ token, isNewUser: result.isNewUser, user: toSelfProfile(result.user) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'OTP verification failed' });
  }
});

authRouter.post('/otp/complete-registration', async (req, res) => {
  try {
    const body = z
      .object({
        registrationToken: z.string().min(10),
        nickname: z.string().min(2).max(24).optional(),
        gender: z.enum(['MALE', 'FEMALE']),
        languages: z.array(z.string().min(2).max(8)).optional(),
        acceptTerms: z.boolean().default(true),
        confirm18Plus: z.boolean(),
      })
      .parse(req.body);

    const { user, isNewUser } = await completeOtpRegistration(body);
    const token = signUserToken(user);
    res.json({ token, isNewUser, user: toSelfProfile(user) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed' });
  }
});

authRouter.post('/google', async (req, res) => {
  try {
    const body = z
      .object({
        idToken: z.string().min(20).optional(),
        accessToken: z.string().min(20).optional(),
        nickname: z.string().min(2).max(24).optional(),
        gender: z.enum(['MALE', 'FEMALE']).optional(),
        languages: z.array(z.string().min(2).max(8)).optional(),
        acceptTerms: z.boolean().optional(),
        confirm18Plus: z.boolean().optional(),
      })
      .refine((v) => Boolean(v.idToken || v.accessToken), { message: 'Missing Google token' })
      .parse(req.body);

    const result = await loginWithGoogleIdToken(body);
    if (result.requiresProfileSetup || !result.user) {
      res.json({
        requiresProfileSetup: true,
        isNewUser: true,
        registrationToken: result.registrationToken,
      });
      return;
    }
    const token = signUserToken(result.user);
    res.json({ token, isNewUser: result.isNewUser, user: toSelfProfile(result.user) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Google login failed' });
  }
});

// Quick seeded persona switch for local Web MVP testing only (disabled in production!)
authRouter.post('/demo-login', async (req, res) => {
  if (!config.allowDemoLogin) {
    res.status(403).json({ error: 'Demo login is disabled in production' });
    return;
  }
  try {
    const body = z.object({ userId: z.string().min(1) }).parse(req.body);
    const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL', [body.userId]);
    if (!user) {
      res.status(404).json({ error: 'Demo user not found' });
      return;
    }
    await db.execute('UPDATE users SET is_online = 1 WHERE id = $1', [user.id]);
    const token = signUserToken(user);
    res.json({ token, user: toSelfProfile({ ...user, is_online: 1 }) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Demo login failed' });
  }
});

authRouter.get('/me', requireUser, async (req: AuthenticatedRequest, res) => {
  res.json({ user: toSelfProfile(req.user!) });
});

const AUDIO_MEDIA_REGEX = /^data:audio\/[a-z0-9.+_-]+(?:;[^;,]+)*;base64,[A-Za-z0-9+/=]+$/i;
const IMAGE_MEDIA_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

function isValidMediaInput(val: string, kind: 'image' | 'audio'): boolean {
  if (val.startsWith('https://') && val.length <= 500) return true;
  if (val.length > 350000) return false;
  return kind === 'image' ? IMAGE_MEDIA_REGEX.test(val) : AUDIO_MEDIA_REGEX.test(val);
}

authRouter.patch('/me', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        nickname: z.string().min(2).max(24).optional(),
        languages: z.array(z.string().min(2).max(8)).min(1).optional(),
        moods: z.array(z.string().min(2).max(32)).min(1).optional(),
        bio: z.string().max(240).optional(),
        availabilityHours: z.string().max(60).optional(),
        avatarId: z
          .string()
          .max(350000)
          .refine(
            (val) => val.length <= 40 || isValidMediaInput(val, 'image'),
            'Avatar must be a preset ID or a valid resized photo (JPEG/PNG/WebP under 250KB)'
          )
          .optional(),
        voiceIntroUrl: z
          .string()
          .max(350000)
          .refine(
            (val) => isValidMediaInput(val, 'audio'),
            'Voice intro must be a valid audio recording under 250KB or HTTPS URL'
          )
          .nullable()
          .optional(),
      })
      .parse(req.body);

    const user = req.user!;
    await db.execute(
      `UPDATE users SET
        nickname = COALESCE($1, nickname),
        languages = COALESCE($2, languages),
        moods = COALESCE($3, moods),
        bio = COALESCE($4, bio),
        availability_hours = COALESCE($5, availability_hours),
        avatar_id = COALESCE($6, avatar_id),
        voice_intro_url = COALESCE($7, voice_intro_url)
       WHERE id = $8`,
      [
        body.nickname ?? null,
        body.languages ? JSON.stringify(body.languages) : null,
        body.moods ? JSON.stringify(body.moods) : null,
        body.bio ?? null,
        body.availabilityHours === undefined ? null : body.availabilityHours.trim(),
        body.avatarId ?? null,
        body.voiceIntroUrl === undefined ? null : body.voiceIntroUrl,
        user.id,
      ]
    );

    const updated = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [user.id]);
    res.json({ user: toSelfProfile(updated!) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update profile' });
  }
});

// Female Listener/Host KYC submission (Selfie + Voice Sample + UPI + optional PAN)
authRouter.post('/host-kyc', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    if (user.gender !== 'FEMALE') {
      res.status(403).json({ error: 'Host earning verification is exclusively for female listeners.' });
      return;
    }

    const body = z
      .object({
        selfieMediaUrl: z
          .string()
          .max(350000)
          .refine(
            (val) => !val.trim() || isValidMediaInput(val, 'image'),
            'Upload a valid selfie photo (JPEG/PNG/WebP under 250KB)'
          )
          .optional(),
        voiceSampleUrl: z
          .string()
          .min(5)
          .max(350000)
          .refine((val) => isValidMediaInput(val, 'audio'), 'Record or upload a valid voice sample under 250KB'),
        upiId: z.string().max(80).optional(),
        panNumber: z.string().max(15).optional(),
      })
      .parse(req.body);

    const now = new Date().toISOString();
    const kycId = crypto.randomUUID();

    await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO host_verifications (id, user_id, selfie_media_url, voice_sample_url, pan_number, upi_id, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7)`,
        [
          kycId,
          user.id,
          body.selfieMediaUrl?.trim() || user.avatar_id || 'voice-only-kyc',
          body.voiceSampleUrl,
          body.panNumber?.trim() || null,
          body.upiId?.trim() || '',
          now,
        ]
      );
      const cleanVoiceSample = body.voiceSampleUrl?.trim();
      const validVoiceUrl =
        cleanVoiceSample && (cleanVoiceSample.startsWith('data:') || cleanVoiceSample.startsWith('http'))
          ? cleanVoiceSample
          : null;
      await tx.execute(
        "UPDATE users SET kyc_status = 'PENDING', role = 'HOST', voice_intro_url = COALESCE($2, voice_intro_url) WHERE id = $1",
        [user.id, validVoiceUrl]
      );
    });

    res.json({ kycId, status: 'PENDING' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit KYC' });
  }
});

// Mobile Client Host UPI & PAN KYC submission
authRouter.post('/kyc', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    if (user.gender !== 'FEMALE') {
      res.status(403).json({ error: 'Host earning verification is exclusively for female listeners.' });
      return;
    }

    const body = z
      .object({
        upiId: z.string().max(80).optional(),
        panNumber: z.string().max(15).optional(),
        selfieMediaUrl: z.string().max(350000).optional(),
        voiceSampleUrl: z.string().max(350000).optional(),
      })
      .parse(req.body);

    const cleanVoice = body.voiceSampleUrl?.trim() || '';
    const cleanUpi = body.upiId?.trim() || '';
    if (!cleanVoice && !user.voice_intro_url && !cleanUpi) {
      res.status(400).json({ error: 'Please record a voice verification sample first.' });
      return;
    }

    const now = new Date().toISOString();
    const kycId = crypto.randomUUID();

    await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO host_verifications (id, user_id, selfie_media_url, voice_sample_url, pan_number, upi_id, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7)`,
        [
          kycId,
          user.id,
          body.selfieMediaUrl?.trim() || user.avatar_id || 'voice-only-kyc',
          cleanVoice || user.voice_intro_url || 'mobile-upi-kyc',
          body.panNumber?.trim() || null,
          cleanUpi,
          now,
        ]
      );
      const cleanVoiceSample = body.voiceSampleUrl?.trim();
      const validVoiceUrl =
        cleanVoiceSample && (cleanVoiceSample.startsWith('data:') || cleanVoiceSample.startsWith('http'))
          ? cleanVoiceSample
          : null;
      await tx.execute(
        "UPDATE users SET kyc_status = 'PENDING', role = 'HOST', voice_intro_url = COALESCE($2, voice_intro_url) WHERE id = $1",
        [user.id, validVoiceUrl]
      );
    });

    res.json({ kycId, status: 'PENDING' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit KYC' });
  }
});

// In-app account deletion (Mandatory Google Play Store Policy)
authRouter.delete('/account', requireUser, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const now = new Date().toISOString();
  await db.withTransaction(async (tx) => {
    await tx.execute(
      `UPDATE users SET
        deleted_at = $1,
        is_online = 0,
        is_busy = 0,
        nickname = 'Deleted User',
        bio = '',
        voice_intro_url = NULL
       WHERE id = $2`,
      [now, user.id]
    );
    await tx.execute('DELETE FROM host_sparks WHERE host_id = $1', [user.id]);
    await tx.execute('DELETE FROM user_follows WHERE follower_id = $1 OR following_id = $1', [user.id]);
  });
  res.json({ deleted: true, deletedAt: now });
});

// Referral Summary & Invite Code Redemption
authRouter.get('/referral/summary', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const inviteCode = me.public_handle.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const [invitedRow, redeemedRow] = await Promise.all([
    db.queryOne<{ cnt: number | string; total_coins: number | string | null }>(
      'SELECT COUNT(*) AS cnt, COALESCE(SUM(reward_coins), 0) AS total_coins FROM referral_redemptions WHERE inviter_id = $1',
      [me.id]
    ),
    db.queryOne<{ id: string }>('SELECT id FROM referral_redemptions WHERE invitee_id = $1', [me.id]),
  ]);
  res.json({
    inviteCode,
    invitedCount: Number(invitedRow?.cnt ?? 0),
    totalCoinsEarned: Number(invitedRow?.total_coins ?? 0),
    hasRedeemedInvite: Boolean(redeemedRow),
  });
});

authRouter.post('/referral/claim', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ code: z.string().min(3).max(24) }).parse(req.body);
    const me = req.user!;
    const cleanCode = body.code.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (!cleanCode) {
      res.status(400).json({ error: 'Enter a valid invite code' });
      return;
    }

    const existing = await db.queryOne<{ id: string }>('SELECT id FROM referral_redemptions WHERE invitee_id = $1', [
      me.id,
    ]);
    if (existing) {
      res.status(409).json({ error: 'Referral invite code already redeemed on this account' });
      return;
    }

    const candidates = await db.query<UserRow>(
      'SELECT * FROM users WHERE deleted_at IS NULL AND is_banned = 0 AND id != $1',
      [me.id]
    );
    const inviter = candidates.find((u) => u.public_handle.replace(/[^A-Z0-9]/gi, '').toUpperCase() === cleanCode);
    if (!inviter) {
      res.status(404).json({ error: 'Invite code not found. Ask your friend for their handle code.' });
      return;
    }

    const inviterReward = 50;
    const inviteeReward = 30;
    const now = new Date().toISOString();

    await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO referral_redemptions (id, inviter_id, invitee_id, invite_code, reward_coins, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [crypto.randomUUID(), inviter.id, me.id, cleanCode, inviterReward, now]
      );
      await tx.execute('UPDATE users SET coin_balance = coin_balance + $1 WHERE id = $2', [inviterReward, inviter.id]);
      await tx.execute(
        `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
         VALUES ($1, $2, 'COIN', 'REFERRAL_BONUS', $3, $4, $5, $6)`,
        [crypto.randomUUID(), inviter.id, inviterReward, me.id, `Friend referral reward (${me.nickname})`, now]
      );
      await tx.execute('UPDATE users SET coin_balance = coin_balance + $1 WHERE id = $2', [inviteeReward, me.id]);
      await tx.execute(
        `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
         VALUES ($1, $2, 'COIN', 'REFERRAL_WELCOME', $3, $4, $5, $6)`,
        [crypto.randomUUID(), me.id, inviteeReward, inviter.id, `Invited by ${inviter.nickname}`, now]
      );
    });

    res.json({ redeemed: true, inviteeBonusCoins: inviteeReward, inviterNickname: inviter.nickname });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Referral claim failed' });
  }
});

authRouter.post('/push-token', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        fcmToken: z.string().min(20).max(512),
        platform: z.enum(['android', 'ios', 'web']).default('android'),
      })
      .parse(req.body);

    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO user_push_tokens (user_id, fcm_token, platform, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE SET
         fcm_token = EXCLUDED.fcm_token,
         platform = EXCLUDED.platform,
         updated_at = EXCLUDED.updated_at`,
      [req.user!.id, body.fcmToken, body.platform, now]
    );
    res.json({ saved: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save push token' });
  }
});

// Transparent Appeal submission (supports userId, phone number, or public handle)
authRouter.post('/appeal', async (req, res) => {
  try {
    const body = z
      .object({
        userId: z.string().min(1).optional(),
        phoneOrUserId: z.string().min(3).max(40).optional(),
        message: z.string().min(10).max(500),
      })
      .parse(req.body);

    const lookup = (body.phoneOrUserId || body.userId || '').trim();
    if (!lookup) {
      res.status(400).json({ error: 'Enter your registered mobile number or public handle' });
      return;
    }

    const maybePhone = /\d{8,}/.test(lookup.replace(/\D/g, '')) ? normalizePhone(lookup) : lookup;
    const user = await db.queryOne<UserRow>(
      `SELECT * FROM users WHERE id = $1 OR phone = $2 OR UPPER(public_handle) = UPPER($3) LIMIT 1`,
      [lookup, maybePhone, lookup]
    );
    if (!user) {
      res.status(404).json({ error: 'Account not found. Check your mobile number or handle.' });
      return;
    }

    const id = crypto.randomUUID();
    await db.execute(
      `INSERT INTO appeals (id, user_id, message, status, created_at)
       VALUES ($1, $2, $3, 'OPEN', $4)`,
      [id, user.id, body.message, new Date().toISOString()]
    );
    res.json({ appealId: id, status: 'OPEN', message: 'Appeal received. Moderation will review within 24 hours.' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit appeal' });
  }
});

// In-App Help & Payment Support Tickets
authRouter.get('/support', requireUser, async (req: AuthenticatedRequest, res) => {
  const tickets = await db.query(
    `SELECT id, category, subject, message, status, admin_reply, created_at, resolved_at
     FROM support_tickets
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 20`,
    [req.user!.id]
  );
  res.json({ tickets });
});

authRouter.post('/support', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        category: z.enum(['Payment / Coins', 'Host KYC / Payout', 'Call Quality', 'Account / Other']),
        subject: z.string().min(3).max(100),
        message: z.string().min(8).max(600),
      })
      .parse(req.body);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO support_tickets (id, user_id, category, subject, message, status, created_at)
       VALUES ($1, $2, $3, $4, $5, 'OPEN', $6)`,
      [id, req.user!.id, body.category, body.subject.trim(), body.message.trim(), now]
    );
    res.json({ ticketId: id, status: 'OPEN' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit support ticket' });
  }
});

import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { db } from '../db/adapter';
import { AuthenticatedRequest, requireUser, signUserToken } from '../middleware/auth';
import { loginOrCreateVerifiedPhoneUser, sendOtp, verifyOtpAndLogin } from '../services/auth';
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
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send OTP' });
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

    const { user, isNewUser } = await verifyOtpAndLogin(body);
    const token = signUserToken(user);
    res.json({ token, isNewUser, user: toSelfProfile(user) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'OTP verification failed' });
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
        avatar_id = COALESCE($5, avatar_id),
        voice_intro_url = COALESCE($6, voice_intro_url)
       WHERE id = $7`,
      [
        body.nickname ?? null,
        body.languages ? JSON.stringify(body.languages) : null,
        body.moods ? JSON.stringify(body.moods) : null,
        body.bio ?? null,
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
          .min(5)
          .max(350000)
          .refine((val) => isValidMediaInput(val, 'image'), 'Upload a valid selfie photo (JPEG/PNG/WebP under 250KB)'),
        voiceSampleUrl: z
          .string()
          .min(5)
          .max(350000)
          .refine((val) => isValidMediaInput(val, 'audio'), 'Record or upload a valid voice sample under 250KB'),
        upiId: z.string().min(4).max(80),
        panNumber: z.string().max(15).optional(),
      })
      .parse(req.body);

    const now = new Date().toISOString();
    const kycId = crypto.randomUUID();

    await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO host_verifications (id, user_id, selfie_media_url, voice_sample_url, pan_number, upi_id, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7)`,
        [kycId, user.id, body.selfieMediaUrl, body.voiceSampleUrl, body.panNumber ?? null, body.upiId, now]
      );
      await tx.execute("UPDATE users SET kyc_status = 'PENDING', role = 'HOST' WHERE id = $1", [user.id]);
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
  await db.execute(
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
  res.json({ deleted: true, deletedAt: now });
});

// Transparent Appeal submission (Solves FRND's silent-ban pain point)
authRouter.post('/appeal', async (req, res) => {
  try {
    const body = z
      .object({
        userId: z.string().min(1),
        message: z.string().min(10).max(500),
      })
      .parse(req.body);

    const id = crypto.randomUUID();
    await db.execute(
      `INSERT INTO appeals (id, user_id, message, status, created_at)
       VALUES ($1, $2, $3, 'OPEN', $4)`,
      [id, body.userId, body.message, new Date().toISOString()]
    );
    res.json({ appealId: id, status: 'OPEN' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit appeal' });
  }
});

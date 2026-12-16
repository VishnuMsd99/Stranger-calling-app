import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { db } from '../db/adapter';
import { AuthenticatedRequest, requireUser } from '../middleware/auth';
import { getPlatformSettings } from '../services/settings';
import { broadcastHostsChanged, notifyFavoritesUserOnline } from '../socket';
import { safeJsonParseArray, toPublicProfile, UserRow } from '../types';

export const discoveryRouter = Router();

export const SUPPORTED_LANGUAGES = [
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'or', label: 'Odia', native: 'ଓଡ଼ିଆ' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
  { code: 'as', label: 'Assamese', native: 'অসমীয়া' },
  { code: 'kok', label: 'Konkani', native: 'कोंकणी' },
  { code: 'mai', label: 'Maithili', native: 'मैथिली' },
  { code: 'mni', label: 'Manipuri', native: 'মৈতৈলোন্' },
  { code: 'ks', label: 'Kashmiri', native: 'कॉशुर' },
  { code: 'ne', label: 'Nepali', native: 'नेपाली' },
  { code: 'sa', label: 'Sanskrit', native: 'संस्कृतम्' },
  { code: 'sat', label: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ' },
  { code: 'sd', label: 'Sindhi', native: 'سنڌي' },
  { code: 'brx', label: 'Bodo', native: "बर'" },
  { code: 'doi', label: 'Dogri', native: 'डोगरी' },
];

export const MOOD_TAGS = [
  'Chill Talk',
  'Films',
  'Football',
  'Music',
  'English practice',
  'Late Night Talk',
  'Rapid Trivia',
  'Advice',
];

discoveryRouter.get('/meta', async (_req, res) => {
  const settings = await getPlatformSettings();
  res.json({
    appName: config.appName,
    truecallerPartnerKey: config.truecallerPartnerKey,
    languages: SUPPORTED_LANGUAGES,
    moods: MOOD_TAGS,
    rates: {
      audioCoinsPerMin: settings.audioCoinsPerMin,
      videoCoinsPerMin: settings.videoCoinsPerMin,
      genderFilterCoins: settings.genderFilterCoins,
      freeVibeCheckSeconds: settings.freeVibeCheckSeconds,
    },
    announcement: {
      text: settings.announcementText,
      active: settings.announcementActive,
    },
  });
});

discoveryRouter.get('/hosts', requireUser, async (req: AuthenticatedRequest, res) => {
  const language = typeof req.query.language === 'string' ? req.query.language : '';
  const me = req.user!;

  const blockedRows = await db.query<{ blocked_id: string }>(
    'SELECT blocked_id FROM user_blocks WHERE blocker_id = $1',
    [me.id]
  );
  const blockedSet = new Set(blockedRows.map((r) => r.blocked_id));

  const hosts = await db.query<UserRow>(
    `SELECT * FROM users
     WHERE gender = 'FEMALE'
       AND is_verified_host = 1
       AND is_banned = 0
       AND deleted_at IS NULL
       AND id != $1
     ORDER BY is_online DESC, is_busy ASC, trust_score DESC`,
    [me.id]
  );

  const ratingRows = await db.query<{
    rated_user_id: string;
    avg_stars: number;
    rating_count: number;
    top_vibe_tag: string | null;
  }>(
    `SELECT rated_user_id,
            AVG(stars) AS avg_stars,
            COUNT(*) AS rating_count,
            MAX(vibe_tag) AS top_vibe_tag
     FROM call_ratings
     GROUP BY rated_user_id`
  );
  const ratingMap = new Map(ratingRows.map((r) => [r.rated_user_id, r]));

  const completedRows = await db.query<{ user_id: string; completed_calls: number }>(
    `SELECT callee_id AS user_id, COUNT(*) AS completed_calls
     FROM calls
     WHERE status = 'ENDED' AND duration_seconds >= 15
     GROUP BY callee_id`
  );
  const completedMap = new Map(completedRows.map((r) => [r.user_id, Number(r.completed_calls)]));

  const filtered = hosts
    .filter((h) => !blockedSet.has(h.id))
    .filter((h) => !language || safeJsonParseArray(h.languages).includes(language))
    .map((h) => {
      const pub = toPublicProfile(h);
      const r = ratingMap.get(h.id);
      const completed = completedMap.get(h.id) ?? 0;
      return {
        ...pub,
        ...(r
          ? {
              ratingAvg: Math.round(Number(r.avg_stars) * 10) / 10,
              ratingCount: Number(r.rating_count),
              topVibeTag: r.top_vibe_tag ?? undefined,
            }
          : {}),
        ...(completed > 0 ? { completedCalls: completed } : {}),
      };
    });

  const alertRows = await db.query<{ host_id: string }>(
    'SELECT host_id FROM host_free_alerts WHERE watcher_id = $1',
    [me.id]
  );

  res.json({
    hosts: filtered,
    watchingFreeIds: alertRows.map((a) => a.host_id),
  });
});

// Toggle "Notify me when free" alert for a busy host
discoveryRouter.post('/watch-free/:hostId', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const hostId = String(req.params.hostId);
  if (hostId === me.id) {
    res.status(400).json({ error: 'Cannot set alert on yourself' });
    return;
  }

  const host = await db.queryOne<{ id: string; is_banned: number; deleted_at: string | null }>(
    'SELECT id, is_banned, deleted_at FROM users WHERE id = $1',
    [hostId]
  );
  if (!host || host.is_banned || host.deleted_at) {
    res.status(404).json({ error: 'Host not found' });
    return;
  }

  const existing = await db.queryOne<{ watcher_id: string }>(
    'SELECT watcher_id FROM host_free_alerts WHERE watcher_id = $1 AND host_id = $2',
    [me.id, hostId]
  );

  if (existing) {
    await db.execute('DELETE FROM host_free_alerts WHERE watcher_id = $1 AND host_id = $2', [me.id, hostId]);
    res.json({ watching: false });
    return;
  }

  await db.execute(
    'INSERT INTO host_free_alerts (watcher_id, host_id, created_at) VALUES ($1, $2, $3)',
    [me.id, hostId, new Date().toISOString()]
  );
  res.json({ watching: true });
});

// Privacy-Safe Weekly Top Hosts Leaderboard (Alias & public metrics only — zero PII)
discoveryRouter.get('/leaderboard', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const weekCutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();

  const [hosts, blockedRows, weeklyCallRows, ratingRows] = await Promise.all([
    db.query<UserRow>(
      `SELECT * FROM users
       WHERE gender = 'FEMALE'
         AND is_verified_host = 1
         AND is_banned = 0
         AND deleted_at IS NULL`
    ),
    db.query<{ blocked_id: string }>('SELECT blocked_id FROM user_blocks WHERE blocker_id = $1', [me.id]),
    db.query<{ host_id: string; total_sec: number | string | null }>(
      `SELECT callee_id AS host_id, COALESCE(SUM(billable_seconds), 0) AS total_sec
       FROM calls
       WHERE started_at >= $1
       GROUP BY callee_id`,
      [weekCutoff]
    ),
    db.query<{ rated_user_id: string; avg_stars: number | string; rating_count: number | string }>(
      `SELECT rated_user_id, AVG(stars) AS avg_stars, COUNT(*) AS rating_count
       FROM call_ratings
       GROUP BY rated_user_id`
    ),
  ]);

  const blockedSet = new Set(blockedRows.map((b) => b.blocked_id));
  const callSecMap = new Map(weeklyCallRows.map((r) => [r.host_id, Number(r.total_sec ?? 0)]));
  const ratingMap = new Map(ratingRows.map((r) => [r.rated_user_id, r]));

  const ranked = hosts
    .filter((h) => !blockedSet.has(h.id))
    .map((h) => {
      const weeklyMinutes = Math.floor((callSecMap.get(h.id) ?? 0) / 60);
      const r = ratingMap.get(h.id);
      const ratingAvg = r ? Math.round(Number(r.avg_stars) * 10) / 10 : null;
      const ratingCount = r ? Number(r.rating_count) : 0;
      return {
        id: h.id,
        publicHandle: h.public_handle,
        nickname: h.nickname,
        avatarId: h.avatar_id,
        languages: safeJsonParseArray(h.languages),
        isOnline: Boolean(h.is_online),
        isBusy: Boolean(h.is_busy),
        weeklyMinutes,
        ratingAvg,
        ratingCount,
      };
    })
    .sort((a, b) => {
      if (b.weeklyMinutes !== a.weeklyMinutes) return b.weeklyMinutes - a.weeklyMinutes;
      const ar = a.ratingAvg ?? 0;
      const br = b.ratingAvg ?? 0;
      if (br !== ar) return br - ar;
      return a.isOnline === b.isOnline ? 0 : b.isOnline ? 1 : -1;
    })
    .slice(0, 8)
    .map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
      badge:
        idx === 0 || entry.weeklyMinutes >= 60
          ? 'Top Voice'
          : (entry.ratingAvg ?? 0) >= 4.5 && entry.ratingCount > 0
            ? 'Star Host'
            : 'Rising Host',
    }));

  res.json({ leaderboard: ranked });
});

discoveryRouter.post('/presence', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ isOnline: z.boolean() }).parse(req.body);
    const wasOffline = !req.user!.is_online;
    await db.execute('UPDATE users SET is_online = $1 WHERE id = $2', [body.isOnline ? 1 : 0, req.user!.id]);
    broadcastHostsChanged();
    if (wasOffline && body.isOnline) {
      notifyFavoritesUserOnline(req.user!.id).catch(() => undefined);
    }
    res.json({ isOnline: body.isOnline });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update presence' });
  }
});

import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { AppDatabase, db } from '../db/adapter';
import { AuthenticatedRequest, requireUser } from '../middleware/auth';
import { getPlatformSettings } from '../services/settings';
import { isGooglePlayVerificationConfigured, isRazorpayConfigured } from '../services/payments';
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
    allowDemoLogin: config.allowDemoLogin,
    paymentSandboxEnabled: !isRazorpayConfigured() && !isGooglePlayVerificationConfigured(),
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

async function enrichPublicHostProfiles(
  hosts: UserRow[],
  language: string,
  blockedSet?: Set<string>
) {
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

  return hosts
    .filter((h) => !blockedSet?.has(h.id))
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
}

// Public anonymized host preview for Guest Mode (strictly public fields via toPublicProfile)
discoveryRouter.get('/hosts/preview', async (req, res) => {
  const language = typeof req.query.language === 'string' ? req.query.language : '';
  const hosts = await db.query<UserRow>(
    `SELECT * FROM users
     WHERE gender = 'FEMALE'
       AND is_verified_host = 1
       AND is_banned = 0
       AND deleted_at IS NULL
     ORDER BY is_online DESC, is_busy ASC, trust_score DESC`
  );

  const filtered = await enrichPublicHostProfiles(hosts, language);
  res.json({ hosts: filtered });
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

  const filtered = await enrichPublicHostProfiles(hosts, language, blockedSet);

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

function getLeaderboardCutoffIso(period: 'daily' | 'weekly'): string {
  if (period === 'daily') {
    const istDate = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    return new Date(`${istDate}T00:00:00.000+05:30`).toISOString();
  }
  return new Date(Date.now() - 7 * 86_400_000).toISOString();
}

// Privacy-Safe Daily / Weekly Top Hosts Leaderboard (Alias & public metrics only — zero PII)
export async function buildHostLeaderboard(
  params: { userId: string; userGender: string; period?: 'daily' | 'weekly' },
  database: AppDatabase = db
) {
  const period: 'daily' | 'weekly' = params.period === 'daily' ? 'daily' : 'weekly';
  const cutoffIso = getLeaderboardCutoffIso(period);

  const [hosts, blockedRows, periodCallRows, ratingRows] = await Promise.all([
    database.query<UserRow>(
      `SELECT * FROM users
       WHERE gender = 'FEMALE'
         AND is_verified_host = 1
         AND is_banned = 0
         AND deleted_at IS NULL`
    ),
    database.query<{ blocked_id: string }>('SELECT blocked_id FROM user_blocks WHERE blocker_id = $1', [params.userId]),
    database.query<{ host_id: string; total_sec: number | string | null }>(
      `SELECT callee_id AS host_id, COALESCE(SUM(billable_seconds), 0) AS total_sec
       FROM calls
       WHERE started_at >= $1
       GROUP BY callee_id`,
      [cutoffIso]
    ),
    database.query<{ rated_user_id: string; avg_stars: number | string; rating_count: number | string }>(
      `SELECT rated_user_id, AVG(stars) AS avg_stars, COUNT(*) AS rating_count
       FROM call_ratings
       GROUP BY rated_user_id`
    ),
  ]);

  const blockedSet = new Set(blockedRows.map((b) => b.blocked_id));
  const callSecMap = new Map(periodCallRows.map((r) => [r.host_id, Number(r.total_sec ?? 0)]));
  const ratingMap = new Map(ratingRows.map((r) => [r.rated_user_id, r]));

  const sortedAll = hosts
    .filter((h) => !blockedSet.has(h.id))
    .map((h) => {
      const periodMinutes = Math.floor((callSecMap.get(h.id) ?? 0) / 60);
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
        periodMinutes,
        weeklyMinutes: periodMinutes,
        ratingAvg,
        ratingCount,
      };
    })
    .sort((a, b) => {
      if (b.periodMinutes !== a.periodMinutes) return b.periodMinutes - a.periodMinutes;
      const ar = a.ratingAvg ?? 0;
      const br = b.ratingAvg ?? 0;
      if (br !== ar) return br - ar;
      return a.isOnline === b.isOnline ? 0 : b.isOnline ? 1 : -1;
    });

  const ranked = sortedAll.slice(0, 8).map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
    badge:
      idx === 0 || entry.periodMinutes >= (period === 'daily' ? 30 : 60)
        ? 'Top Voice'
        : (entry.ratingAvg ?? 0) >= 4.5 && entry.ratingCount > 0
          ? 'Star Host'
          : 'Rising Host',
  }));

  let myRank: { rank: number; periodMinutes: number; totalHosts: number; nextRankGapMinutes: number } | null = null;
  if (params.userGender === 'FEMALE') {
    const myIdx = sortedAll.findIndex((entry) => entry.id === params.userId);
    if (myIdx >= 0) {
      const mine = sortedAll[myIdx];
      const above = myIdx > 0 ? sortedAll[myIdx - 1] : null;
      myRank = {
        rank: myIdx + 1,
        periodMinutes: mine.periodMinutes,
        totalHosts: sortedAll.length,
        nextRankGapMinutes: above ? Math.max(1, above.periodMinutes - mine.periodMinutes) : 0,
      };
    }
  }

  return { period, leaderboard: ranked, myRank };
}

discoveryRouter.get('/leaderboard', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const period = req.query.period === 'daily' ? 'daily' : 'weekly';
  const result = await buildHostLeaderboard({ userId: me.id, userGender: me.gender, period });
  res.json(result);
});

discoveryRouter.post('/presence', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        isOnline: z.boolean().optional(),
        acceptsAudio: z.boolean().optional(),
        acceptsVideo: z.boolean().optional(),
      })
      .parse(req.body);

    const me = req.user!;
    const currentOnline = Boolean(me.is_online);
    const currentAudio = me.accepts_audio === undefined || me.accepts_audio === null ? true : Boolean(me.accepts_audio);
    const currentVideo = me.accepts_video === undefined || me.accepts_video === null ? true : Boolean(me.accepts_video);

    const nextOnline = body.isOnline ?? currentOnline;
    const nextAudio = body.acceptsAudio ?? currentAudio;
    const nextVideo = body.acceptsVideo ?? currentVideo;

    if (me.gender === 'FEMALE' && !me.is_verified_host && nextOnline) {
      res.status(403).json({
        error: 'Verification pending. Complete KYC and Admin approval before going live.',
      });
      return;
    }

    if (!nextAudio && !nextVideo) {
      res.status(400).json({ error: 'Keep at least Audio or Video enabled, or switch to Offline.' });
      return;
    }

    const wasOffline = !currentOnline;
    await db.execute(
      'UPDATE users SET is_online = $1, accepts_audio = $2, accepts_video = $3 WHERE id = $4',
      [nextOnline ? 1 : 0, nextAudio ? 1 : 0, nextVideo ? 1 : 0, me.id]
    );
    broadcastHostsChanged();
    if (wasOffline && nextOnline) {
      notifyFavoritesUserOnline(me.id).catch(() => undefined);
    }
    res.json({ isOnline: nextOnline, acceptsAudio: nextAudio, acceptsVideo: nextVideo });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update presence' });
  }
});

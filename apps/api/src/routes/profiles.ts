import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/adapter';
import { AuthenticatedRequest, requireUser } from '../middleware/auth';
import { broadcastSparksChanged, emitToUser } from '../socket';
import { toPublicProfile, UserRow } from '../types';

export const profilesRouter = Router();

function isValidSparkMedia(value: string, kind: 'image' | 'audio' | 'video'): boolean {
  const trimmed = value.trim();
  const maxLen = kind === 'video' ? 14_000_000 : 350000;
  if (!trimmed || trimmed.length > maxLen) return false;
  if (trimmed.startsWith('https://')) {
    return !trimmed.includes('example.invalid');
  }
  if (kind === 'image') {
    return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
  }
  if (kind === 'video') {
    return /^data:video\/(mp4|webm|quicktime|3gpp|x-matroska);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
  }
  return /^data:audio\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}

async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  const row = await db.queryOne<{ blocker_id: string }>(
    `SELECT blocker_id FROM user_blocks
     WHERE (blocker_id = $1 AND blocked_id = $2)
        OR (blocker_id = $2 AND blocked_id = $1)
     LIMIT 1`,
    [userA, userB]
  );
  return Boolean(row);
}

/**
 * Horizontal Sparks Feed (placed above Host Live on Home).
 * Never returns private Spark captions/media for unapproved followers;
 * only locked metadata so callers can request to follow and unlock.
 */
profilesRouter.get('/sparks/feed', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const nowIso = new Date().toISOString();

  const [blockedRows, myFollows, activeSparks, viewRows, pendingReqRow] = await Promise.all([
    db.query<{ blocker_id: string; blocked_id: string }>(
      'SELECT blocker_id, blocked_id FROM user_blocks WHERE blocker_id = $1 OR blocked_id = $1',
      [me.id]
    ),
    db.query<{ following_id: string; status: 'PENDING' | 'ACCEPTED' }>(
      'SELECT following_id, status FROM user_follows WHERE follower_id = $1',
      [me.id]
    ),
    db.query<{
      id: string;
      host_id: string;
      created_at: string;
    }>(
      `SELECT s.id, s.host_id, s.created_at
       FROM host_sparks s
       JOIN users u ON u.id = s.host_id
       WHERE s.expires_at > $1
         AND u.gender = 'FEMALE'
         AND u.is_banned = 0
         AND u.deleted_at IS NULL
         AND (u.is_verified_host = 1 OR u.id = $2)
       ORDER BY s.created_at DESC`,
      [nowIso, me.id]
    ),
    db.query<{ spark_id: string }>('SELECT spark_id FROM spark_views WHERE viewer_id = $1', [me.id]),
    db.queryOne<{ cnt: number | string }>(
      "SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = $1 AND status = 'PENDING'",
      [me.id]
    ),
  ]);

  const blockedSet = new Set<string>();
  for (const r of blockedRows) {
    blockedSet.add(r.blocker_id === me.id ? r.blocked_id : r.blocker_id);
  }
  const followMap = new Map(myFollows.map((f) => [f.following_id, f.status]));
  const viewedSet = new Set(viewRows.map((v) => v.spark_id));

  const grouped = new Map<string, Array<{ id: string; created_at: string }>>();
  for (const s of activeSparks) {
    if (blockedSet.has(s.host_id)) continue;
    const list = grouped.get(s.host_id) ?? [];
    list.push({ id: s.id, created_at: s.created_at });
    grouped.set(s.host_id, list);
  }

  const hostIds = [...grouped.keys()];
  const hostRows: UserRow[] =
    hostIds.length === 0
      ? []
      : await db.query<UserRow>(
          `SELECT * FROM users WHERE id IN (${hostIds.map((_, i) => `$${i + 1}`).join(', ')})`,
          hostIds
        );
  const hostMap = new Map(hostRows.map((u) => [u.id, u]));

  const feed = hostIds
    .map((hostId) => {
      const hostRow = hostMap.get(hostId);
      if (!hostRow) return null;
      const items = grouped.get(hostId) ?? [];
      const followStatus: 'SELF' | 'NONE' | 'PENDING' | 'ACCEPTED' =
        hostId === me.id ? 'SELF' : (followMap.get(hostId) ?? 'NONE');
      const isUnlocked = followStatus === 'SELF' || followStatus === 'ACCEPTED';
      const hasUnseen = isUnlocked ? items.some((item) => !viewedSet.has(item.id)) : true;

      return {
        host: toPublicProfile(hostRow),
        followStatus,
        isUnlocked,
        activeCount: items.length,
        hasUnseen,
        latestCreatedAt: items[0]?.created_at ?? null,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => {
      if (a.followStatus === 'SELF' && b.followStatus !== 'SELF') return -1;
      if (b.followStatus === 'SELF' && a.followStatus !== 'SELF') return 1;
      const cmp = (b.latestCreatedAt ?? '').localeCompare(a.latestCreatedAt ?? '');
      if (cmp !== 0) return cmp;
      if (a.isUnlocked !== b.isUnlocked) return a.isUnlocked ? -1 : 1;
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      if (a.host.isOnline !== b.host.isOnline) return a.host.isOnline ? -1 : 1;
      return 0;
    });

  res.json({
    feed,
    pendingFollowRequestsCount: me.gender === 'FEMALE' ? Number(pendingReqRow?.cnt ?? 0) : 0,
  });
});

// Female Host Posts a Private 24h Spark ("Sparks" — exclusive to female hosts)
profilesRouter.post('/sparks', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const me = req.user!;
    if (me.gender !== 'FEMALE') {
      res.status(403).json({ error: 'Only female hosts can post Sparks.' });
      return;
    }

    const body = z
      .object({
        mediaType: z.enum(['TEXT', 'AUDIO', 'IMAGE', 'VIDEO']).default('TEXT'),
        caption: z.string().max(220).optional(),
        mediaUrl: z.string().max(14_000_000).optional(),
        bgTone: z.enum(['plum', 'rose', 'emerald', 'night']).default('plum'),
      })
      .parse(req.body);

    const caption = (body.caption ?? '').trim();
    const mediaUrl = (body.mediaUrl ?? '').trim();

    if (body.mediaType === 'TEXT' && caption.length < 2) {
      res.status(400).json({ error: 'Write a short mood note for your Vibe.' });
      return;
    }
    if (body.mediaType === 'IMAGE' && !isValidSparkMedia(mediaUrl, 'image')) {
      res.status(400).json({ error: 'Upload a valid photo (JPEG/PNG/WebP under 250KB).' });
      return;
    }
    if (body.mediaType === 'AUDIO' && !isValidSparkMedia(mediaUrl, 'audio')) {
      res.status(400).json({ error: 'Record or attach a valid voice Spark under 250KB.' });
      return;
    }
    if (body.mediaType === 'VIDEO' && !isValidSparkMedia(mediaUrl, 'video')) {
      res.status(400).json({ error: 'Upload a valid 60s video clip (MP4/WebM under 10 MB).' });
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + 24 * 60 * 60 * 1000).toISOString();
    const sparkId = crypto.randomUUID();

    await db.withTransaction(async (tx) => {
      await tx.execute('DELETE FROM host_sparks WHERE host_id = $1 AND expires_at <= $2', [me.id, nowIso]);
      await tx.execute(
        `INSERT INTO host_sparks (id, host_id, media_type, caption, media_url, bg_tone, expires_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [sparkId, me.id, body.mediaType, caption, mediaUrl || null, body.bgTone, expiresAt, nowIso]
      );
    });

    broadcastSparksChanged();
    res.status(201).json({
      spark: {
        id: sparkId,
        hostId: me.id,
        mediaType: body.mediaType,
        caption,
        mediaUrl: mediaUrl || null,
        bgTone: body.bgTone,
        expiresAt,
        createdAt: nowIso,
        viewedByMe: true,
        viewCount: 0,
      },
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to post Spark' });
  }
});

// Delete own Spark
profilesRouter.delete('/sparks/:sparkId', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const sparkId = String(req.params.sparkId);
  const result = await db.execute('DELETE FROM host_sparks WHERE id = $1 AND host_id = $2', [sparkId, me.id]);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Spark not found' });
    return;
  }
  broadcastSparksChanged();
  res.json({ deleted: true });
});

// Record view on an unlocked Spark
profilesRouter.post('/sparks/:sparkId/view', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const sparkId = String(req.params.sparkId);
  const spark = await db.queryOne<{ id: string; host_id: string; expires_at: string }>(
    'SELECT id, host_id, expires_at FROM host_sparks WHERE id = $1',
    [sparkId]
  );
  if (!spark || spark.expires_at <= new Date().toISOString()) {
    res.status(404).json({ error: 'Spark not found or expired' });
    return;
  }

  if (spark.host_id !== me.id) {
    const follow = await db.queryOne<{ status: string }>(
      "SELECT status FROM user_follows WHERE follower_id = $1 AND following_id = $2 AND status = 'ACCEPTED'",
      [me.id, spark.host_id]
    );
    if (!follow || (await isBlockedBetween(me.id, spark.host_id))) {
      res.status(403).json({ error: 'Follow request must be accepted before viewing this Spark.' });
      return;
    }
  }

  await db.execute(
    `INSERT INTO spark_views (spark_id, viewer_id, viewed_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (spark_id, viewer_id) DO NOTHING`,
    [sparkId, me.id, new Date().toISOString()]
  );
  res.json({ viewed: true });
});

const ALLOWED_SPARK_REACTIONS = ['❤️', '🔥', '😍', '👏', '😂', '✨'] as const;

// React with an emoji on an unlocked Vibe (no comments; toggle off if tapping same emoji)
profilesRouter.post('/sparks/:sparkId/react', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        emoji: z.enum(ALLOWED_SPARK_REACTIONS),
      })
      .parse(req.body);

    const me = req.user!;
    const sparkId = String(req.params.sparkId);
    const spark = await db.queryOne<{ id: string; host_id: string; expires_at: string }>(
      'SELECT id, host_id, expires_at FROM host_sparks WHERE id = $1',
      [sparkId]
    );
    if (!spark || spark.expires_at <= new Date().toISOString()) {
      res.status(404).json({ error: 'Vibe not found or expired' });
      return;
    }

    if (spark.host_id !== me.id) {
      const follow = await db.queryOne<{ status: string }>(
        "SELECT status FROM user_follows WHERE follower_id = $1 AND following_id = $2 AND status = 'ACCEPTED'",
        [me.id, spark.host_id]
      );
      if (!follow || (await isBlockedBetween(me.id, spark.host_id))) {
        res.status(403).json({ error: 'Follow request must be accepted before reacting to this Vibe.' });
        return;
      }
    }

    const existing = await db.queryOne<{ emoji: string }>(
      'SELECT emoji FROM spark_reactions WHERE spark_id = $1 AND reactor_id = $2',
      [sparkId, me.id]
    );

    let myReaction: string | null = body.emoji;
    if (existing?.emoji === body.emoji) {
      await db.execute('DELETE FROM spark_reactions WHERE spark_id = $1 AND reactor_id = $2', [sparkId, me.id]);
      myReaction = null;
    } else {
      await db.execute(
        `INSERT INTO spark_reactions (spark_id, reactor_id, emoji, reacted_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (spark_id, reactor_id) DO UPDATE SET emoji = EXCLUDED.emoji, reacted_at = EXCLUDED.reacted_at`,
        [sparkId, me.id, body.emoji, new Date().toISOString()]
      );
    }

    const aggRows = await db.query<{ emoji: string; cnt: number | string }>(
      'SELECT emoji, COUNT(*) AS cnt FROM spark_reactions WHERE spark_id = $1 GROUP BY emoji',
      [sparkId]
    );
    const reactions = aggRows
      .map((r) => ({ emoji: r.emoji, count: Number(r.cnt ?? 0) }))
      .sort((a, b) => b.count - a.count);
    const reactionCount = reactions.reduce((sum, r) => sum + r.count, 0);

    if (myReaction && spark.host_id !== me.id) {
      emitToUser(spark.host_id, 'push:notice', {
        type: 'VIBE_REACTION',
        title: 'New Vibe Reaction',
        body: `${me.nickname} reacted ${myReaction} to your Vibe`,
        targetTab: 0,
      });
    }

    res.json({
      reacted: Boolean(myReaction),
      myReaction,
      reactionCount,
      reactions,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to react to Vibe' });
  }
});

// Manage Incoming Follow Requests, Accepted Followers & Following
profilesRouter.get('/me/follow-requests', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;

  const [incomingRows, followingRows] = await Promise.all([
    db.query<UserRow & { follow_status: 'PENDING' | 'ACCEPTED'; requested_at: string; responded_at: string | null }>(
      `SELECT u.*, f.status AS follow_status, f.created_at AS requested_at, f.responded_at
       FROM user_follows f
       JOIN users u ON u.id = f.follower_id
       WHERE f.following_id = $1
         AND u.deleted_at IS NULL
         AND u.is_banned = 0
       ORDER BY CASE WHEN f.status = 'PENDING' THEN 0 ELSE 1 END, f.created_at DESC`,
      [me.id]
    ),
    db.query<UserRow & { follow_status: 'PENDING' | 'ACCEPTED'; requested_at: string; responded_at: string | null }>(
      `SELECT u.*, f.status AS follow_status, f.created_at AS requested_at, f.responded_at
       FROM user_follows f
       JOIN users u ON u.id = f.following_id
       WHERE f.follower_id = $1
         AND u.deleted_at IS NULL
         AND u.is_banned = 0
       ORDER BY f.created_at DESC`,
      [me.id]
    ),
  ]);

  const pendingIds = incomingRows.map((r) => r.id);
  const [callStats, ratingStats]: [
    Array<{ user_id: string; call_type: string; total_sec: number | string }>,
    Array<{ rated_user_id: string; avg_stars: number | string; rating_count: number | string }>,
  ] =
    pendingIds.length === 0
      ? [[], []]
      : await Promise.all([
          db.query<{ user_id: string; call_type: string; total_sec: number | string }>(
            `SELECT user_id, call_type, COALESCE(SUM(duration_seconds), 0) AS total_sec
             FROM (
               SELECT caller_id AS user_id, call_type, duration_seconds FROM calls WHERE caller_id IN (${pendingIds
                 .map((_, i) => `$${i + 1}`)
                 .join(', ')})
               UNION ALL
               SELECT callee_id AS user_id, call_type, duration_seconds FROM calls WHERE callee_id IN (${pendingIds
                 .map((_, i) => `$${i + 1}`)
                 .join(', ')})
             ) t
             GROUP BY user_id, call_type`,
            pendingIds
          ),
          db.query<{ rated_user_id: string; avg_stars: number | string; rating_count: number | string }>(
            `SELECT rated_user_id, AVG(stars) AS avg_stars, COUNT(*) AS rating_count
             FROM call_ratings
             WHERE rated_user_id IN (${pendingIds.map((_, i) => `$${i + 1}`).join(', ')})
             GROUP BY rated_user_id`,
            pendingIds
          ),
        ]);

  const audioMap = new Map<string, number>();
  const videoMap = new Map<string, number>();
  for (const row of callStats) {
    if (row.call_type === 'VIDEO') videoMap.set(row.user_id, Number(row.total_sec ?? 0));
    else audioMap.set(row.user_id, Number(row.total_sec ?? 0));
  }
  const rateMap = new Map(ratingStats.map((r) => [r.rated_user_id, r]));

  const enrich = (r: UserRow & { follow_status: 'PENDING' | 'ACCEPTED'; requested_at: string; responded_at: string | null }) => {
    const rate = rateMap.get(r.id);
    return {
      profile: toPublicProfile(r),
      status: r.follow_status,
      requestedAt: r.requested_at,
      respondedAt: r.responded_at,
      audioSeconds: audioMap.get(r.id) ?? 0,
      videoSeconds: videoMap.get(r.id) ?? 0,
      ratingAvg: rate ? Math.round(Number(rate.avg_stars) * 10) / 10 : null,
      ratingCount: rate ? Number(rate.rating_count) : 0,
    };
  };

  res.json({
    requests: incomingRows.filter((r) => r.follow_status === 'PENDING').map(enrich),
    followers: incomingRows.filter((r) => r.follow_status === 'ACCEPTED').map(enrich),
    following: followingRows.map((r) => ({
      profile: toPublicProfile(r),
      status: r.follow_status,
      requestedAt: r.requested_at,
      respondedAt: r.responded_at,
    })),
  });
});

// Accept or Decline a Follow Request
profilesRouter.post('/follow-requests/:followerId/respond', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ action: z.enum(['ACCEPT', 'REJECT']) }).parse(req.body);
    const me = req.user!;
    const followerId = String(req.params.followerId);

    const existing = await db.queryOne<{ status: string }>(
      'SELECT status FROM user_follows WHERE follower_id = $1 AND following_id = $2',
      [followerId, me.id]
    );
    if (!existing) {
      res.status(404).json({ error: 'Follow request not found' });
      return;
    }

    if (body.action === 'REJECT') {
      await db.execute('DELETE FROM user_follows WHERE follower_id = $1 AND following_id = $2', [followerId, me.id]);
      broadcastSparksChanged();
      res.json({ status: 'NONE', accepted: false });
      return;
    }

    const now = new Date().toISOString();
    await db.execute(
      "UPDATE user_follows SET status = 'ACCEPTED', responded_at = $1 WHERE follower_id = $2 AND following_id = $3",
      [now, followerId, me.id]
    );

    emitToUser(followerId, 'follow:accepted', {
      host: toPublicProfile(me),
      acceptedAt: now,
    });
    broadcastSparksChanged();

    res.json({ status: 'ACCEPTED', accepted: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to respond to request' });
  }
});

// Remove an accepted follower (re-locks Sparks for them immediately)
profilesRouter.delete('/followers/:followerId', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const followerId = String(req.params.followerId);
  await db.execute('DELETE FROM user_follows WHERE follower_id = $1 AND following_id = $2', [followerId, me.id]);
  broadcastSparksChanged();
  res.json({ removed: true });
});

// Send Follow Request (starts in PENDING / Requested until user accepts)
profilesRouter.post('/:userId/follow', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const targetUserId = String(req.params.userId);
  if (targetUserId === me.id) {
    res.status(400).json({ error: 'Cannot follow yourself' });
    return;
  }

  const target = await db.queryOne<UserRow>(
    'SELECT * FROM users WHERE id = $1 AND is_banned = 0 AND deleted_at IS NULL',
    [targetUserId]
  );
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }
  if (me.gender !== 'MALE' || target.gender !== 'FEMALE') {
    res.status(403).json({ error: 'Only callers can send follow requests to hosts' });
    return;
  }
  if (await isBlockedBetween(me.id, targetUserId)) {
    res.status(403).json({ error: 'Cannot follow a blocked account' });
    return;
  }

  const existing = await db.queryOne<{ status: 'PENDING' | 'ACCEPTED' }>(
    'SELECT status FROM user_follows WHERE follower_id = $1 AND following_id = $2',
    [me.id, targetUserId]
  );
  if (existing) {
    res.json({ status: existing.status });
    return;
  }

  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO user_follows (follower_id, following_id, status, created_at)
     VALUES ($1, $2, 'PENDING', $3)`,
    [me.id, targetUserId, now]
  );

  emitToUser(targetUserId, 'follow:request', {
    fromUser: toPublicProfile(me),
    requestedAt: now,
  });
  broadcastSparksChanged();

  res.json({ status: 'PENDING' });
});

// Cancel Pending Follow Request or Unfollow
profilesRouter.delete('/:userId/follow', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const targetUserId = String(req.params.userId);
  await db.execute('DELETE FROM user_follows WHERE follower_id = $1 AND following_id = $2', [me.id, targetUserId]);
  broadcastSparksChanged();
  res.json({ status: 'NONE' });
});

// Privacy-Safe Full Profile (for both Boys and Girls)
profilesRouter.get('/:userId', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const targetUserId = String(req.params.userId);

  const target = await db.queryOne<UserRow>(
    'SELECT * FROM users WHERE id = $1 AND is_banned = 0 AND deleted_at IS NULL',
    [targetUserId]
  );
  if (!target) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  if (target.id !== me.id && (await isBlockedBetween(me.id, target.id))) {
    res.status(403).json({ error: 'Profile unavailable due to a safety block.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const [
    myFollowRow,
    incomingFollowRow,
    followersRows,
    followingCountRow,
    callStatsRows,
    reviewsRows,
    ratingAggRow,
    activeSparks,
  ] = await Promise.all([
    target.id === me.id
      ? Promise.resolve(null as { status: 'PENDING' | 'ACCEPTED' } | null)
      : db.queryOne<{ status: 'PENDING' | 'ACCEPTED' }>(
          'SELECT status FROM user_follows WHERE follower_id = $1 AND following_id = $2',
          [me.id, target.id]
        ),
    target.id === me.id
      ? Promise.resolve(null as { status: 'PENDING' | 'ACCEPTED' } | null)
      : db.queryOne<{ status: 'PENDING' | 'ACCEPTED' }>(
          'SELECT status FROM user_follows WHERE follower_id = $1 AND following_id = $2',
          [target.id, me.id]
        ),
    db.query<UserRow & { accepted_at: string }>(
      `SELECT u.*, COALESCE(f.responded_at, f.created_at) AS accepted_at
       FROM user_follows f
       JOIN users u ON u.id = f.follower_id
       WHERE f.following_id = $1
         AND f.status = 'ACCEPTED'
         AND u.deleted_at IS NULL
         AND u.is_banned = 0
       ORDER BY accepted_at DESC
       LIMIT 100`,
      [target.id]
    ),
    db.queryOne<{ cnt: number | string }>(
      "SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = $1 AND status = 'ACCEPTED'",
      [target.id]
    ),
    db.query<{ call_type: string; total_sec: number | string; call_count: number | string }>(
      `SELECT call_type, COALESCE(SUM(duration_seconds), 0) AS total_sec, COUNT(*) AS call_count
       FROM calls
       WHERE (caller_id = $1 OR callee_id = $1) AND duration_seconds > 0
       GROUP BY call_type`,
      [target.id]
    ),
    db.query<{
      id: string;
      stars: number;
      vibe_tag: string;
      created_at: string;
      rater_id: string;
      rater_nickname: string;
      rater_handle: string;
      rater_avatar_id: string;
      rater_gender: 'MALE' | 'FEMALE';
    }>(
      `SELECT cr.id, cr.stars, cr.vibe_tag, cr.created_at,
              u.id AS rater_id, u.nickname AS rater_nickname, u.public_handle AS rater_handle,
              u.avatar_id AS rater_avatar_id, u.gender AS rater_gender
       FROM call_ratings cr
       JOIN users u ON u.id = cr.rater_id
       WHERE cr.rated_user_id = $1 AND u.deleted_at IS NULL
       ORDER BY cr.created_at DESC
       LIMIT 20`,
      [target.id]
    ),
    db.queryOne<{ avg_stars: number | string | null; rating_count: number | string }>(
      'SELECT AVG(stars) AS avg_stars, COUNT(*) AS rating_count FROM call_ratings WHERE rated_user_id = $1',
      [target.id]
    ),
    target.gender === 'FEMALE'
      ? db.query<{
          id: string;
          media_type: string;
          caption: string;
          media_url: string | null;
          bg_tone: string;
          expires_at: string;
          created_at: string;
        }>(
          `SELECT id, media_type, caption, media_url, bg_tone, expires_at, created_at
           FROM host_sparks
           WHERE host_id = $1 AND expires_at > $2
           ORDER BY created_at DESC`,
          [target.id, nowIso]
        )
      : Promise.resolve(
          [] as Array<{
            id: string;
            media_type: string;
            caption: string;
            media_url: string | null;
            bg_tone: string;
            expires_at: string;
            created_at: string;
          }>
        ),
  ]);

  let audioSeconds = 0;
  let videoSeconds = 0;
  let totalCalls = 0;
  for (const row of callStatsRows) {
    const sec = Number(row.total_sec ?? 0);
    const cnt = Number(row.call_count ?? 0);
    totalCalls += cnt;
    if (row.call_type === 'VIDEO') videoSeconds += sec;
    else audioSeconds += sec;
  }

  const followStatus: 'SELF' | 'NONE' | 'PENDING' | 'ACCEPTED' =
    target.id === me.id ? 'SELF' : (myFollowRow?.status ?? 'NONE');
  const incomingFollowStatus: 'NONE' | 'PENDING' | 'ACCEPTED' =
    target.id === me.id ? 'NONE' : (incomingFollowRow?.status ?? 'NONE');

  const isUnlocked = target.id === me.id || followStatus === 'ACCEPTED';
  let sparkItems: Array<{
    id: string;
    mediaType: string;
    caption: string;
    mediaUrl: string | null;
    bgTone: string;
    expiresAt: string;
    createdAt: string;
    viewedByMe: boolean;
    viewCount?: number;
    myReaction: string | null;
    reactionCount: number;
    reactions: Array<{ emoji: string; count: number }>;
  }> = [];

  if (target.gender === 'FEMALE' && isUnlocked && activeSparks.length > 0) {
    const sparkIds = activeSparks.map((s) => s.id);
    const inClause = sparkIds.map((_, i) => `$${i + 1}`).join(', ');
    const [myViews, viewCounts, myReactions, reactionAggs] = await Promise.all([
      db.query<{ spark_id: string }>(
        `SELECT spark_id FROM spark_views WHERE viewer_id = $1 AND spark_id IN (${sparkIds
          .map((_, i) => `$${i + 2}`)
          .join(', ')})`,
        [me.id, ...sparkIds]
      ),
      target.id === me.id
        ? db.query<{ spark_id: string; cnt: number | string }>(
            `SELECT spark_id, COUNT(*) AS cnt FROM spark_views WHERE spark_id IN (${inClause}) GROUP BY spark_id`,
            sparkIds
          )
        : Promise.resolve([] as Array<{ spark_id: string; cnt: number | string }>),
      db.query<{ spark_id: string; emoji: string }>(
        `SELECT spark_id, emoji FROM spark_reactions WHERE reactor_id = $1 AND spark_id IN (${sparkIds
          .map((_, i) => `$${i + 2}`)
          .join(', ')})`,
        [me.id, ...sparkIds]
      ),
      db.query<{ spark_id: string; emoji: string; cnt: number | string }>(
        `SELECT spark_id, emoji, COUNT(*) AS cnt FROM spark_reactions WHERE spark_id IN (${inClause}) GROUP BY spark_id, emoji`,
        sparkIds
      ),
    ]);
    const myViewSet = new Set(myViews.map((v) => v.spark_id));
    const countMap = new Map(viewCounts.map((c) => [c.spark_id, Number(c.cnt ?? 0)]));
    const myReactionMap = new Map(myReactions.map((r) => [r.spark_id, r.emoji]));
    const reactionGroupMap = new Map<string, Array<{ emoji: string; count: number }>>();
    for (const r of reactionAggs) {
      const list = reactionGroupMap.get(r.spark_id) ?? [];
      list.push({ emoji: r.emoji, count: Number(r.cnt ?? 0) });
      reactionGroupMap.set(r.spark_id, list);
    }

    sparkItems = activeSparks.map((s) => {
      const reactions = (reactionGroupMap.get(s.id) ?? []).sort((a, b) => b.count - a.count);
      const reactionCount = reactions.reduce((sum, r) => sum + r.count, 0);
      return {
        id: s.id,
        mediaType: s.media_type,
        caption: s.caption,
        mediaUrl: s.media_url,
        bgTone: s.bg_tone,
        expiresAt: s.expires_at,
        createdAt: s.created_at,
        viewedByMe: target.id === me.id || myViewSet.has(s.id),
        ...(target.id === me.id ? { viewCount: countMap.get(s.id) ?? 0 } : {}),
        myReaction: myReactionMap.get(s.id) ?? null,
        reactionCount,
        reactions,
      };
    });
  }

  const ratingCount = Number(ratingAggRow?.rating_count ?? 0);
  const rawAvg = ratingAggRow?.avg_stars;
  const ratingAvg = ratingCount > 0 && rawAvg != null ? Math.round(Number(rawAvg) * 10) / 10 : null;

  res.json({
    profile: toPublicProfile(target),
    follow: {
      status: followStatus,
      incomingStatus: incomingFollowStatus,
    },
    stats: {
      followersCount: followersRows.length,
      followingCount: Number(followingCountRow?.cnt ?? 0),
      audioSeconds,
      videoSeconds,
      totalCalls,
      ratingAvg,
      ratingCount,
    },
    followers: followersRows.map((f) => ({
      id: f.id,
      publicHandle: f.public_handle,
      nickname: f.nickname,
      avatarId: f.avatar_id,
      gender: f.gender,
      isOnline: Boolean(f.is_online),
      acceptedAt: f.accepted_at,
    })),
    reviews: reviewsRows.map((r) => ({
      id: r.id,
      stars: Number(r.stars),
      vibeTag: r.vibe_tag,
      createdAt: r.created_at,
      rater: {
        id: r.rater_id,
        publicHandle: r.rater_handle,
        nickname: r.rater_nickname,
        avatarId: r.rater_avatar_id,
        gender: r.rater_gender,
      },
    })),
    sparks:
      target.gender === 'FEMALE'
        ? {
            isPrivate: true,
            isUnlocked,
            count: activeSparks.length,
            items: sparkItems,
          }
        : null,
  });
});

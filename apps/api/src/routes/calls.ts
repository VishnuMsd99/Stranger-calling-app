import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/adapter';
import { AuthenticatedRequest, requireUser } from '../middleware/auth';
import { matchmakingQueue } from '../services/matchmaking';
import { createMediaSession } from '../services/media';
import { sendIncomingCallPush } from '../services/push';
import { getPlatformSettings } from '../services/settings';
import { CallRow, processCallHeartbeat, sendVirtualGift } from '../services/wallet';
import { toPublicProfile, UserRow } from '../types';
import { broadcastHostsChanged, emitToUser, endCallById, expireStaleRingingCalls } from '../socket';

export const callsRouter = Router();

interface PendingVideoSwitch {
  fromUserId: string;
  fromNickname: string;
  videoRatePerMin: number;
  requestedAt: number;
}

const pendingVideoSwitchRequests = new Map<string, PendingVideoSwitch>();

function getPendingVideoSwitchForUser(callId: string, viewerUserId: string) {
  const entry = pendingVideoSwitchRequests.get(callId);
  if (!entry) return null;
  if (Date.now() - entry.requestedAt > 10 * 60 * 1000) {
    pendingVideoSwitchRequests.delete(callId);
    return null;
  }
  if (entry.fromUserId === viewerUserId) return null;
  return {
    fromUserId: entry.fromUserId,
    fromNickname: entry.fromNickname,
    videoRatePerMin: entry.videoRatePerMin,
  };
}

const ICEBREAKER_CARDS = [
  { id: 'ice-1', text: 'What is one Malayalam or Indian movie you can rewatch ten times?', malayalam: 'പത്തു തവണ വേണമെങ്കിലും വീണ്ടും കാണാവുന്ന നിങ്ങളുടെ പ്രിയപ്പെട്ട സിനിമ ഏതാണ്?' },
  { id: 'ice-2', text: 'If you had a free flight tomorrow anywhere in India, where would you go?', malayalam: 'നാളെ ഫ്രീ ആയി ഒരു യാത്ര പോകാൻ അവസരം കിട്ടിയാൽ എവിടെ പോകും?' },
  { id: 'ice-3', text: 'Play 2 Truths and 1 Lie! Tell 3 quick facts and let the other guess the lie.', malayalam: '2 സത്യവും 1 കള്ളവും പറയാം! ഇതിൽ ഏതാണ് കള്ളമെന്ന് കണ്ടുപിടിക്കൂ.' },
  { id: 'ice-4', text: 'Night person or morning person? What keeps you awake past midnight?', malayalam: 'രാത്രി ഉറങ്ങാതിരിക്കാറുണ്ടോ? സാധാരണ രാത്രി എന്താണ് ചെയ്യാറ്?' },
  { id: 'ice-5', text: 'Tea (Chaya) or Filter Coffee? Describe your ideal rainy evening snack.', malayalam: 'ചായയാണോ കാപ്പിയാണോ ഇഷ്ടം? മഴയുള്ള വൈകുന്നേരത്ത് നിങ്ങളുടെ ഇഷ്ട ഭക്ഷണം എന്താണ്?' },
  { id: 'clues-1', text: 'Three Clues (Film Game): Pick a Malayalam movie & give 3 clues without saying its title!', malayalam: 'ത്രീ ക്ലൂസ് (സിനിമ ഗെയിം): പേര് പറയാതെ ഒരു മലയാള സിനിമയുടെ 3 സൂചനകൾ നൽകൂ!' },
  { id: 'clues-2', text: 'Switch Languages: Order your favourite café snack in English, then take a hint in Malayalam.', malayalam: 'ഭാഷാ മാറ്റം: ഇംഗ്ലീഷിൽ ഒരു കഫേ ഓർഡർ പറയൂ, മലയാളത്തിൽ മറുപടി തരൂ.' },
];

function containsRestrictedContactInfo(text: string): boolean {
  const compact = text.normalize('NFKC').replace(/[\s()+-]/g, '');
  return /[0-9]{5}|@|https?:|www\.|\.(com|in|org|net)\b|whatsapp|telegram|instagram|\bupi\b/i.test(compact);
}

async function getBlockedUserIds(userId: string): Promise<Set<string>> {
  const rows = await db.query<{ blocker_id: string; blocked_id: string }>(
    'SELECT blocker_id, blocked_id FROM user_blocks WHERE blocker_id = $1 OR blocked_id = $1',
    [userId]
  );
  const set = new Set<string>();
  for (const r of rows) {
    if (r.blocker_id !== userId) set.add(r.blocker_id);
    if (r.blocked_id !== userId) set.add(r.blocked_id);
  }
  return set;
}

async function createCallRecord(params: {
  caller: UserRow;
  callee: UserRow;
  callType: 'AUDIO' | 'VIDEO';
  matchMode: 'ROULETTE' | 'DIRECT';
  language: string;
}) {
  const callId = crypto.randomUUID();
  const roomName = `room_${callId.slice(0, 12)}`;
  const now = new Date().toISOString();

  const initialStatus = params.matchMode === 'DIRECT' ? 'RINGING' : 'ACTIVE';
  const initialReveal = params.callType === 'VIDEO' ? 1 : 0;

  await db.withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO calls (
        id, caller_id, callee_id, call_type, match_mode, language, room_name, status,
        caller_reveal_consent, callee_reveal_consent, started_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        callId,
        params.caller.id,
        params.callee.id,
        params.callType,
        params.matchMode,
        params.language,
        roomName,
        initialStatus,
        initialReveal,
        initialReveal,
        now,
      ]
    );
    await tx.execute('UPDATE users SET is_busy = 1 WHERE id IN ($1, $2)', [params.caller.id, params.callee.id]);
  });

  const callerMedia = await createMediaSession(roomName, params.caller.id, params.caller.nickname);
  const calleeMedia = await createMediaSession(roomName, params.callee.id, params.callee.nickname);
  broadcastHostsChanged();

  return { callId, roomName, callerMedia, calleeMedia };
}

callsRouter.get('/icebreakers', (_req, res) => {
  res.json({ cards: ICEBREAKER_CARDS });
});

// Safety Centre: user's submitted reports & blocked accounts
callsRouter.get('/safety/overview', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const reports = await db.query<{
    id: string;
    reported_nickname: string;
    reason: string;
    status: string;
    created_at: string;
  }>(
    `SELECT r.id, COALESCE(u.nickname, 'Unknown') AS reported_nickname, r.reason, r.status, r.created_at
     FROM reports r
     LEFT JOIN users u ON u.id = r.reported_user_id
     WHERE r.reporter_id = $1
     ORDER BY r.created_at DESC LIMIT 25`,
    [me.id]
  );

  const blocks = await db.query<{
    blocked_id: string;
    nickname: string;
    public_handle: string;
    avatar_id: string;
    created_at: string;
  }>(
    `SELECT b.blocked_id, u.nickname, u.public_handle, u.avatar_id, b.created_at
     FROM user_blocks b
     JOIN users u ON u.id = b.blocked_id
     WHERE b.blocker_id = $1
     ORDER BY b.created_at DESC`,
    [me.id]
  );

  res.json({ reports, blocks });
});

callsRouter.post('/safety/block', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ targetUserId: z.string().min(1) }).parse(req.body);
    const me = req.user!;
    const now = new Date().toISOString();
    await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (blocker_id, blocked_id) DO NOTHING`,
        [me.id, body.targetUserId, now]
      );
      await tx.execute(
        `UPDATE reconnect_invites SET status = 'REMOVED'
         WHERE (from_user_id = $1 AND to_user_id = $2) OR (from_user_id = $2 AND to_user_id = $1)`,
        [me.id, body.targetUserId]
      );
      await tx.execute(
        `DELETE FROM user_favorites
         WHERE (user_id = $1 AND favorite_user_id = $2) OR (user_id = $2 AND favorite_user_id = $1)`,
        [me.id, body.targetUserId]
      );
      await tx.execute(
        `DELETE FROM user_follows
         WHERE (follower_id = $1 AND following_id = $2) OR (follower_id = $2 AND following_id = $1)`,
        [me.id, body.targetUserId]
      );
    });
    res.json({ blocked: true, targetUserId: body.targetUserId });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Block failed' });
  }
});

callsRouter.delete('/safety/blocks/:blockedId', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  await db.execute('DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [
    me.id,
    String(req.params.blockedId),
  ]);
  res.json({ unblocked: true });
});

// Mutual 24-hour alias reconnections ("Again" tab)
callsRouter.get('/reconnects', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const blocked = await getBlockedUserIds(me.id);
  const now = new Date().toISOString();

  const rows = await db.query<{
    id: string;
    call_id: string;
    from_user_id: string;
    to_user_id: string;
    topic: string;
    language: string;
    status: string;
    expires_at: string;
    created_at: string;
  }>(
    `SELECT * FROM reconnect_invites
     WHERE (from_user_id = $1 OR to_user_id = $1)
       AND status != 'REMOVED'
       AND expires_at > $2
     ORDER BY created_at DESC LIMIT 30`,
    [me.id, now]
  );

  // Only reveal pending requests SENT by me, OR mutual connections agreed by BOTH sides!
  // Never expose unreciprocated incoming requests as a rejection pressure signal.
  const invites = [];
  for (const r of rows) {
    if (r.status === 'PENDING' && r.from_user_id !== me.id) continue;
    const peerId = r.from_user_id === me.id ? r.to_user_id : r.from_user_id;
    if (blocked.has(peerId)) continue;
    const peer = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL', [peerId]);
    if (!peer) continue;
    invites.push({
      id: r.id,
      callId: r.call_id,
      topic: r.topic,
      language: r.language,
      status: r.status,
      expiresAt: r.expires_at,
      peer: toPublicProfile(peer),
    });
  }

  res.json({ invites });
});

callsRouter.delete('/reconnects/:inviteId', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  await db.execute(
    `UPDATE reconnect_invites SET status = 'REMOVED'
     WHERE id = $1 AND (from_user_id = $2 OR to_user_id = $2)`,
    [String(req.params.inviteId), me.id]
  );
  res.json({ removed: true });
});

// Recent Call History (for "Again" tab)
callsRouter.get('/recent', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const blocked = await getBlockedUserIds(me.id);
  const favRows = await db.query<{ favorite_user_id: string }>(
    'SELECT favorite_user_id FROM user_favorites WHERE user_id = $1',
    [me.id]
  );
  const favSet = new Set(favRows.map((f) => f.favorite_user_id));

  const rows = await db.query<CallRow>(
    `SELECT * FROM calls
     WHERE caller_id = $1 OR callee_id = $1
     ORDER BY started_at DESC LIMIT 30`,
    [me.id]
  );

  const recentCalls = [];
  for (const call of rows) {
    const peerId = call.caller_id === me.id ? call.callee_id : call.caller_id;
    if (blocked.has(peerId)) continue;
    const peer = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL', [peerId]);
    if (!peer) continue;
    recentCalls.push({
      callId: call.id,
      callType: call.call_type,
      matchMode: call.match_mode,
      status: call.status,
      durationSeconds: Number(call.duration_seconds),
      coinsCharged: Number(call.coins_charged),
      hostEarnedPaise: Number(call.host_earned_paise),
      startedAt: call.started_at,
      endedAt: call.ended_at,
      endReason: call.end_reason,
      isInitiator: call.caller_id === me.id,
      isFavorite: favSet.has(peer.id),
      peer: toPublicProfile(peer),
    });
  }

  res.json({ calls: recentCalls });
});

// Favorites list & toggle endpoints
callsRouter.get('/favorites', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const blocked = await getBlockedUserIds(me.id);
  const rows = await db.query<UserRow & { favorited_at: string; fav_note?: string }>(
    `SELECT u.*, f.created_at AS favorited_at, COALESCE(f.note, '') AS fav_note
     FROM user_favorites f
     JOIN users u ON u.id = f.favorite_user_id
     WHERE f.user_id = $1 AND u.is_banned = 0 AND u.deleted_at IS NULL
     ORDER BY u.is_online DESC, u.is_busy ASC, f.created_at DESC`,
    [me.id]
  );

  res.json({
    favorites: rows
      .filter((u) => !blocked.has(u.id))
      .map((u) => ({
        ...toPublicProfile(u),
        favoritedAt: u.favorited_at,
        note: u.fav_note ?? '',
      })),
  });
});

callsRouter.post('/favorites/:targetUserId', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const targetId = String(req.params.targetUserId);
  if (targetId === me.id) {
    res.status(400).json({ error: 'Cannot favorite yourself' });
    return;
  }
  const blocked = await getBlockedUserIds(me.id);
  if (blocked.has(targetId)) {
    res.status(403).json({ error: 'Cannot favorite a blocked user' });
    return;
  }
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : undefined;
  const now = new Date().toISOString();
  if (typeof note === 'string') {
    await db.execute(
      `INSERT INTO user_favorites (user_id, favorite_user_id, note, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, favorite_user_id) DO UPDATE SET note = EXCLUDED.note`,
      [me.id, targetId, note, now]
    );
  } else {
    await db.execute(
      `INSERT INTO user_favorites (user_id, favorite_user_id, created_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, favorite_user_id) DO NOTHING`,
      [me.id, targetId, now]
    );
  }
  res.json({ favorited: true, targetUserId: targetId, note });
});

callsRouter.put('/favorites/:targetUserId/note', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  if (me.gender !== 'FEMALE') {
    res.status(403).json({ error: 'Pin notes are available for hosts only' });
    return;
  }
  const targetId = String(req.params.targetUserId);
  if (targetId === me.id) {
    res.status(400).json({ error: 'Cannot note yourself' });
    return;
  }
  const blocked = await getBlockedUserIds(me.id);
  if (blocked.has(targetId)) {
    res.status(403).json({ error: 'Cannot pin a blocked user' });
    return;
  }
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : '';
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO user_favorites (user_id, favorite_user_id, note, created_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, favorite_user_id) DO UPDATE SET note = EXCLUDED.note`,
    [me.id, targetId, note, now]
  );
  res.json({ favorited: true, targetUserId: targetId, note });
});

callsRouter.delete('/favorites/:targetUserId', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const targetId = String(req.params.targetUserId);
  await db.execute('DELETE FROM user_favorites WHERE user_id = $1 AND favorite_user_id = $2', [me.id, targetId]);
  res.json({ favorited: false, targetUserId: targetId });
});

// Fallback polling endpoint for incoming/matched calls (ensures delivery even behind strict CDN proxies)
callsRouter.get('/incoming', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  await expireStaleRingingCalls().catch(() => undefined);
  const rouletteCutoff = new Date(Date.now() - 15_000).toISOString();
  const call = await db.queryOne<CallRow>(
    `SELECT * FROM calls
     WHERE callee_id = $1
       AND (
         status = 'RINGING'
         OR (match_mode = 'ROULETTE' AND status = 'ACTIVE' AND started_at >= $2)
       )
     ORDER BY started_at DESC LIMIT 1`,
    [me.id, rouletteCutoff]
  );
  if (!call) {
    res.json({ call: null });
    return;
  }
  const peerId = call.caller_id === me.id ? call.callee_id : call.caller_id;
  const peerRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [peerId]);
  if (!peerRow) {
    res.json({ call: null });
    return;
  }
  const settings = await getPlatformSettings();
  const ratePerMin = call.call_type === 'VIDEO' ? settings.videoCoinsPerMin : settings.audioCoinsPerMin;
  const media = await createMediaSession(call.room_name, me.id, me.nickname);
  res.json({
    call: {
      callId: call.id,
      roomName: call.room_name,
      callType: call.call_type,
      matchMode: call.match_mode,
      language: call.language,
      peer: toPublicProfile(peerRow),
      media,
      freeVibeCheckSeconds: settings.freeVibeCheckSeconds,
      ratePerMin,
      callStatus: call.status,
      durationSeconds: call.duration_seconds,
      isInitiator: false,
    },
  });
});

// Start a direct 1-on-1 call with an online Verified Host
callsRouter.post('/start', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        targetUserId: z.string().min(1),
        callType: z.enum(['AUDIO', 'VIDEO']),
        language: z.string().default('ml'),
      })
      .parse(req.body);

    const caller = req.user!;
    if (caller.gender === 'FEMALE') {
      res.status(403).json({ error: 'Hosts receive calls from callers and cannot initiate outgoing calls.' });
      return;
    }
    if (caller.id === body.targetUserId) {
      res.status(400).json({ error: 'Cannot call yourself' });
      return;
    }

    const blocked = await getBlockedUserIds(caller.id);
    if (blocked.has(body.targetUserId)) {
      res.status(403).json({ error: 'Cannot connect with a blocked user' });
      return;
    }

    await expireStaleRingingCalls().catch(() => undefined);
    const priorRinging = await db.query<{ id: string }>(
      "SELECT id FROM calls WHERE caller_id = $1 AND status = 'RINGING'",
      [caller.id]
    );
    for (const row of priorRinging) {
      await endCallById(row.id, caller.id, 'USER_ENDED').catch(() => undefined);
    }

    const callee = await db.queryOne<UserRow>(
      'SELECT * FROM users WHERE id = $1 AND is_banned = 0 AND deleted_at IS NULL',
      [body.targetUserId]
    );
    if (!callee) {
      res.status(404).json({ error: 'Host not available' });
      return;
    }
    if (!callee.is_online) {
      res.status(409).json({ error: `${callee.nickname} is currently offline.` });
      return;
    }
    if (callee.is_busy) {
      res.status(409).json({ error: 'Host is currently in another call' });
      return;
    }
    if (callee.gender === 'FEMALE') {
      const hostAcceptsAudio = callee.accepts_audio === undefined || callee.accepts_audio === null ? true : Boolean(callee.accepts_audio);
      const hostAcceptsVideo = callee.accepts_video === undefined || callee.accepts_video === null ? true : Boolean(callee.accepts_video);
      if (body.callType === 'AUDIO' && !hostAcceptsAudio) {
        res.status(409).json({ error: 'Host is currently accepting Video calls only.' });
        return;
      }
      if (body.callType === 'VIDEO' && !hostAcceptsVideo) {
        res.status(409).json({ error: 'Host is currently accepting Audio calls only.' });
        return;
      }
    }

    const settings = await getPlatformSettings();
    const ratePerMin = body.callType === 'VIDEO' ? settings.videoCoinsPerMin : settings.audioCoinsPerMin;
    if (caller.gender === 'MALE' && caller.coin_balance < Math.ceil(ratePerMin / 60)) {
      res.status(402).json({
        error: `You need at least ${Math.ceil(ratePerMin / 60)} coins to start a call.`,
        requiredCoins: Math.ceil(ratePerMin / 60),
      });
      return;
    }

    const { callId, roomName, callerMedia, calleeMedia } = await createCallRecord({
      caller,
      callee,
      callType: body.callType,
      matchMode: 'DIRECT',
      language: body.language,
    });

    emitToUser(callee.id, 'call:incoming', {
      callId,
      roomName,
      callType: body.callType,
      matchMode: 'DIRECT',
      language: body.language,
      peer: toPublicProfile(caller),
      media: calleeMedia,
      freeVibeCheckSeconds: settings.freeVibeCheckSeconds,
      ratePerMin,
      callStatus: 'RINGING',
      durationSeconds: 0,
    });
    sendIncomingCallPush(callee.id, {
      callId,
      callType: body.callType,
      callerAlias: caller.nickname,
    });

    res.json({
      callId,
      roomName,
      callType: body.callType,
      peer: toPublicProfile(callee),
      media: callerMedia,
      freeVibeCheckSeconds: settings.freeVibeCheckSeconds,
      ratePerMin,
      callStatus: 'RINGING',
      durationSeconds: 0,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to start call' });
  }
});

// Join Instant Stranger Roulette Queue (Multi-Language + Mood + Gender Filter)
callsRouter.post('/roulette/join', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        callType: z.enum(['AUDIO', 'VIDEO']),
        language: z.string().min(2).max(8),
        mood: z.string().min(2).max(32).default('Chill Talk'),
        preferredGender: z.enum(['ANY', 'FEMALE', 'MALE']).default('ANY'),
      })
      .parse(req.body);

    const seeker = req.user!;
    const settings = await getPlatformSettings();

    if (seeker.gender === 'FEMALE') {
      const hostAcceptsAudio = seeker.accepts_audio === undefined || seeker.accepts_audio === null ? true : Boolean(seeker.accepts_audio);
      const hostAcceptsVideo = seeker.accepts_video === undefined || seeker.accepts_video === null ? true : Boolean(seeker.accepts_video);
      if (body.callType === 'AUDIO' && !hostAcceptsAudio) {
        res.status(409).json({ error: 'Enable Audio calls on your Go Live screen first.' });
        return;
      }
      if (body.callType === 'VIDEO' && !hostAcceptsVideo) {
        res.status(409).json({ error: 'Enable Video calls on your Go Live screen first.' });
        return;
      }
    }

    if (seeker.gender === 'MALE') {
      const rateNeeded = body.callType === 'VIDEO' ? settings.videoCoinsPerMin : settings.audioCoinsPerMin;
      const filterFee = body.preferredGender === 'FEMALE' ? settings.genderFilterCoins : 0;
      if (seeker.coin_balance < rateNeeded + filterFee) {
        res.status(402).json({
          error: `Need at least ${rateNeeded + filterFee} coins for this match.`,
          requiredCoins: rateNeeded + filterFee,
        });
        return;
      }
    }

    const blocked = await getBlockedUserIds(seeker.id);
    const seekerEntry = {
      userId: seeker.id,
      gender: seeker.gender,
      language: body.language,
      mood: body.mood,
      callType: body.callType,
      preferredGender: body.preferredGender,
      joinedAt: Date.now(),
    };

    const match = matchmakingQueue.findMatch(seekerEntry, blocked);
    if (!match) {
      matchmakingQueue.join(seekerEntry);
      res.json({ matched: false, queueSize: matchmakingQueue.size() });
      return;
    }

    const peerRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1 AND is_banned = 0 AND deleted_at IS NULL', [
      match.userId,
    ]);
    const peerIncompatible =
      !peerRow ||
      (peerRow.gender === 'FEMALE' &&
        ((body.callType === 'AUDIO' && peerRow.accepts_audio === 0) ||
          (body.callType === 'VIDEO' && peerRow.accepts_video === 0)));
    if (peerIncompatible) {
      if (!peerRow) matchmakingQueue.leave(match.userId);
      matchmakingQueue.join(seekerEntry);
      res.json({ matched: false, queueSize: matchmakingQueue.size() });
      return;
    }
    matchmakingQueue.leave(match.userId);

    // Ensure male pays when pairing male + female
    const caller = seeker.gender === 'MALE' ? seeker : peerRow;
    const callee = caller.id === seeker.id ? peerRow : seeker;

    const { callId, roomName, callerMedia, calleeMedia } = await createCallRecord({
      caller,
      callee,
      callType: body.callType,
      matchMode: 'ROULETTE',
      language: body.language,
    });

    const seekerMedia = seeker.id === caller.id ? callerMedia : calleeMedia;
    const peerMedia = seeker.id === caller.id ? calleeMedia : callerMedia;
    const ratePerMin = body.callType === 'VIDEO' ? settings.videoCoinsPerMin : settings.audioCoinsPerMin;

    emitToUser(peerRow.id, 'roulette:matched', {
      callId,
      roomName,
      callType: body.callType,
      language: body.language,
      peer: toPublicProfile(seeker),
      media: peerMedia,
      freeVibeCheckSeconds: settings.freeVibeCheckSeconds,
      ratePerMin,
      callStatus: 'ACTIVE',
      durationSeconds: 0,
      isInitiator: peerRow.id === caller.id,
    });
    sendIncomingCallPush(peerRow.id, {
      callId,
      callType: body.callType,
      callerAlias: seeker.nickname,
    });

    res.json({
      matched: true,
      callId,
      roomName,
      callType: body.callType,
      peer: toPublicProfile(peerRow),
      media: seekerMedia,
      freeVibeCheckSeconds: settings.freeVibeCheckSeconds,
      ratePerMin,
      callStatus: 'ACTIVE',
      durationSeconds: 0,
      isInitiator: seeker.id === caller.id,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Matchmaking error' });
  }
});

callsRouter.post('/roulette/leave', requireUser, (req: AuthenticatedRequest, res) => {
  matchmakingQueue.leave(req.user!.id);
  res.json({ left: true });
});

// Callee accepts ringing call (resets timer anchor to 0 for both devices)
callsRouter.post('/:callId/accept', requireUser, async (req: AuthenticatedRequest, res) => {
  const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
  if (!call) {
    res.status(404).json({ error: 'Call not found' });
    return;
  }
  const now = new Date().toISOString();
  await db.execute(
    "UPDATE calls SET status = 'ACTIVE', started_at = $1, duration_seconds = 0 WHERE id = $2 AND status = 'RINGING'",
    [now, call.id]
  );
  emitToUser(call.caller_id, 'call:accepted', { callId: call.id, calleeId: req.user!.id, startedAt: now });
  emitToUser(call.callee_id, 'call:accepted', { callId: call.id, calleeId: req.user!.id, startedAt: now });
  res.json({ accepted: true, callId: call.id, startedAt: now });
});

function computeSyncedDurationSeconds(call: CallRow): number {
  if (call.status === 'RINGING') return 0;
  const recorded = Number(call.duration_seconds ?? 0);
  if (!call.started_at) return recorded;
  const startMs = new Date(call.started_at).getTime();
  if (!Number.isFinite(startMs)) return recorded;
  const endMs = call.ended_at ? new Date(call.ended_at).getTime() : Date.now();
  const wallSec = Number.isFinite(endMs) ? Math.max(0, Math.floor((endMs - startMs) / 1000)) : 0;
  return Math.max(recorded, wallSec);
}

// Status polling endpoint so both Caller & Callee stay synced even if a socket tick is missed
callsRouter.get('/:callId/status', requireUser, async (req: AuthenticatedRequest, res) => {
  const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
  if (!call) {
    res.status(404).json({ error: 'Call not found' });
    return;
  }
  const me = req.user!;
  if (call.caller_id !== me.id && call.callee_id !== me.id) {
    res.status(403).json({ error: 'Not authorized' });
    return;
  }
  const settings = await getPlatformSettings();
  const participants = await db.query<{ id: string; gender: string; coin_balance: number; host_earnings_paise: number }>(
    'SELECT id, gender, coin_balance, host_earnings_paise FROM users WHERE id IN ($1, $2)',
    [call.caller_id, call.callee_id]
  );
  const callerRow = participants.find((p) => p.id === call.caller_id);
  const payerRow = participants.find((p) => p.gender === 'MALE') ?? callerRow;
  const earnerRow = participants.find((p) => p.gender === 'FEMALE');
  const syncedDuration = computeSyncedDurationSeconds(call);
  const effectiveActive = Math.max(0, syncedDuration - call.dark_screen_paused_seconds);
  res.json({
    callId: call.id,
    status: call.status,
    callType: call.call_type,
    startedAt: call.started_at,
    ratePerMin: call.call_type === 'VIDEO' ? settings.videoCoinsPerMin : settings.audioCoinsPerMin,
    mutuallyRevealed: Boolean(call.caller_reveal_consent && call.callee_reveal_consent),
    durationSeconds: syncedDuration,
    inFreeVibeCheck: effectiveActive <= settings.freeVibeCheckSeconds,
    totalCoinsCharged: call.coins_charged,
    callerCoinBalance: Number(payerRow?.coin_balance ?? 0),
    hostEarnedPaiseTotal: call.host_earned_paise,
    hostEarningsPaise: earnerRow ? Number(earnerRow.host_earnings_paise) : undefined,
    pendingVideoSwitch: call.call_type === 'AUDIO' ? getPendingVideoSwitchForUser(call.id, me.id) : null,
    endReason: call.end_reason,
  });
});

// 5s Heartbeat Coin Billing + 15s Free Vibe Check + Anti-Dark-Screen Auto-Pause + Timer Sync
callsRouter.post('/:callId/heartbeat', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        deltaSeconds: z.number().int().min(1).max(60).default(5),
        isDarkScreenPaused: z.boolean().optional(),
      })
      .parse(req.body);

    const result = await processCallHeartbeat({
      callId: String(req.params.callId),
      actorUserId: req.user!.id,
      deltaSeconds: body.deltaSeconds,
      isDarkScreenPaused: body.isDarkScreenPaused,
    });

    const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [result.callId]);
    const settings = await getPlatformSettings();
    const syncedDuration = call ? computeSyncedDurationSeconds(call) : result.durationSeconds;
    if (call) {
      const tickPayload = {
        callId: call.id,
        durationSeconds: syncedDuration,
        startedAt: call.started_at,
        inFreeVibeCheck: result.inFreeVibeCheck,
        totalCoinsCharged: result.totalCoinsCharged,
        callerCoinBalance: result.callerCoinBalance,
        hostEarnedPaiseTotal: result.hostEarnedPaiseTotal,
        estimatedRemainingSeconds: result.estimatedRemainingSeconds,
        lowBalanceWarning: result.lowBalanceWarning,
      };
      emitToUser(call.caller_id, 'call:tick', tickPayload);
      emitToUser(call.callee_id, 'call:tick', tickPayload);

      if (result.shouldTerminate) {
        pendingVideoSwitchRequests.delete(call.id);
        const forcePayload = {
          callId: call.id,
          reason: result.terminateReason,
          durationSeconds: syncedDuration,
          coinsCharged: result.totalCoinsCharged,
          hostEarnedPaiseTotal: result.hostEarnedPaiseTotal,
          callerCoinBalance: result.callerCoinBalance,
        };
        emitToUser(call.caller_id, 'call:force-ended', forcePayload);
        emitToUser(call.callee_id, 'call:force-ended', forcePayload);
      }
    }

    res.json({
      ...result,
      durationSeconds: syncedDuration,
      startedAt: call?.started_at ?? null,
      callType: call?.call_type ?? 'AUDIO',
      ratePerMin: call?.call_type === 'VIDEO' ? settings.videoCoinsPerMin : settings.audioCoinsPerMin,
      pendingVideoSwitch: call && call.call_type === 'AUDIO' ? getPendingVideoSwitchForUser(call.id, req.user!.id) : null,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Heartbeat failed' });
  }
});

// Mutual Blur-to-Reveal Video Consent
callsRouter.post('/:callId/reveal', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ consent: z.boolean() }).parse(req.body);
    const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }

    const me = req.user!;
    const isCaller = call.caller_id === me.id;
    const isCallee = call.callee_id === me.id;
    if (!isCaller && !isCallee) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }

    const col = isCaller ? 'caller_reveal_consent' : 'callee_reveal_consent';
    await db.execute(`UPDATE calls SET ${col} = $1 WHERE id = $2`, [body.consent ? 1 : 0, call.id]);
    const updated = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [call.id]);
    const mutuallyRevealed = Boolean(updated?.caller_reveal_consent && updated?.callee_reveal_consent);

    const payload = {
      callId: call.id,
      callerRevealConsent: Boolean(updated?.caller_reveal_consent),
      calleeRevealConsent: Boolean(updated?.callee_reveal_consent),
      mutuallyRevealed,
    };

    emitToUser(call.caller_id, 'call:reveal-updated', payload);
    emitToUser(call.callee_id, 'call:reveal-updated', payload);
    res.json(payload);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Reveal toggle failed' });
  }
});

// Switch active Audio call to Video call with mutual peer acceptance
callsRouter.post('/:callId/video-switch', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        action: z.enum(['REQUEST', 'ACCEPT', 'DECLINE', 'CANCEL']),
      })
      .parse(req.body);

    const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    if (call.status === 'ENDED' || call.status === 'KILLED') {
      res.status(400).json({ error: 'Call has already ended' });
      return;
    }

    const me = req.user!;
    if (call.caller_id !== me.id && call.callee_id !== me.id) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }

    const otherId = call.caller_id === me.id ? call.callee_id : call.caller_id;
    const settings = await getPlatformSettings();

    if (body.action === 'REQUEST') {
      if (call.call_type === 'VIDEO') {
        pendingVideoSwitchRequests.delete(call.id);
        res.json({
          ok: true,
          status: 'ACCEPTED',
          callType: 'VIDEO',
          ratePerMin: settings.videoCoinsPerMin,
        });
        return;
      }
      const otherRow = await db.queryOne<UserRow>('SELECT gender, accepts_video FROM users WHERE id = $1', [otherId]);
      const hostDisablesVideo =
        (me.gender === 'FEMALE' && me.accepts_video === 0) ||
        (otherRow?.gender === 'FEMALE' && otherRow.accepts_video === 0);
      if (hostDisablesVideo) {
        res.status(409).json({ error: 'Host has Video calls turned off right now.' });
        return;
      }
      pendingVideoSwitchRequests.set(call.id, {
        fromUserId: me.id,
        fromNickname: me.nickname,
        videoRatePerMin: settings.videoCoinsPerMin,
        requestedAt: Date.now(),
      });
      emitToUser(otherId, 'call:video-switch-request', {
        callId: call.id,
        fromUserId: me.id,
        fromNickname: me.nickname,
        videoRatePerMin: settings.videoCoinsPerMin,
      });
      res.json({ ok: true, status: 'PENDING', videoRatePerMin: settings.videoCoinsPerMin });
      return;
    }

    if (body.action === 'CANCEL' || body.action === 'DECLINE') {
      pendingVideoSwitchRequests.delete(call.id);
      emitToUser(otherId, 'call:video-switch-response', {
        callId: call.id,
        accepted: false,
        cancelled: body.action === 'CANCEL',
        responderId: me.id,
        responderNickname: me.nickname,
      });
      res.json({ ok: true, status: body.action === 'CANCEL' ? 'CANCELLED' : 'DECLINED' });
      return;
    }

    // ACCEPT: settle all elapsed AUDIO seconds at Audio rate before upgrading call to VIDEO
    pendingVideoSwitchRequests.delete(call.id);
    await processCallHeartbeat({
      callId: call.id,
      actorUserId: me.id,
      deltaSeconds: 1,
      isDarkScreenPaused: false,
    }).catch(() => undefined);
    await db.execute(
      "UPDATE calls SET call_type = 'VIDEO', caller_reveal_consent = 1, callee_reveal_consent = 1 WHERE id = $1",
      [call.id]
    );

    const payload = {
      callId: call.id,
      accepted: true,
      cancelled: false,
      callType: 'VIDEO' as const,
      ratePerMin: settings.videoCoinsPerMin,
      mutuallyRevealed: true,
      responderId: me.id,
      responderNickname: me.nickname,
    };

    emitToUser(call.caller_id, 'call:video-switch-response', payload);
    emitToUser(call.callee_id, 'call:video-switch-response', payload);
    res.json({ ok: true, status: 'ACCEPTED', callType: 'VIDEO', ratePerMin: settings.videoCoinsPerMin });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Video switch failed' });
  }
});

// In-Call Chat Messages (filters contact & payment handles to keep anonymity intact)
callsRouter.post('/:callId/chat', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ content: z.string().min(1).max(240) }).parse(req.body);
    if (containsRestrictedContactInfo(body.content)) {
      res.status(400).json({ error: 'Message held: please keep phone numbers, social handles, and payment details private.' });
      return;
    }
    const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    const sender = req.user!;
    if (call.caller_id !== sender.id && call.callee_id !== sender.id) {
      res.status(403).json({ error: 'Not a participant' });
      return;
    }

    const receiverId = call.caller_id === sender.id ? call.callee_id : call.caller_id;
    const msgId = crypto.randomUUID();
    const now = new Date().toISOString();

    await db.execute(
      `INSERT INTO chat_messages (id, call_id, sender_id, receiver_id, message_type, content, gift_coins, created_at)
       VALUES ($1, $2, $3, $4, 'TEXT', $5, 0, $6)`,
      [msgId, call.id, sender.id, receiverId, body.content, now]
    );

    const message = {
      id: msgId,
      callId: call.id,
      senderId: sender.id,
      senderNickname: sender.nickname,
      messageType: 'TEXT',
      content: body.content,
      createdAt: now,
    };

    emitToUser(receiverId, 'call:chat-message', message);
    res.json({ message });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to send chat' });
  }
});

const VIRTUAL_GIFT_CATALOG: Record<string, number> = {
  Rose: 10,
  Coffee: 20,
  Butterfly: 40,
  Teddy: 75,
  Crown: 120,
  Diamond: 500,
  Rocket: 1250,
  Supercar: 2500,
  Heart: 25,
};

// Send Virtual Gift in Call
callsRouter.post('/:callId/gift', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        giftName: z.string().min(1).max(40),
        giftCoins: z.number().int().min(1).max(100000).optional(),
        quantity: z
          .number()
          .int()
          .refine((q) => [1, 5, 10, 20].includes(q), { message: 'Quantity must be 1, 5, 10, or 20' })
          .default(1),
      })
      .parse(req.body);

    const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }

    const sender = req.user!;
    if (call.caller_id !== sender.id && call.callee_id !== sender.id) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }

    const unitCoins = VIRTUAL_GIFT_CATALOG[body.giftName] ?? body.giftCoins;
    if (!unitCoins || unitCoins < 1) {
      res.status(400).json({ error: 'Unknown gift selection' });
      return;
    }

    const totalCoins = unitCoins * body.quantity;
    const giftLabel = body.quantity > 1 ? `${body.giftName} ×${body.quantity}` : body.giftName;
    const receiverId = call.caller_id === sender.id ? call.callee_id : call.caller_id;
    const result = await sendVirtualGift({
      senderId: sender.id,
      receiverId,
      callId: call.id,
      giftName: giftLabel,
      giftCoins: totalCoins,
    });

    const msgId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO chat_messages (id, call_id, sender_id, receiver_id, message_type, content, gift_coins, created_at)
       VALUES ($1, $2, $3, $4, 'GIFT', $5, $6, $7)`,
      [msgId, call.id, sender.id, receiverId, giftLabel, totalCoins, now]
    );

    emitToUser(receiverId, 'call:gift-received', {
      callId: call.id,
      giftId: msgId,
      giftName: body.giftName,
      quantity: body.quantity,
      unitCoins,
      giftCoins: totalCoins,
      senderId: sender.id,
      senderNickname: sender.nickname,
    });

    res.json({
      ...result,
      giftId: msgId,
      giftName: body.giftName,
      quantity: body.quantity,
      unitCoins,
      totalCoins,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gift failed' });
  }
});

callsRouter.post('/:callId/end', requireUser, async (req: AuthenticatedRequest, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'USER_ENDED';
  pendingVideoSwitchRequests.delete(String(req.params.callId));
  const result = await endCallById(String(req.params.callId), req.user!.id, reason);
  if (result.status === 'NOT_FOUND') {
    res.status(404).json({ error: 'Call not found' });
    return;
  }
  if (result.status === 'FORBIDDEN') {
    res.status(403).json({ error: 'Not authorized' });
    return;
  }
  res.json({
    ended: true,
    callId: String(req.params.callId),
    durationSeconds: result.durationSeconds,
    coinsCharged: result.coinsCharged,
    hostEarnedPaiseTotal: result.hostEarnedPaiseTotal,
    callerCoinBalance: result.callerCoinBalance,
    hostEarningsPaise: result.hostEarningsPaise,
  });
});

// Mutual 24h reconnect invitation ("Ask to meet again")
callsRouter.post('/:callId/reconnect', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    const me = req.user!;
    if (call.caller_id !== me.id && call.callee_id !== me.id) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }
    const otherId = call.caller_id === me.id ? call.callee_id : call.caller_id;
    const blocked = await getBlockedUserIds(me.id);
    if (blocked.has(otherId)) {
      res.status(403).json({ error: 'Cannot reconnect with a blocked account' });
      return;
    }

    const topic = typeof req.body?.topic === 'string' && req.body.topic.trim() ? req.body.topic.trim().slice(0, 40) : 'Chill Talk';
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

    const reciprocal = await db.queryOne<{ id: string; status: string }>(
      `SELECT id, status FROM reconnect_invites
       WHERE call_id = $1 AND from_user_id = $2 AND to_user_id = $3 AND status != 'REMOVED' AND expires_at > $4`,
      [call.id, otherId, me.id, nowIso]
    );

    if (reciprocal) {
      await db.execute("UPDATE reconnect_invites SET status = 'MUTUAL', expires_at = $1 WHERE id = $2", [
        expiresAt,
        reciprocal.id,
      ]);
      emitToUser(otherId, 'reconnect:updated', { callId: call.id, status: 'MUTUAL' });
      res.json({ id: reciprocal.id, status: 'MUTUAL', expiresAt });
      return;
    }

    const existing = await db.queryOne<{ id: string; status: string }>(
      `SELECT id, status FROM reconnect_invites
       WHERE call_id = $1 AND from_user_id = $2 AND to_user_id = $3 AND status != 'REMOVED'`,
      [call.id, me.id, otherId]
    );
    if (existing) {
      res.json({ id: existing.id, status: existing.status, expiresAt });
      return;
    }

    const id = crypto.randomUUID();
    await db.execute(
      `INSERT INTO reconnect_invites (id, call_id, from_user_id, to_user_id, topic, language, status, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7, $8)`,
      [id, call.id, me.id, otherId, topic, call.language, expiresAt, nowIso]
    );
    res.json({ id, status: 'PENDING', expiresAt });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Reconnect failed' });
  }
});

// Post-call vibe rating & feedback
callsRouter.post('/:callId/rate', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        stars: z.number().int().min(1).max(5),
        vibeTag: z.string().min(2).max(32).default('Great Listener'),
      })
      .parse(req.body);

    const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    const me = req.user!;
    if (call.caller_id !== me.id && call.callee_id !== me.id) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }
    const ratedUserId = call.caller_id === me.id ? call.callee_id : call.caller_id;
    const now = new Date().toISOString();

    await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO call_ratings (id, call_id, rater_id, rated_user_id, stars, vibe_tag, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (call_id, rater_id) DO UPDATE SET
           stars = EXCLUDED.stars,
           vibe_tag = EXCLUDED.vibe_tag`,
        [crypto.randomUUID(), call.id, me.id, ratedUserId, body.stars, body.vibeTag, now]
      );
      if (body.stars >= 4) {
        await tx.execute(
          'UPDATE users SET trust_score = MIN(100, trust_score + 1) WHERE id = $1',
          [ratedUserId]
        );
      }
    });

    broadcastHostsChanged();
    res.json({ rated: true, stars: body.stars, vibeTag: body.vibeTag });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rating failed' });
  }
});

// Mandatory Play Store UGC In-App Report & Block (Kills active call immediately if requested!)
callsRouter.post('/safety/report', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        reportedUserId: z.string().min(1),
        callId: z.string().optional(),
        reason: z.string().min(3).max(80),
        details: z.string().max(500).optional(),
        blockUser: z.boolean().default(true),
      })
      .parse(req.body);

    const me = req.user!;
    const reportId = crypto.randomUUID();
    const now = new Date().toISOString();

    await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO reports (id, reporter_id, reported_user_id, call_id, reason, details, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'OPEN', $7)`,
        [reportId, me.id, body.reportedUserId, body.callId ?? null, body.reason, body.details ?? '', now]
      );

      if (body.blockUser) {
        await tx.execute(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (blocker_id, blocked_id) DO NOTHING`,
          [me.id, body.reportedUserId, now]
        );
        await tx.execute(
          `UPDATE reconnect_invites SET status = 'REMOVED'
           WHERE (from_user_id = $1 AND to_user_id = $2) OR (from_user_id = $2 AND to_user_id = $1)`,
          [me.id, body.reportedUserId]
        );
        await tx.execute(
          `DELETE FROM user_favorites
           WHERE (user_id = $1 AND favorite_user_id = $2) OR (user_id = $2 AND favorite_user_id = $1)`,
          [me.id, body.reportedUserId]
        );
        await tx.execute(
          `DELETE FROM user_follows
           WHERE (follower_id = $1 AND following_id = $2) OR (follower_id = $2 AND following_id = $1)`,
          [me.id, body.reportedUserId]
        );
      }

      if (body.callId) {
        await tx.execute(
          `UPDATE calls SET status = 'KILLED', ended_at = $1, end_reason = 'SAFETY_REPORT' WHERE id = $2`,
          [now, body.callId]
        );
        await tx.execute('UPDATE users SET is_busy = 0 WHERE id IN ($1, $2)', [me.id, body.reportedUserId]);
      }
    });

    if (body.callId) {
      emitToUser(body.reportedUserId, 'call:force-ended', { callId: body.callId, reason: 'SAFETY_REPORT' });
    }

    res.json({ reportId, blocked: body.blockUser, status: 'OPEN' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Report failed' });
  }
});

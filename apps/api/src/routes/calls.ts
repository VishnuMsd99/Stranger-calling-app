import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/adapter';
import { AuthenticatedRequest, requireUser } from '../middleware/auth';
import { matchmakingQueue } from '../services/matchmaking';
import { createMediaSession } from '../services/media';
import { getPlatformSettings } from '../services/settings';
import { CallRow, processCallHeartbeat, sendVirtualGift } from '../services/wallet';
import { toPublicProfile, UserRow } from '../types';
import { emitToUser } from '../socket';

export const callsRouter = Router();

const ICEBREAKER_CARDS = [
  { id: 'ice-1', text: 'What is one Malayalam or Indian movie you can rewatch ten times?', malayalam: 'പത്തു തവണ വേണമെങ്കിലും വീണ്ടും കാണാവുന്ന നിങ്ങളുടെ പ്രിയപ്പെട്ട സിനിമ ഏതാണ്?' },
  { id: 'ice-2', text: 'If you had a free flight tomorrow anywhere in India, where would you go?', malayalam: 'നാളെ ഫ്രീ ആയി ഒരു യാത്ര പോകാൻ അവസരം കിട്ടിയാൽ എവിടെ പോകും?' },
  { id: 'ice-3', text: 'Play 2 Truths and 1 Lie! Tell 3 quick facts and let the other guess the lie.', malayalam: '2 സത്യവും 1 കള്ളവും പറയാം! ഇതിൽ ഏതാണ് കള്ളമെന്ന് കണ്ടുപിടിക്കൂ.' },
  { id: 'ice-4', text: 'Night person or morning person? What keeps you awake past midnight?', malayalam: 'രാത്രി ഉറങ്ങാതിരിക്കാറുണ്ടോ? സാധാരണ രാത്രി എന്താണ് ചെയ്യാറ്?' },
  { id: 'ice-5', text: 'Tea (Chaya) or Filter Coffee? Describe your ideal rainy evening snack.', malayalam: 'ചായയാണോ കാപ്പിയാണോ ഇഷ്ടം? മഴയുള്ള വൈകുന്നേരത്ത് നിങ്ങളുടെ ഇഷ്ട ഭക്ഷണം എന്താണ്?' },
];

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

  await db.withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO calls (
        id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [callId, params.caller.id, params.callee.id, params.callType, params.matchMode, params.language, roomName, initialStatus, now]
    );
    await tx.execute('UPDATE users SET is_busy = 1 WHERE id IN ($1, $2)', [params.caller.id, params.callee.id]);
  });

  const callerMedia = await createMediaSession(roomName, params.caller.id, params.caller.nickname);
  const calleeMedia = await createMediaSession(roomName, params.callee.id, params.callee.nickname);

  return { callId, roomName, callerMedia, calleeMedia };
}

callsRouter.get('/icebreakers', (_req, res) => {
  res.json({ cards: ICEBREAKER_CARDS });
});

// Fallback polling endpoint for incoming/matched calls (ensures delivery even behind strict CDN proxies)
callsRouter.get('/incoming', requireUser, async (req: AuthenticatedRequest, res) => {
  const me = req.user!;
  const call = await db.queryOne<CallRow>(
    `SELECT * FROM calls
     WHERE (callee_id = $1 OR caller_id = $1)
       AND status IN ('RINGING', 'ACTIVE')
     ORDER BY started_at DESC LIMIT 1`,
    [me.id]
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
      isInitiator: call.caller_id === me.id,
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
    if (caller.id === body.targetUserId) {
      res.status(400).json({ error: 'Cannot call yourself' });
      return;
    }

    const blocked = await getBlockedUserIds(caller.id);
    if (blocked.has(body.targetUserId)) {
      res.status(403).json({ error: 'Cannot connect with a blocked user' });
      return;
    }

    const callee = await db.queryOne<UserRow>(
      'SELECT * FROM users WHERE id = $1 AND is_banned = 0 AND deleted_at IS NULL',
      [body.targetUserId]
    );
    if (!callee) {
      res.status(404).json({ error: 'Host not available' });
      return;
    }
    if (callee.is_busy) {
      res.status(409).json({ error: 'Host is currently in another call' });
      return;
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

    matchmakingQueue.leave(match.userId);
    const peerRow = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = $1 AND is_banned = 0 AND deleted_at IS NULL', [
      match.userId,
    ]);
    if (!peerRow) {
      matchmakingQueue.join(seekerEntry);
      res.json({ matched: false, queueSize: matchmakingQueue.size() });
      return;
    }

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
  const caller = await db.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
    call.caller_id,
  ]);
  const effectiveActive = Math.max(0, call.duration_seconds - call.dark_screen_paused_seconds);
  res.json({
    callId: call.id,
    status: call.status,
    durationSeconds: call.duration_seconds,
    inFreeVibeCheck: effectiveActive <= settings.freeVibeCheckSeconds,
    callerCoinBalance: Number(caller?.coin_balance ?? 0),
    hostEarnedPaiseTotal: call.host_earned_paise,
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
    if (call) {
      const tickPayload = {
        callId: call.id,
        durationSeconds: result.durationSeconds,
        inFreeVibeCheck: result.inFreeVibeCheck,
        totalCoinsCharged: result.totalCoinsCharged,
        callerCoinBalance: result.callerCoinBalance,
        hostEarnedPaiseTotal: result.hostEarnedPaiseTotal,
      };
      emitToUser(call.caller_id, 'call:tick', tickPayload);
      emitToUser(call.callee_id, 'call:tick', tickPayload);

      if (result.shouldTerminate) {
        emitToUser(call.caller_id, 'call:force-ended', { callId: call.id, reason: result.terminateReason });
        emitToUser(call.callee_id, 'call:force-ended', { callId: call.id, reason: result.terminateReason });
      }
    }

    res.json(result);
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

// In-Call Chat Messages
callsRouter.post('/:callId/chat', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ content: z.string().min(1).max(400) }).parse(req.body);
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

// Send Virtual Gift in Call
callsRouter.post('/:callId/gift', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        giftName: z.string().min(1).max(40),
        giftCoins: z.number().int().min(1).max(5000),
      })
      .parse(req.body);

    const call = await db.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [String(req.params.callId)]);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }

    const sender = req.user!;
    const receiverId = call.caller_id === sender.id ? call.callee_id : call.caller_id;
    const result = await sendVirtualGift({
      senderId: sender.id,
      receiverId,
      callId: call.id,
      giftName: body.giftName,
      giftCoins: body.giftCoins,
    });

    const msgId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO chat_messages (id, call_id, sender_id, receiver_id, message_type, content, gift_coins, created_at)
       VALUES ($1, $2, $3, $4, 'GIFT', $5, $6, $7)`,
      [msgId, call.id, sender.id, receiverId, body.giftName, body.giftCoins, now]
    );

    emitToUser(receiverId, 'call:gift-received', {
      callId: call.id,
      giftName: body.giftName,
      giftCoins: body.giftCoins,
      senderNickname: sender.nickname,
    });

    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gift failed' });
  }
});

callsRouter.post('/:callId/end', requireUser, async (req: AuthenticatedRequest, res) => {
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

  const now = new Date().toISOString();
  await db.withTransaction(async (tx) => {
    await tx.execute(
      `UPDATE calls SET status = 'ENDED', ended_at = COALESCE(ended_at, $1), end_reason = COALESCE(end_reason, 'USER_ENDED') WHERE id = $2`,
      [now, call.id]
    );
    await tx.execute('UPDATE users SET is_busy = 0 WHERE id IN ($1, $2)', [call.caller_id, call.callee_id]);
  });

  const otherId = call.caller_id === me.id ? call.callee_id : call.caller_id;
  emitToUser(otherId, 'call:ended', { callId: call.id, reason: 'PEER_ENDED' });
  res.json({ ended: true, callId: call.id });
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

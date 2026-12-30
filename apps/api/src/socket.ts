import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config';
import { AppDatabase, db } from './db/adapter';
import { verifyToken } from './middleware/auth';
import { matchmakingQueue } from './services/matchmaking';
import { sendMissedCallPush } from './services/push';
import { processCallHeartbeat } from './services/wallet';
import { toPublicProfile, UserRow } from './types';

let ioInstance: SocketIOServer | null = null;
const userSockets = new Map<string, Set<string>>();
const disconnectGraceTimers = new Map<string, ReturnType<typeof setTimeout>>();

export interface EndCallSettlement {
  status: 'OK' | 'NOT_FOUND' | 'FORBIDDEN';
  durationSeconds: number;
  coinsCharged: number;
  hostEarnedPaiseTotal: number;
  callerCoinBalance?: number;
  hostEarningsPaise?: number;
}

export async function endCallById(
  callId: string,
  actorUserId: string,
  rawReason = 'USER_ENDED',
  database: AppDatabase = db
): Promise<EndCallSettlement> {
  const call = await database.queryOne<{
    id: string;
    caller_id: string;
    callee_id: string;
    call_type: 'AUDIO' | 'VIDEO';
    status: string;
    started_at: string | null;
    duration_seconds: number;
    coins_charged: number;
    host_earned_paise: number;
  }>(
    'SELECT id, caller_id, callee_id, call_type, status, started_at, duration_seconds, coins_charged, host_earned_paise FROM calls WHERE id = $1',
    [callId]
  );
  if (!call) {
    return { status: 'NOT_FOUND', durationSeconds: 0, coinsCharged: 0, hostEarnedPaiseTotal: 0 };
  }
  if (call.caller_id !== actorUserId && call.callee_id !== actorUserId) {
    return { status: 'FORBIDDEN', durationSeconds: 0, coinsCharged: 0, hostEarnedPaiseTotal: 0 };
  }

  if (call.status === 'ENDED' || call.status === 'MISSED' || call.status === 'KILLED') {
    await database
      .execute('UPDATE users SET is_busy = 0 WHERE id IN ($1, $2)', [call.caller_id, call.callee_id])
      .catch(() => undefined);
    const participants = await database.query<{
      id: string;
      gender: string;
      coin_balance: number;
      host_earnings_paise: number;
    }>('SELECT id, gender, coin_balance, host_earnings_paise FROM users WHERE id IN ($1, $2)', [
      call.caller_id,
      call.callee_id,
    ]);
    const payer = participants.find((p) => p.gender === 'MALE');
    const earner = participants.find((p) => p.gender === 'FEMALE');
    return {
      status: 'OK',
      durationSeconds: Number(call.duration_seconds ?? 0),
      coinsCharged: Number(call.coins_charged ?? 0),
      hostEarnedPaiseTotal: Number(call.host_earned_paise ?? 0),
      callerCoinBalance: payer ? Number(payer.coin_balance) : undefined,
      hostEarningsPaise: earner ? Number(earner.host_earnings_paise) : undefined,
    };
  }

  const safeReason = ['USER_ENDED', 'PEER_DISCONNECTED', 'REJECTED'].includes(rawReason)
    ? rawReason
    : 'USER_ENDED';
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const isMissed = call.status === 'RINGING' && safeReason !== 'REJECTED';

  let finalDurationSeconds = Number(call.duration_seconds ?? 0);
  if (call.status === 'RINGING') {
    finalDurationSeconds = 0;
  } else if (call.status === 'ACTIVE' && call.started_at) {
    const startedMs = new Date(call.started_at).getTime();
    if (Number.isFinite(startedMs)) {
      finalDurationSeconds = Math.max(finalDurationSeconds, Math.max(0, Math.floor((nowMs - startedMs) / 1000)));
    }
    // Settle any unbilled seconds since the last 5s heartbeat before closing the call
    let remainingGap = Math.max(0, finalDurationSeconds - Number(call.duration_seconds ?? 0));
    while (remainingGap > 0) {
      const chunk = Math.min(60, remainingGap);
      try {
        const settled = await processCallHeartbeat(
          {
            callId: call.id,
            actorUserId,
            deltaSeconds: chunk,
            isDarkScreenPaused: false,
            nowMs,
          },
          database
        );
        remainingGap -= chunk;
        if (settled.shouldTerminate) break;
      } catch {
        break;
      }
    }
  }

  const nextStatus = isMissed ? 'MISSED' : 'ENDED';
  await database.withTransaction(async (tx) => {
    await tx.execute(
      `UPDATE calls
       SET status = CASE WHEN status = 'KILLED' THEN 'KILLED' ELSE $5 END,
           ended_at = COALESCE(ended_at, $1),
           end_reason = COALESCE(end_reason, $2),
           duration_seconds = GREATEST_PLACEHOLDER
       WHERE id = $3`.replace('GREATEST_PLACEHOLDER', 'CASE WHEN duration_seconds > $4 THEN duration_seconds ELSE $4 END'),
      [now, isMissed ? 'MISSED' : safeReason, call.id, finalDurationSeconds, nextStatus]
    );
    await tx.execute('UPDATE users SET is_busy = 0 WHERE id IN ($1, $2)', [call.caller_id, call.callee_id]);
  });

  const settledCall = await database.queryOne<{
    duration_seconds: number;
    coins_charged: number;
    host_earned_paise: number;
  }>('SELECT duration_seconds, coins_charged, host_earned_paise FROM calls WHERE id = $1', [call.id]);
  const participants = await database.query<{
    id: string;
    gender: string;
    coin_balance: number;
    host_earnings_paise: number;
  }>('SELECT id, gender, coin_balance, host_earnings_paise FROM users WHERE id IN ($1, $2)', [
    call.caller_id,
    call.callee_id,
  ]);
  const payer = participants.find((p) => p.gender === 'MALE');
  const earner = participants.find((p) => p.gender === 'FEMALE');

  finalDurationSeconds = Number(settledCall?.duration_seconds ?? finalDurationSeconds);
  const coinsCharged = Number(settledCall?.coins_charged ?? call.coins_charged ?? 0);
  const hostEarnedPaiseTotal = Number(settledCall?.host_earned_paise ?? call.host_earned_paise ?? 0);
  const callerCoinBalance = payer ? Number(payer.coin_balance) : undefined;
  const hostEarningsPaise = earner ? Number(earner.host_earnings_paise) : undefined;

  if (isMissed) {
    const callerRow = await database.queryOne<{ nickname: string }>('SELECT nickname FROM users WHERE id = $1', [
      call.caller_id,
    ]);
    const callerAlias = callerRow?.nickname || 'Someone';
    const modeLabel = call.call_type === 'VIDEO' ? 'video' : 'voice';
    sendMissedCallPush(call.callee_id, {
      callId: call.id,
      callType: call.call_type,
      callerAlias,
    });
    emitToUser(call.callee_id, 'push:notice', {
      type: 'MISSED_CALL',
      title: 'Missed Call',
      body: `${callerAlias} tried calling you (${modeLabel}). Check Calls tab.`,
      callId: call.id,
      targetTab: 1,
    });
  }

  const otherId = call.caller_id === actorUserId ? call.callee_id : call.caller_id;
  emitToUser(otherId, 'call:ended', {
    callId: call.id,
    reason: isMissed ? 'MISSED' : 'PEER_ENDED',
    durationSeconds: finalDurationSeconds,
    coinsCharged,
    hostEarnedPaiseTotal,
    callerCoinBalance,
    hostEarningsPaise,
  });
  emitToUser(actorUserId, 'call:ended', {
    callId: call.id,
    reason: isMissed ? 'MISSED' : safeReason,
    durationSeconds: finalDurationSeconds,
    coinsCharged,
    hostEarnedPaiseTotal,
    callerCoinBalance,
    hostEarningsPaise,
  });
  broadcastHostsChanged();
  return {
    status: 'OK',
    durationSeconds: finalDurationSeconds,
    coinsCharged,
    hostEarnedPaiseTotal,
    callerCoinBalance,
    hostEarningsPaise,
  };
}

export async function expireStaleRingingCalls(
  maxAgeMs = 55_000,
  database: AppDatabase = db
): Promise<number> {
  const cutoffIso = new Date(Date.now() - maxAgeMs).toISOString();
  const staleRows = await database.query<{ id: string; caller_id: string }>(
    `SELECT id, caller_id FROM calls
     WHERE status = 'RINGING' AND started_at < $1`,
    [cutoffIso]
  );
  for (const row of staleRows) {
    await endCallById(row.id, row.caller_id, 'USER_ENDED', database).catch(() => undefined);
  }
  return staleRows.length;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const socketId of sockets) {
    ioInstance.to(socketId).emit(event, payload);
  }
}

export async function flushHostFreeAlerts(): Promise<void> {
  if (!ioInstance) return;
  try {
    const due = await db.query<UserRow & { watcher_id: string }>(
      `SELECT h.*, a.watcher_id
       FROM host_free_alerts a
       JOIN users h ON h.id = a.host_id
       WHERE h.is_online = 1
         AND h.is_busy = 0
         AND h.is_banned = 0
         AND h.deleted_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks b
           WHERE (b.blocker_id = a.watcher_id AND b.blocked_id = h.id)
              OR (b.blocker_id = h.id AND b.blocked_id = a.watcher_id)
         )`
    );
    if (due.length === 0) return;

    for (const row of due) {
      await db.execute('DELETE FROM host_free_alerts WHERE watcher_id = $1 AND host_id = $2', [
        row.watcher_id,
        row.id,
      ]);
      emitToUser(row.watcher_id, 'host:now-free', { host: toPublicProfile(row) });
    }
  } catch {
    // Non-fatal alert dispatch failure
  }
}

export function broadcastAnnouncement(announcement: { text: string; active: boolean }): void {
  if (!ioInstance) return;
  ioInstance.emit('announcement:updated', announcement);
}

export function broadcastHostsChanged(): void {
  if (!ioInstance) return;
  ioInstance.emit('hosts:changed');
  flushHostFreeAlerts().catch(() => undefined);
}

export function broadcastSparksChanged(): void {
  if (!ioInstance) return;
  ioInstance.emit('sparks:changed');
}

export async function notifyFavoritesUserOnline(userId: string): Promise<void> {
  if (!ioInstance) return;
  const user = await db.queryOne<UserRow>(
    'SELECT * FROM users WHERE id = $1 AND is_banned = 0 AND deleted_at IS NULL',
    [userId]
  );
  if (!user) return;

  const watchers = await db.query<{ user_id: string }>(
    `SELECT f.user_id
     FROM user_favorites f
     WHERE f.favorite_user_id = $1
       AND NOT EXISTS (
         SELECT 1 FROM user_blocks b
         WHERE (b.blocker_id = f.user_id AND b.blocked_id = $1)
            OR (b.blocker_id = $1 AND b.blocked_id = f.user_id)
       )`,
    [userId]
  );
  if (watchers.length === 0) return;

  const payload = { user: toPublicProfile({ ...user, is_online: 1 }) };
  for (const w of watchers) {
    emitToUser(w.user_id, 'favorite:online', payload);
  }
}

export function initSocketServer(httpServer: http.Server): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: config.corsOrigin === '*' ? '*' : config.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = (socket.handshake.auth?.token as string | undefined) || '';
      if (!token) return next(new Error('Missing token'));
      const payload = verifyToken(token);
      if (payload.type !== 'user') return next(new Error('Invalid token type'));
      socket.data.userId = payload.sub;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId as string;
    const pendingTimer = disconnectGraceTimers.get(userId);
    const wasFreshlyOnline = (!userSockets.has(userId) || userSockets.get(userId)!.size === 0) && !pendingTimer;
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      disconnectGraceTimers.delete(userId);
    }
    if (!userSockets.has(userId)) userSockets.set(userId, new Set());
    userSockets.get(userId)!.add(socket.id);

    await db.execute('UPDATE users SET is_online = 1 WHERE id = $1', [userId]).catch(() => undefined);
    broadcastHostsChanged();
    if (wasFreshlyOnline) {
      notifyFavoritesUserOnline(userId).catch(() => undefined);
    }

    // WebRTC Signaling Relay for local browser Web MVP testing (LiveKit handles production SFU)
    socket.on('webrtc:ready', (data: { toUserId: string; callId: string }) => {
      emitToUser(data.toUserId, 'webrtc:ready', {
        fromUserId: userId,
        callId: data.callId,
      });
    });

    socket.on('webrtc:signal', (data: { toUserId: string; callId: string; signal: unknown }) => {
      emitToUser(data.toUserId, 'webrtc:signal', {
        fromUserId: userId,
        callId: data.callId,
        signal: data.signal,
      });
    });

    socket.on('call:accept', async (data: { callId: string; callerId: string }) => {
      const now = new Date().toISOString();
      await db
        .execute(
          "UPDATE calls SET status = 'ACTIVE', started_at = $1, duration_seconds = 0 WHERE id = $2 AND status = 'RINGING'",
          [now, data.callId]
        )
        .catch(() => undefined);
      emitToUser(data.callerId, 'call:accepted', { callId: data.callId, calleeId: userId, startedAt: now });
      emitToUser(userId, 'call:accepted', { callId: data.callId, calleeId: userId, startedAt: now });
    });

    socket.on('call:reject', async (data: { callId: string; callerId: string }) => {
      await db
        .execute("UPDATE calls SET status = 'ENDED', ended_at = $1, end_reason = 'REJECTED' WHERE id = $2", [
          new Date().toISOString(),
          data.callId,
        ])
        .catch(() => undefined);
      await db.execute('UPDATE users SET is_busy = 0 WHERE id IN ($1, $2)', [userId, data.callerId]).catch(() => undefined);
      emitToUser(data.callerId, 'call:rejected', { callId: data.callId });
      broadcastHostsChanged();
    });

    socket.on('call:icebreaker', (data: { toUserId: string; callId: string; card: unknown }) => {
      emitToUser(data.toUserId, 'call:icebreaker', { callId: data.callId, card: data.card });
    });

    socket.on('call:twotake', (data: { toUserId: string; callId: string; topicIndex: number; choiceIndex: number }) => {
      emitToUser(data.toUserId, 'call:twotake', {
        callId: data.callId,
        fromUserId: userId,
        topicIndex: data.topicIndex,
        choiceIndex: data.choiceIndex,
      });
    });

    socket.on('call:gift-reaction', (data: { toUserId: string; callId: string; giftName: string; reaction: string }) => {
      if (!data?.toUserId || !data?.callId || !data?.reaction) return;
      emitToUser(data.toUserId, 'call:gift-reaction', {
        callId: data.callId,
        fromUserId: userId,
        giftName: data.giftName,
        reaction: data.reaction.slice(0, 40),
      });
    });

    socket.on('call:end', async (data: { callId: string }) => {
      if (data?.callId) {
        await endCallById(data.callId, userId, 'USER_ENDED').catch(() => undefined);
      }
    });

    socket.on('disconnect', async () => {
      const set = userSockets.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          userSockets.delete(userId);
          matchmakingQueue.leave(userId);
          await db.execute('UPDATE users SET is_online = 0 WHERE id = $1', [userId]).catch(() => undefined);
          broadcastHostsChanged();

          // Grace period: if user closed tab or dropped offline for >30s, end lingering active/ringing calls
          const timer = setTimeout(async () => {
            disconnectGraceTimers.delete(userId);
            if (userSockets.has(userId)) return;
            try {
              const lingering = await db.query<{ id: string }>(
                `SELECT id FROM calls
                 WHERE (caller_id = $1 OR callee_id = $1) AND status IN ('RINGING', 'ACTIVE')`,
                [userId]
              );
              for (const row of lingering) {
                await endCallById(row.id, userId, 'PEER_DISCONNECTED');
              }
            } catch {
              // Ignore cleanup error
            }
          }, 30000);
          disconnectGraceTimers.set(userId, timer);
        }
      }
    });
  });

  ioInstance = io;
  return io;
}

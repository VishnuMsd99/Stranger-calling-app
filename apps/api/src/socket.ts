import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config';
import { db } from './db/adapter';
import { verifyToken } from './middleware/auth';
import { matchmakingQueue } from './services/matchmaking';

let ioInstance: SocketIOServer | null = null;
const userSockets = new Map<string, Set<string>>();
const disconnectGraceTimers = new Map<string, ReturnType<typeof setTimeout>>();

export async function endCallById(
  callId: string,
  actorUserId: string,
  rawReason = 'USER_ENDED'
): Promise<'OK' | 'NOT_FOUND' | 'FORBIDDEN'> {
  const call = await db.queryOne<{ id: string; caller_id: string; callee_id: string }>(
    'SELECT id, caller_id, callee_id FROM calls WHERE id = $1',
    [callId]
  );
  if (!call) return 'NOT_FOUND';
  if (call.caller_id !== actorUserId && call.callee_id !== actorUserId) return 'FORBIDDEN';

  const safeReason = ['USER_ENDED', 'PEER_DISCONNECTED', 'REJECTED'].includes(rawReason)
    ? rawReason
    : 'USER_ENDED';
  const now = new Date().toISOString();

  await db.withTransaction(async (tx) => {
    await tx.execute(
      `UPDATE calls
       SET status = CASE WHEN status = 'KILLED' THEN 'KILLED' ELSE 'ENDED' END,
           ended_at = COALESCE(ended_at, $1),
           end_reason = COALESCE(end_reason, $2)
       WHERE id = $3`,
      [now, safeReason, call.id]
    );
    await tx.execute('UPDATE users SET is_busy = 0 WHERE id IN ($1, $2)', [call.caller_id, call.callee_id]);
  });

  const otherId = call.caller_id === actorUserId ? call.callee_id : call.caller_id;
  emitToUser(otherId, 'call:ended', { callId: call.id, reason: 'PEER_ENDED' });
  emitToUser(actorUserId, 'call:ended', { callId: call.id, reason: safeReason });
  broadcastHostsChanged();
  return 'OK';
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const socketId of sockets) {
    ioInstance.to(socketId).emit(event, payload);
  }
}

export function broadcastHostsChanged(): void {
  if (!ioInstance) return;
  ioInstance.emit('hosts:changed');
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
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      disconnectGraceTimers.delete(userId);
    }
    if (!userSockets.has(userId)) userSockets.set(userId, new Set());
    userSockets.get(userId)!.add(socket.id);

    await db.execute('UPDATE users SET is_online = 1 WHERE id = $1', [userId]).catch(() => undefined);
    broadcastHostsChanged();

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

          // Grace period: if user closed tab or dropped offline for >10s, end lingering active/ringing calls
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
          }, 10000);
          disconnectGraceTimers.set(userId, timer);
        }
      }
    });
  });

  ioInstance = io;
  return io;
}

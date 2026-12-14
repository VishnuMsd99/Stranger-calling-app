import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config';
import { db } from './db/adapter';
import { verifyToken } from './middleware/auth';
import { matchmakingQueue } from './services/matchmaking';

let ioInstance: SocketIOServer | null = null;
const userSockets = new Map<string, Set<string>>();

export function emitToUser(userId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const socketId of sockets) {
    ioInstance.to(socketId).emit(event, payload);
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
    if (!userSockets.has(userId)) userSockets.set(userId, new Set());
    userSockets.get(userId)!.add(socket.id);

    await db.execute('UPDATE users SET is_online = 1 WHERE id = $1', [userId]).catch(() => undefined);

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
    });

    socket.on('call:icebreaker', (data: { toUserId: string; callId: string; card: unknown }) => {
      emitToUser(data.toUserId, 'call:icebreaker', { callId: data.callId, card: data.card });
    });

    socket.on('disconnect', async () => {
      const set = userSockets.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          userSockets.delete(userId);
          matchmakingQueue.leave(userId);
          await db.execute('UPDATE users SET is_online = 0 WHERE id = $1', [userId]).catch(() => undefined);
        }
      }
    });
  });

  ioInstance = io;
  return io;
}

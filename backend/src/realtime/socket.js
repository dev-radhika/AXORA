import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { AppError } from '../lib/errors.js';
import { authenticateAccessToken } from '../middleware/auth.js';
import { buildAllowedOrigins } from '../middleware/security.js';
import { Session } from '../modules/auth/session.model.js';
import { sendMessageSchema } from '../modules/chat/chat.schema.js';
import { sendProjectMessage } from '../modules/chat/chat.service.js';
import { ChatCounter } from '../modules/chat/chatCounter.model.js';
import { ProjectMember } from '../modules/team/projectMember.model.js';
import { User } from '../modules/users/user.model.js';

const OBJECT_ID_RE = /^[a-fA-F0-9]{24}$/;
const CHAT_RATE_WINDOW_MS = 10 * 1000;
const CHAT_RATE_MAX = 20;

/**
 * Immediately removes all sockets belonging to userId from project:${projectId}
 * and notifies them with membership:revoked (architecture.md §7, AC-TEAM-4.1, AC-CHT-2.4).
 */
export async function evictUserFromProjectRoom(io, userId, projectId) {
  if (!io || !userId || !projectId) return;
  const projectRoom = `project:${String(projectId)}`;
  const userRoom = `user:${String(userId)}`;
  try {
    const sockets = await io.in(userRoom).fetchSockets();
    for (const sock of sockets) {
      sock.leave(projectRoom);
      sock.emit('membership:revoked', { projectId: String(projectId) });
    }
  } catch {
    // Best-effort live eviction
  }
}

/**
 * Immediately disconnects all live sockets belonging to userId (used on suspend/delete/logout-all).
 */
export async function disconnectUserSockets(io, userId) {
  if (!io || !userId) return;
  const userRoom = `user:${String(userId)}`;
  try {
    const sockets = await io.in(userRoom).fetchSockets();
    for (const sock of sockets) {
      sock.disconnect(true);
    }
  } catch {
    // Best-effort disconnect
  }
}

function createSocketRateChecker({ windowMs = CHAT_RATE_WINDOW_MS, max = CHAT_RATE_MAX } = {}) {
  const buckets = new Map();
  return function checkLimit(userId) {
    const now = Date.now();
    const cutoff = now - windowMs;
    const prev = buckets.get(userId) || [];
    const recent = prev.filter((ts) => ts > cutoff);
    if (recent.length >= max) {
      buckets.set(userId, recent);
      return false;
    }
    recent.push(now);
    buckets.set(userId, recent);
    return true;
  };
}

async function verifyLiveSocketSession(socketUser) {
  if (!socketUser?.id || !OBJECT_ID_RE.test(socketUser.id)) {
    return false;
  }
  const user = await User.findById(socketUser.id)
    .select('_id accountStatus emailVerifiedAt')
    .lean();
  if (!user || user.accountStatus !== 'active') {
    return false;
  }
  if (socketUser.sid) {
    const activeSession = await Session.exists({
      userId: user._id,
      familyId: socketUser.sid,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!activeSession) {
      return false;
    }
  }
  return true;
}

/**
 * Creates the Socket.IO server attached to the Express HTTP server.
 * Handshake enforces origin allow-list and validates live JWT + non-revoked session + active user.
 */
export function createSocketServer(httpServer, { config, logger, verifyToken } = {}) {
  const allowedOrigins = buildAllowedOrigins(config);
  const checkChatRate = createSocketRateChecker();
  const isCustomVerifier = typeof verifyToken === 'function';

  const tokenVerifier = isCustomVerifier
    ? verifyToken
    : async (token) => {
        const { user, sid } = await authenticateAccessToken(token, config);
        return {
          id: String(user._id),
          name: user.name,
          role: user.role,
          emailVerified: Boolean(user.emailVerifiedAt),
          sid,
        };
      };

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error('FORBIDDEN_ORIGIN'));
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('UNAUTHENTICATED'));
    }
    try {
      const user = await tokenVerifier(token);
      if (!user || !user.id) {
        return next(new Error('UNAUTHENTICATED'));
      }
      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('UNAUTHENTICATED'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.user?.id;
    if (userId) {
      socket.join(`user:${userId}`);
    }
    logger?.info({ userId, socketId: socket.id }, 'Socket connected');

    socket.on('chat:join', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const projectId = payload?.projectId;
      if (!projectId || typeof projectId !== 'string' || !OBJECT_ID_RE.test(projectId)) {
        return reply({ ok: false, error: 'VALIDATION_ERROR' });
      }
      try {
        if (!isCustomVerifier) {
          const alive = await verifyLiveSocketSession(socket.data.user);
          if (!alive) {
            socket.disconnect(true);
            return reply({ ok: false, error: 'UNAUTHENTICATED' });
          }
        }
        const isMember = await ProjectMember.exists({
          projectId: new mongoose.Types.ObjectId(projectId),
          userId: new mongoose.Types.ObjectId(userId),
          joinStatus: 'active',
        });
        if (!isMember) {
          return reply({ ok: false, error: 'FORBIDDEN' });
        }
        await socket.join(`project:${projectId}`);
        const counter = await ChatCounter.findById(projectId).lean();
        return reply({ ok: true, lastSeq: counter?.lastSeq || 0 });
      } catch {
        return reply({ ok: false, error: 'INTERNAL_ERROR' });
      }
    });

    socket.on('chat:send', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const projectId = payload?.projectId;
      if (!projectId || typeof projectId !== 'string' || !OBJECT_ID_RE.test(projectId)) {
        return reply({ ok: false, error: 'VALIDATION_ERROR', message: 'Invalid projectId.' });
      }

      const parsed = sendMessageSchema.safeParse({
        text: payload?.text,
        clientMessageId: payload?.clientMessageId,
      });
      if (!parsed.success) {
        return reply({
          ok: false,
          error: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid message payload.',
        });
      }

      if (!checkChatRate(userId)) {
        return reply({
          ok: false,
          error: 'RATE_LIMITED',
          message: 'You are sending messages too quickly. Wait a few seconds.',
        });
      }

      try {
        if (!isCustomVerifier) {
          const alive = await verifyLiveSocketSession(socket.data.user);
          if (!alive) {
            socket.disconnect(true);
            return reply({ ok: false, error: 'UNAUTHENTICATED', message: 'Session is no longer active.' });
          }
        }

        const { message } = await sendProjectMessage({
          projectId,
          userId,
          text: parsed.data.text,
          clientMessageId: parsed.data.clientMessageId,
          io,
        });

        return reply({ ok: true, message });
      } catch (err) {
        if (err instanceof AppError) {
          return reply({ ok: false, error: err.code, message: err.message });
        }
        return reply({ ok: false, error: 'INTERNAL_ERROR', message: 'Failed to send message.' });
      }
    });

    socket.on('chat:leave', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const projectId = payload?.projectId;
      if (projectId && typeof projectId === 'string') {
        await socket.leave(`project:${projectId}`);
      }
      return reply({ ok: true });
    });

    socket.on('disconnect', () => {
      logger?.info({ userId, socketId: socket.id }, 'Socket disconnected');
    });
  });

  return io;
}

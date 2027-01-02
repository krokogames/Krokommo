import { gameEvents } from '@krokommo/shared';
import type { Server } from 'socket.io';
import type { GameService } from '../game/service.js';
import { verifyToken } from '../security.js';
import { createRateLimiter, webSocketRateLimit } from './rateLimit.js';

export function setupWebsocket(io: Server, service: GameService, jwtSecret: string): void {
  service.events.on('battle', ({ userId, battle }) => {
    io.to(`user:${userId}`).emit(gameEvents.battle, { battle });
  });
  service.events.on('guildBoss', ({ guildId, battle }) => {
    io.to(`guild:${guildId}`).emit(gameEvents.battle, { battle });
  });
  service.events.on('worldEvent', ({ eventId }) => {
    io.emit(gameEvents.worldEvent, { eventId });
  });
  service.events.on('story', ({ userId, chapterIndex }) => {
    io.to(`user:${userId}`).emit(gameEvents.story, { chapterIndex });
  });
  service.events.on('market', () => {
    io.emit(gameEvents.market, {});
  });
  service.events.on('guildChat', ({ message }) => {
    io.to(`guild:${message.guildId}`).emit(gameEvents.guildChat, { message });
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth.token as string;
      const payload = verifyToken(token, jwtSecret);
      socket.data.userId = payload.userId;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const isRequestAllowed = createRateLimiter(webSocketRateLimit);
    socket.use((_event, next) => {
      if (!isRequestAllowed(socket.id)) {
        socket.emit('action:error', { error: 'rateLimitExceeded' });
        return;
      }
      next();
    });

    const userId = socket.data.userId as string;
    void socket.join(`user:${userId}`);
    void service.getState(userId).then((state) => {
      if (state.player.guildId) {
        void socket.join(`guild:${state.player.guildId}`);
      }
      socket.emit(gameEvents.state, { state });
    }).catch(() => {
      socket.disconnect();
    });

    socket.on('chat:send', (input: { text?: string }) => {
      void service.addChatMessage(userId, input?.text ?? '').then((message) => {
        io.emit(gameEvents.chat, { message });
      }).catch(() => {
        socket.emit('action:error', { error: 'invalidInput' });
      });
    });

    socket.on('guildChat:join', () => {
      void service.getState(userId).then((state) => {
        if (state.player.guildId) {
          void socket.join(`guild:${state.player.guildId}`);
        }
      }).catch(() => undefined);
    });

    socket.on('guildChat:send', (input: { text?: string }) => {
      void service.addGuildChatMessage(userId, input?.text ?? '').catch(() => {
        socket.emit('action:error', { error: 'invalidInput' });
      });
    });
  });
}

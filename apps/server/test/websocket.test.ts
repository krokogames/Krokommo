import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { Server, Socket } from 'socket.io';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import { setupWebsocket } from '../src/http/websocket.js';

const testJwtSecret = randomUUID();
const testPassword = randomUUID();

type Middleware = (event: unknown, next: (error?: Error) => void) => void;

async function setup() {
  const service = new GameService(new InMemoryRepository(), testJwtSecret);
  const registered = await service.register({
    username: 'socket-user',
    password: testPassword,
    locale: 'en'
  });
  return { service, registered };
}

function createFakeSocket(userId: string) {
  const middleware: Middleware[] = [];
  const join = vi.fn(async (_room: string) => undefined);
  const leave = vi.fn(async (_room: string) => undefined);
  const emit = vi.fn();
  const socket = {
    id: 'socket-1',
    data: { userId },
    use: vi.fn((handler: Middleware) => {
      middleware.push(handler);
    }),
    on: vi.fn(),
    join,
    leave,
    emit,
    disconnect: vi.fn()
  } as unknown as Socket;
  return { socket, middleware, join, leave, emit };
}

function createFakeIo() {
  let connection: ((socket: Socket) => void) | undefined;
  const io = {
    use: vi.fn(),
    on: vi.fn((event: string, handler: (socket: Socket) => void) => {
      if (event === 'connection') {
        connection = handler;
      }
    }),
    to: vi.fn(() => ({ emit: vi.fn() })),
    emit: vi.fn()
  } as unknown as Server;
  return {
    io,
    connect: (socket: Socket) => connection?.(socket)
  };
}

describe('websocket security', () => {
  it('rate limits incoming events per socket', async () => {
    const { service, registered } = await setup();
    const { io, connect } = createFakeIo();
    setupWebsocket(io, service, testJwtSecret);
    const { socket, middleware, emit } = createFakeSocket(registered.user.id);
    connect(socket);

    const handler = middleware[0];
    expect(handler).toBeDefined();
    const next = vi.fn();
    for (let index = 0; index < 30; index += 1) {
      handler(['chat:send', { text: 'hello' }], next);
    }
    expect(next).toHaveBeenCalledTimes(30);

    handler(['chat:send', { text: 'hello' }], next);
    expect(next).toHaveBeenCalledTimes(30);
    expect(emit).toHaveBeenCalledWith('action:error', { error: 'rateLimitExceeded' });
  });
});

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import type { User } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import { createApp } from '../src/http/app.js';

class AdminRepository extends InMemoryRepository {
  async findUserById(id: string): Promise<User | null> {
    const user = await super.findUserById(id);
    return user ? { ...user, isAdmin: true } : null;
  }
}

const config = {
  nodeEnv: 'test',
  port: 0,
  clientUrl: 'http://localhost',
  jwtSecret: 'test-secret'
};

async function withServer(service: GameService, run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server = createServer(createApp(service, config));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

describe('admin authorization', () => {
  it('returns 401 without a token', async () => {
    const service = new GameService(new InMemoryRepository(), 'test-secret');
    await withServer(service, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/config`);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: 'invalidCredentials' });
    });
  });

  it('returns 403 for a non-admin user', async () => {
    const service = new GameService(new InMemoryRepository(), 'test-secret');
    const { token } = await service.register({ username: 'player', password: 'password123', locale: 'en' });
    await withServer(service, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/config`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'notAdmin' });
    });
  });

  it('returns 200 for an admin user', async () => {
    const service = new GameService(new AdminRepository(), 'test-secret');
    const { token } = await service.register({ username: 'admin', password: 'password123', locale: 'en' });
    await withServer(service, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/config`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      expect(response.status).toBe(200);
      const body = await response.json() as { items: unknown[] };
      expect(body.items.length).toBeGreaterThan(0);
    });
  });
});

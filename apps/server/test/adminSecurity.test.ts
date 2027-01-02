import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import type { AdminSecurityOverview, User } from '@krokommo/shared';
import { ApiKeyService } from '../src/apiKeys.js';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import { createApp } from '../src/http/app.js';

class AdminRepository extends InMemoryRepository {
  async findUserById(id: string): Promise<User | null> {
    const user = await super.findUserById(id);
    return user ? { ...user, isAdmin: true } : null;
  }
}

const testJwtSecret = randomUUID();
const testPassword = randomUUID();

const config = {
  nodeEnv: 'test',
  port: 0,
  clientUrl: 'http://localhost',
  jwtSecret: testJwtSecret
};

async function withServer(
  service: GameService,
  apiKeys: ApiKeyService,
  run: (baseUrl: string) => Promise<void>
): Promise<void> {
  const server = createServer(createApp(service, config, undefined, undefined, apiKeys));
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

async function setup(admin: boolean) {
  const repository = admin ? new AdminRepository() : new InMemoryRepository();
  const service = new GameService(repository, testJwtSecret);
  const registered = await service.register({
    username: admin ? 'security-admin' : 'security-player',
    password: testPassword,
    locale: 'en'
  });
  const apiKeys = new ApiKeyService(repository);
  return { service, apiKeys, registered };
}

describe('admin security overview', () => {
  it('requires an admin JWT and rejects API keys', async () => {
    const { service, apiKeys, registered } = await setup(false);
    const key = await apiKeys.create(registered.user.id, { name: 'Test key', scopes: ['game:read'] });
    await withServer(service, apiKeys, async (baseUrl) => {
      const anonymous = await fetch(`${baseUrl}/api/admin/security`);
      expect(anonymous.status).toBe(401);
      expect(await anonymous.json()).toEqual({ error: 'invalidCredentials' });

      const player = await fetch(`${baseUrl}/api/admin/security`, {
        headers: { Authorization: `Bearer ${registered.token}` }
      });
      expect(player.status).toBe(403);
      expect(await player.json()).toEqual({ error: 'notAdmin' });

      const apiKey = await fetch(`${baseUrl}/api/admin/security`, {
        headers: { 'X-API-Key': key.secret }
      });
      expect(apiKey.status).toBe(401);
      expect(await apiKey.json()).toEqual({ error: 'invalidCredentials' });
    });
  });

  it('returns only safe read-only security status to an admin', async () => {
    const { service, apiKeys, registered } = await setup(true);
    const key = await apiKeys.create(registered.user.id, { name: 'Admin test key', scopes: ['game:read'] });
    await withServer(service, apiKeys, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/security`, {
        headers: { Authorization: `Bearer ${registered.token}` }
      });
      expect(response.status).toBe(200);
      const body = await response.json() as AdminSecurityOverview;
      expect(body).toEqual({
        jwtAlgorithm: 'HS256',
        passwordHashAlgorithm: 'scrypt',
        adminAuthorization: 'database',
        webSocketAuthentication: 'jwt',
        apiKeys: {
          enabled: true,
          hashAlgorithm: 'sha256',
          scopes: ['game:read', 'game:write']
        },
        rateLimits: {
          windowSeconds: 60,
          general: 240,
          auth: 30,
          apiKey: 60,
          webSocket: 30,
          storage: 'memory'
        },
        securityHeaders: [
          'X-Content-Type-Options: nosniff',
          'X-Frame-Options: DENY',
          'Referrer-Policy: no-referrer',
          'Permissions-Policy: camera=(), microphone=(), geolocation=()'
        ],
        paymentWebhooks: { paypal: false, gopay: false }
      });
      const serialized = JSON.stringify(body);
      expect(serialized).not.toContain(key.secret);
      expect(serialized).not.toContain(testJwtSecret);
      expect(serialized).not.toContain(testPassword);
      expect(serialized).not.toContain('keyHash');
      expect(serialized).not.toContain('clientSecret');
      expect(serialized).not.toContain('webhookId');
    });
  });
});

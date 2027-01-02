import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import type { CreatedApiKey } from '@krokommo/shared';
import { ApiKeyService } from '../src/apiKeys.js';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import { createApp } from '../src/http/app.js';

const config = {
  nodeEnv: 'test',
  port: 0,
  clientUrl: 'http://localhost',
  jwtSecret: 'test-secret'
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

async function setup() {
  const repository = new InMemoryRepository();
  const service = new GameService(repository, 'test-secret');
  const registered = await service.register({ username: 'api-user', password: 'password123', locale: 'en' });
  const apiKeys = new ApiKeyService(repository);
  return { service, apiKeys, registered };
}

describe('API key HTTP authentication', () => {
  it('enforces scopes and keeps payments and key management JWT-only', async () => {
    const { service, apiKeys, registered } = await setup();
    await withServer(service, apiKeys, async (baseUrl) => {
      const createdResponse = await fetch(`${baseUrl}/api/security/api-keys`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${registered.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Read bot', scopes: ['game:read'] })
      });
      expect(createdResponse.status).toBe(201);
      const created = await createdResponse.json() as CreatedApiKey;
      const readHeaders = { 'X-API-Key': created.secret };
      const stateResponse = await fetch(`${baseUrl}/api/game/state`, { headers: readHeaders });
      expect(stateResponse.status).toBe(200);
      expect(stateResponse.headers.get('x-content-type-options')).toBe('nosniff');
      const forbidden = await fetch(`${baseUrl}/api/game/training/start`, { method: 'POST', headers: readHeaders });
      expect(forbidden.status).toBe(403);
      expect(await forbidden.json()).toEqual({ error: 'insufficientScope' });
      const writeKey = await apiKeys.create(registered.user.id, { name: 'Write bot', scopes: ['game:write'] });
      const started = await fetch(`${baseUrl}/api/game/training/start`, {
        method: 'POST',
        headers: { 'X-API-Key': writeKey.secret }
      });
      expect(started.status).toBe(200);
      const payment = await fetch(`${baseUrl}/api/payments/options`, {
        headers: { 'X-API-Key': writeKey.secret }
      });
      expect(payment.status).toBe(401);
      const management = await fetch(`${baseUrl}/api/security/api-keys`, {
        headers: { 'X-API-Key': writeKey.secret }
      });
      expect(management.status).toBe(401);
      const invalid = await fetch(`${baseUrl}/api/game/state`, { headers: { 'X-API-Key': 'kko_invalid' } });
      expect(invalid.status).toBe(401);
    });
  });

  it('rate limits each API key independently', async () => {
    const { service, apiKeys, registered } = await setup();
    const key = await apiKeys.create(registered.user.id, { name: 'Limited bot', scopes: ['game:read'] });
    await withServer(service, apiKeys, async (baseUrl) => {
      let rateLimited = false;
      for (let index = 0; index < 61; index += 1) {
        const response = await fetch(`${baseUrl}/api/game/state`, { headers: { 'X-API-Key': key.secret } });
        if (response.status === 429) {
          rateLimited = true;
          expect(await response.json()).toEqual({ error: 'rateLimitExceeded' });
          break;
        }
      }
      expect(rateLimited).toBe(true);
    });
  }, 15000);
});

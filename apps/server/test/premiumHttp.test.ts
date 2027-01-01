import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { shopItems } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import { createApp } from '../src/http/app.js';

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

describe('premium HTTP routes', () => {
  it('skips training and buys an item with rubies', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    const { token, user } = await service.register({ username: 'http-premium', password: 'password123', locale: 'en' });
    const player = await repository.getPlayerByUserId(user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...player,
      rubies: 50,
      shopRotation: {
        startedAt: new Date().toISOString(),
        finishesAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        itemIds: shopItems.map((item) => item.id)
      }
    }]);
    await withServer(service, async (baseUrl) => {
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
      const started = await fetch(`${baseUrl}/api/game/training/start`, { method: 'POST', headers });
      expect(started.status).toBe(200);
      const skipped = await fetch(`${baseUrl}/api/game/training/skip`, { method: 'POST', headers });
      expect(skipped.status).toBe(200);
      const skippedBody = await skipped.json() as { state: { player: { rubies: number } } };
      expect(skippedBody.state.player.rubies).toBe(45);
      const purchased = await fetch(`${baseUrl}/api/game/shop/buy`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ itemId: 'rusty-sword', currency: 'rubies' })
      });
      expect(purchased.status).toBe(200);
      const purchasedBody = await purchased.json() as { state: { inventory: Array<{ itemId: string }> } };
      expect(purchasedBody.state.inventory.some((item) => item.itemId === 'rusty-sword')).toBe(true);
    });
  });
});

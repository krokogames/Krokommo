import { describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('shop rotation', () => {
  it('generates a new shop rotation every five hours', async () => {
    const repository = new InMemoryRepository();
    let now = new Date('2026-01-01T00:00:00.000Z');
    const service = new GameService(repository, 'test-secret', () => now, () => 0.1);
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'en'
    });
    const state = await service.getState(registered.user.id);
    const rotation = state.player.shopRotation;
    if (!rotation) {
      throw new Error('Rotation missing.');
    }
    expect(rotation.itemIds).toHaveLength(8);
    expect(new Set(rotation.itemIds).size).toBe(8);
    expect(new Date(rotation.finishesAt).getTime() - new Date(rotation.startedAt).getTime()).toBe(5 * 60 * 60 * 1000);
    now = new Date(now.getTime() + 5 * 60 * 60 * 1000);
    const rotated = await service.getState(registered.user.id);
    expect(rotated.player.shopRotation?.startedAt).toBe(now.toISOString());
  });

  it('rejects purchases outside the current rotation', async () => {
    const repository = new InMemoryRepository();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const service = new GameService(repository, 'test-secret', () => now, () => 0.1);
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'en'
    });
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...player,
      shopRotation: {
        startedAt: now.toISOString(),
        finishesAt: new Date(now.getTime() + 5 * 60 * 60 * 1000).toISOString(),
        itemIds: ['rusty-sword']
      }
    }]);
    await expect(service.buyItem(registered.user.id, 'iron-sword')).rejects.toMatchObject({
      code: 'itemNotInShop'
    });
  });
});

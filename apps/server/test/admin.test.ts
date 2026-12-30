import { describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('admin configuration', () => {
  it('loads, updates and persists shop configuration', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    await service.initialize();
    const config = await service.getAdminConfig();
    expect(config.items.length).toBeGreaterThan(0);
    const updated = { ...config, rotationHours: 10 };
    await service.saveAdminConfig(updated);
    expect((await service.getAdminConfig()).rotationHours).toBe(10);
    expect((await repository.getShopConfig())?.rotationHours).toBe(10);
  });

  it('rejects invalid rotation settings', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    const config = await service.getAdminConfig();
    await expect(service.saveAdminConfig({ ...config, rotationHours: 0 })).rejects.toMatchObject({
      code: 'invalidInput'
    });
  });
});

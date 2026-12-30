import { describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('admin settings', () => {
  it('applies training duration and reward settings', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    const registered = await service.register({ username: 'hero', password: 'password123', locale: 'en' });
    const config = await service.getAdminConfig();
    await service.saveAdminConfig({
      ...config,
      trainingDurationMinutes: 30,
      trainingRewardXp: 123,
      trainingRewardGold: 45
    });
    const started = await service.startTraining(registered.user.id);
    const training = started.state.player.training;
    if (!training) {
      throw new Error('Training missing.');
    }
    expect(new Date(training.finishesAt).getTime() - new Date(training.startedAt).getTime()).toBe(30 * 60 * 1000);
    expect(training.rewardXp).toBe(123);
    expect(training.rewardGold).toBe(45);
  });

  it('blocks registration, arena and tavern when disabled', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    const registered = await service.register({ username: 'hero', password: 'password123', locale: 'en' });
    const quest = registered.state.player.tavernQuests[0];
    if (!quest) {
      throw new Error('Quest missing.');
    }
    const config = await service.getAdminConfig();
    await service.saveAdminConfig({ ...config, registrationEnabled: false, arenaEnabled: false, tavernEnabled: false });
    await expect(service.register({ username: 'other', password: 'password123', locale: 'en' })).rejects.toMatchObject({
      code: 'registrationDisabled'
    });
    await expect(service.fight(registered.user.id, {})).rejects.toMatchObject({
      code: 'arenaDisabled'
    });
    await expect(service.startTavernQuest(registered.user.id, quest.id)).rejects.toMatchObject({
      code: 'tavernDisabled'
    });
  });
});

import { describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('training and tavern', () => {
  it('starts a one-hour training and claims rewards after completion', async () => {
    const repository = new InMemoryRepository();
    let now = new Date('2026-01-01T00:00:00.000Z');
    const service = new GameService(repository, 'test-secret', () => now);
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'en'
    });
    const started = await service.startTraining(registered.user.id);
    const training = started.state.player.training;
    if (!training) {
      throw new Error('Training missing.');
    }
    expect(new Date(training.finishesAt).getTime() - new Date(training.startedAt).getTime()).toBe(60 * 60 * 1000);
    await expect(service.claimTraining(registered.user.id)).rejects.toMatchObject({
      code: 'trainingNotFinished'
    });
    now = new Date(now.getTime() + 60 * 60 * 1000);
    const claimed = await service.claimTraining(registered.user.id);
    expect(claimed.rewardXp).toBeGreaterThan(0);
    expect(claimed.rewardGold).toBeGreaterThan(0);
    expect(claimed.state.player.training).toBeNull();
  });

  it('generates tavern quests and grants random rewards', async () => {
    const repository = new InMemoryRepository();
    let now = new Date('2026-01-01T00:00:00.000Z');
    const service = new GameService(repository, 'test-secret', () => now, () => 0.1);
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'en'
    });
    const state = await service.getState(registered.user.id);
    expect(state.player.tavernQuests).toHaveLength(3);
    const quest = state.player.tavernQuests[0];
    if (!quest) {
      throw new Error('Quest missing.');
    }
    await expect(service.completeTavernQuest(registered.user.id, quest.id)).rejects.toMatchObject({
      code: 'questNotStarted'
    });
    await service.startTavernQuest(registered.user.id, quest.id);
    now = new Date(now.getTime() + quest.durationMinutes * 60 * 1000);
    const completed = await service.completeTavernQuest(registered.user.id, quest.id);
    expect(completed.state.player.gold).toBe(state.player.gold + quest.rewardGold);
    expect(completed.state.player.tavernQuests).toHaveLength(3);
    expect(completed.state.inventory).toHaveLength(1);
    expect(completed.state.inventory[0]?.itemId).toBe(quest.itemRewardId);
  });

  it('blocks arena and tavern actions while training', async () => {
    const repository = new InMemoryRepository();
    let now = new Date('2026-01-01T00:00:00.000Z');
    const service = new GameService(repository, 'test-secret', () => now, () => 0.1);
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'en'
    });
    const state = await service.getState(registered.user.id);
    const quest = state.player.tavernQuests[0];
    const otherQuest = state.player.tavernQuests[1];
    if (!quest || !otherQuest) {
      throw new Error('Quests missing.');
    }
    await service.startTavernQuest(registered.user.id, quest.id);
    await service.startTraining(registered.user.id);
    await expect(service.fight(registered.user.id, {})).rejects.toMatchObject({
      code: 'trainingBlocksActions'
    });
    await expect(service.startTavernQuest(registered.user.id, otherQuest.id)).rejects.toMatchObject({
      code: 'trainingBlocksActions'
    });
    now = new Date(now.getTime() + quest.durationMinutes * 60 * 1000);
    await expect(service.completeTavernQuest(registered.user.id, quest.id)).rejects.toMatchObject({
      code: 'trainingBlocksActions'
    });
  });
});

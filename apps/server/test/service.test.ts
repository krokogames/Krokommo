import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('game service', () => {
  let repository: InMemoryRepository;
  let service: GameService;

  beforeEach(() => {
    repository = new InMemoryRepository();
    service = new GameService(repository, 'test-secret');
  });

  it('registers and logs in a player', async () => {
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'en'
    });
    expect(registered.token).toBeTruthy();
    expect(registered.state.player.name).toBe('hero');

    const loggedIn = await service.login({ username: 'hero', password: 'password123' });
    expect(loggedIn.user.id).toBe(registered.user.id);
  });

  it('rejects invalid registration data', async () => {
    await expect(service.register({ username: 'x', password: 'short', locale: 'en' })).rejects.toMatchObject({
      status: 400,
      code: 'invalidInput'
    });
  });

  it('trains, fights, upgrades and creates a guild', async () => {
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'cs'
    });
    const trained = await service.train(registered.user.id);
    expect(trained.xpGain).toBeGreaterThan(0);

    const fight = await service.fight(registered.user.id, {});
    expect(fight.battle.attackerName).toBe('hero');
    expect((await service.getState(registered.user.id)).recentBattles).toHaveLength(1);

    const upgraded = await service.upgrade(registered.user.id, { stat: 'attack' });
    expect(upgraded.state.player.attack).toBe(registered.state.player.attack + 1);

    const guild = await service.createGuild(registered.user.id, {
      name: 'Wolf Pack',
      tag: 'wolf',
      description: 'Free blades of Aurelia.'
    });
    expect(guild.state.guild?.tag).toBe('WOLF');
  });

  it('stores chat messages and advances the story', async () => {
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'en'
    });
    await service.addChatMessage(registered.user.id, 'Hail Aurelia!');
    expect(await service.listChatMessages()).toHaveLength(1);

    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...player, xp: 1000, honor: 200 }]);
    const advanced = await service.advanceStory(registered.user.id);
    expect(advanced.state.player.storyChapterIndex).toBe(1);
  });
});

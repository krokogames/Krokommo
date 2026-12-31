import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('bosses, leaderboard, daily rewards, and guild chat', () => {
  let repository: InMemoryRepository;
  let service: GameService;
  let now: Date;

  beforeEach(() => {
    repository = new InMemoryRepository();
    now = new Date('2026-01-01T00:00:00.000Z');
    service = new GameService(repository, 'test-secret', () => now, () => 0.99);
  });

  async function registerPlayer(username: string) {
    return service.register({ username, password: 'password123', locale: 'en' });
  }

  it('rewards a boss victory and completes the daily battle task', async () => {
    const registered = await registerPlayer('boss-hunter');
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...player,
      attack: 10000,
      defense: 10000,
      maxHealth: 10000,
      health: 10000
    }]);

    const result = await service.fightBoss(registered.user.id, 'sand-wyrm');
    expect(result.battle.winnerId).toBe(result.state.player.id);
    expect(result.state.player.gold).toBe(250);
    expect(result.state.player.honor).toBe(10);
    expect(result.state.player.bossWins['sand-wyrm']).toBe(1);
    expect(result.state.bosses.find((boss) => boss.definition.id === 'sand-wyrm')?.wins).toBe(1);
    expect(result.state.dailyTasks.find((task) => task.definition.id === 'arena-victory')?.completed).toBe(true);

    const claimed = await service.claimDailyTask(registered.user.id, 'arena-victory');
    expect(claimed.rewardGold).toBe(50);
    expect(claimed.state.player.gold).toBe(300);
    expect(claimed.state.dailyTasks.find((task) => task.definition.id === 'arena-victory')?.claimed).toBe(true);
    await expect(service.claimDailyTask(registered.user.id, 'arena-victory')).rejects.toMatchObject({
      code: 'dailyTaskAlreadyClaimed'
    });
  });

  it('does not reward a boss defeat', async () => {
    const registered = await registerPlayer('boss-challenger');
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...player,
      attack: 1,
      defense: 1,
      maxHealth: 1,
      health: 1
    }]);

    const result = await service.fightBoss(registered.user.id, 'sand-wyrm');
    expect(result.battle.winnerId).not.toBe(result.state.player.id);
    expect(result.state.player.gold).toBe(100);
    expect(result.state.player.bossWins['sand-wyrm'] ?? 0).toBe(0);
    expect(result.state.dailyTasks.find((task) => task.definition.id === 'arena-victory')?.progress).toBe(0);
  });

  it('tracks PvP results and orders the leaderboard', async () => {
    const attacker = await registerPlayer('attacker');
    const defender = await registerPlayer('defender');
    const attackerPlayer = await repository.getPlayerByUserId(attacker.user.id);
    const defenderPlayer = await repository.getPlayerByUserId(defender.user.id);
    if (!attackerPlayer || !defenderPlayer) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([
      { ...attackerPlayer, attack: 10000, defense: 10000, maxHealth: 10000, health: 10000 },
      { ...defenderPlayer, attack: 1, defense: 1, maxHealth: 1, health: 1 }
    ]);

    const result = await service.fight(attacker.user.id, { targetPlayerId: defenderPlayer.id });
    expect(result.state.player.pvpWins).toBe(1);
    expect(result.state.leaderboard[0]?.id).toBe(result.state.player.id);
    expect((await repository.getPlayerByUserId(defender.user.id))?.pvpLosses).toBe(1);
  });

  it('claims a daily login reward once and resets progress the next day', async () => {
    const registered = await registerPlayer('daily-player');
    const claimed = await service.claimDailyLogin(registered.user.id);
    expect(claimed.rewardGold).toBe(25);
    expect(claimed.rewardXp).toBe(10);
    expect(claimed.state.dailyLoginClaimed).toBe(true);
    await expect(service.claimDailyLogin(registered.user.id)).rejects.toMatchObject({
      code: 'dailyLoginAlreadyClaimed'
    });

    now = new Date('2026-01-02T00:00:00.000Z');
    const nextDay = await service.getState(registered.user.id);
    expect(nextDay.dailyLoginClaimed).toBe(false);
    expect(nextDay.player.daily?.date).toBe('2026-01-02');
    expect(nextDay.dailyTasks.every((task) => task.progress === 0 && !task.claimed)).toBe(true);
  });

  it('tracks crafting and mission progress for daily tasks', async () => {
    const registered = await registerPlayer('daily-crafter');
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...player, gold: 1000 }]);

    const crafted = await service.craftItem(registered.user.id, 'craft-iron-helmet');
    expect(crafted.state.dailyTasks.find((task) => task.definition.id === 'master-crafter')?.progress).toBe(1);
    const mission = crafted.state.player.missions.find((candidate) => candidate.templateId === 'arena-scout');
    if (!mission) {
      throw new Error('Mission missing.');
    }
    await service.startMission(registered.user.id, mission.id);
    now = new Date(now.getTime() + 10 * 60 * 1000);
    const completed = await service.completeMission(registered.user.id, mission.id);
    expect(completed.state.dailyTasks.find((task) => task.definition.id === 'mission-complete')?.progress).toBe(1);
  });

  it('keeps global and guild chat messages separate', async () => {
    const owner = await registerPlayer('guild-owner');
    const outsider = await registerPlayer('guild-outsider');
    await service.createGuild(owner.user.id, {
      name: 'Dragon',
      tag: 'DRAG',
      description: 'A test guild'
    });
    await service.addChatMessage(owner.user.id, 'global message');
    await service.addGuildChatMessage(owner.user.id, 'guild message');

    const globalMessages = await repository.listChatMessages(50);
    expect(globalMessages.map((message) => message.text)).toEqual(['global message']);
    const guildMessages = await service.listGuildChatMessages(owner.user.id);
    expect(guildMessages.map((message) => message.text)).toEqual(['guild message']);
    await expect(service.listGuildChatMessages(outsider.user.id)).rejects.toMatchObject({
      code: 'noGuild'
    });
  });
});

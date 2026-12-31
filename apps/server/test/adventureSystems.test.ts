import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('dungeons, arena seasons, guild bosses, and pets', () => {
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

  it('runs a timed dungeon and grants its loot once', async () => {
    const registered = await registerPlayer('dungeon-runner');
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...player,
      gold: 1000,
      attack: 10000,
      defense: 10000,
      maxHealth: 10000,
      health: 10000
    }]);

    await expect(service.startDungeon(registered.user.id, 'crown-vault')).rejects.toMatchObject({
      code: 'dungeonLevelRequired'
    });
    const started = await service.startDungeon(registered.user.id, 'sunken-catacombs');
    expect(started.state.dungeons.find((dungeon) => dungeon.definition.id === 'sunken-catacombs')?.run.status).toBe('active');
    await expect(service.completeDungeon(registered.user.id, 'sunken-catacombs')).rejects.toMatchObject({
      code: 'dungeonNotFinished'
    });

    now = new Date(now.getTime() + 11 * 60 * 1000);
    const completed = await service.completeDungeon(registered.user.id, 'sunken-catacombs');
    expect(completed.battle.winnerId).toBe(completed.state.player.id);
    expect(completed.state.dungeons.find((dungeon) => dungeon.definition.id === 'sunken-catacombs')?.run.status).toBe('completed');

    const claimed = await service.claimDungeon(registered.user.id, 'sunken-catacombs');
    expect(claimed.state.player.gold).toBe(1120);
    expect(claimed.state.inventory.some((item) => item.itemId === 'iron-sword')).toBe(true);
    expect(claimed.state.dungeons.find((dungeon) => dungeon.definition.id === 'sunken-catacombs')?.run.status).toBe('claimed');
    await expect(service.claimDungeon(registered.user.id, 'sunken-catacombs')).rejects.toMatchObject({
      code: 'dungeonRewardPending'
    });
  });

  it('tracks season PvP progress and claims a top-three reward once', async () => {
    const attacker = await registerPlayer('season-attacker');
    const defender = await registerPlayer('season-defender');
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
    expect(result.state.season.entry?.wins).toBe(1);
    expect(result.state.season.rank).toBe(1);
    expect(result.state.season.reward?.rank).toBe(1);
    const beforeClaimGold = result.state.player.gold;
    const claimed = await service.claimSeasonReward(attacker.user.id);
    expect(claimed.rewardGold).toBe(500);
    expect(claimed.state.player.gold).toBe(beforeClaimGold + 500);
    expect(claimed.state.season.claimed).toBe(true);
    await expect(service.claimSeasonReward(attacker.user.id)).rejects.toMatchObject({
      code: 'seasonRewardAlreadyClaimed'
    });

    const previousPeriod = claimed.state.season.period.id;
    now = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const nextSeason = await service.getState(attacker.user.id);
    expect(nextSeason.season.period.id).not.toBe(previousPeriod);
    expect(nextSeason.season.entry?.wins).toBe(0);
    expect(nextSeason.season.entry?.claimedSeasons).toContain(previousPeriod);
  });

  it('persists guild boss damage and rewards its defeat', async () => {
    const registered = await registerPlayer('guild-leader');
    await service.createGuild(registered.user.id, {
      name: 'Dragon',
      tag: 'DRAG',
      description: 'A test guild'
    });
    const first = await service.fightGuildBoss(registered.user.id, 'guild-sand-wyrm');
    expect(first.battle.goldReward).toBe(0);
    const damaged = first.state.guildBosses.find((boss) => boss.definition.id === 'guild-sand-wyrm')?.state;
    expect(damaged?.hp).toBeLessThan(240);

    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    const beforeVictoryGold = player.gold;
    await repository.savePlayers([{
      ...player,
      attack: 10000,
      defense: 10000,
      maxHealth: 10000,
      health: 10000
    }]);
    const victory = await service.fightGuildBoss(registered.user.id, 'guild-sand-wyrm');
    expect(victory.battle.goldReward).toBe(200);
    expect(victory.state.player.gold).toBe(beforeVictoryGold + 200);
    const guild = await repository.getGuildById(player.guildId ?? '');
    expect(guild?.guildBoss?.encounter).toBe(2);
    expect(guild?.guildBoss?.hp).toBe(240);
    expect(guild?.warsWon).toBe(1);
  });

  it('unlocks, equips, upgrades, and unequips pet bonuses', async () => {
    const registered = await registerPlayer('pet-owner');
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    const base = { attack: player.attack, defense: player.defense, maxHealth: player.maxHealth };
    await repository.savePlayers([{ ...player, gold: 1000 }]);

    await service.unlockPet(registered.user.id, 'ember-fox');
    const equipped = await service.equipPet(registered.user.id, 'ember-fox');
    expect(equipped.state.player.attack).toBe(base.attack + 2);
    expect(equipped.state.player.gold).toBe(850);

    const upgraded = await service.upgradePet(registered.user.id);
    expect(upgraded.cost).toBe(100);
    expect(upgraded.state.player.attack).toBe(base.attack + 4);
    expect(upgraded.state.player.gold).toBe(750);
    expect(upgraded.state.pets.find((pet) => pet.definition.id === 'ember-fox')?.level).toBe(2);

    const unequipped = await service.unequipPet(registered.user.id);
    expect(unequipped.state.player.attack).toBe(base.attack);
    expect(unequipped.state.player.pets.equippedId).toBeNull();

    await service.unlockPet(registered.user.id, 'stone-turtle');
    const turtle = await service.equipPet(registered.user.id, 'stone-turtle');
    expect(turtle.state.player.attack).toBe(base.attack);
    expect(turtle.state.player.defense).toBe(base.defense + 2);
    expect(turtle.state.player.maxHealth).toBe(base.maxHealth + 10);

    const switched = await service.equipPet(registered.user.id, 'ember-fox');
    expect(switched.state.player.attack).toBe(base.attack + 4);
    expect(switched.state.player.defense).toBe(base.defense);
    expect(switched.state.player.maxHealth).toBe(base.maxHealth);
  });
});

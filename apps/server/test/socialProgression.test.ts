import { beforeEach, describe, expect, it } from 'vitest';
import type { InventoryItem } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('guild treasury, world events, runes, energy, and titles', () => {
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

  it('collects guild contributions and upgrades the shared treasury bonus', async () => {
    const registered = await registerPlayer('guild-treasurer');
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...player, gold: 1000 }]);
    await service.createGuild(registered.user.id, { name: 'Dragon', tag: 'DRAG', description: 'Test guild' });

    const contributed = await service.contributeGuild(registered.user.id, 300);
    expect(contributed.state.player.gold).toBe(700);
    expect(contributed.state.player.guildContribution).toBe(300);
    expect(contributed.state.guild?.treasuryGold).toBe(300);
    await expect(service.upgradeGuildTreasury(registered.user.id)).rejects.toMatchObject({
      code: 'treasuryNotEnoughGold'
    });

    await service.contributeGuild(registered.user.id, 300);
    const upgraded = await service.upgradeGuildTreasury(registered.user.id);
    expect(upgraded.cost).toBe(500);
    expect(upgraded.state.guild?.treasuryLevel).toBe(1);
    expect(upgraded.state.guild?.treasuryGold).toBe(100);
  });

  it('tracks world event progress globally and claims the reward once', async () => {
    const registered = await registerPlayer('world-hero');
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
    const initial = await service.getState(registered.user.id);
    const event = initial.worldEvent;

    const result = await service.fightWorldEvent(registered.user.id, event.period.id);
    expect(result.state.worldEvent.progress).toBeGreaterThanOrEqual(event.definition.targetDamage);
    expect(result.state.worldEvent.completed).toBe(true);
    expect(result.state.worldEvent.canClaim).toBe(true);

    const claimed = await service.claimWorldEventReward(registered.user.id);
    expect(claimed.rewardGold).toBe(event.definition.rewardGold);
    expect(claimed.state.worldEvent.claimed).toBe(true);
    await expect(service.claimWorldEventReward(registered.user.id)).rejects.toMatchObject({
      code: 'worldEventAlreadyClaimed'
    });
    await expect(service.fightWorldEvent(registered.user.id, 'world-not-active')).rejects.toMatchObject({
      code: 'worldEventNotActive'
    });
  });

  it('applies runes to equipped items and preserves them through unequip', async () => {
    const registered = await registerPlayer('rune-smith');
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    const inventoryItem: InventoryItem = {
      id: 'rune-sword',
      playerId: player.id,
      itemId: 'rusty-sword',
      runeId: null,
      equipped: false,
      marketListed: false,
      acquiredAt: now.toISOString()
    };
    await repository.savePlayerAndInventory({ ...player, gold: 1000 }, [inventoryItem]);
    await service.equipItem(registered.user.id, inventoryItem.id);

    const applied = await service.applyRune(registered.user.id, 'rune-of-rage', inventoryItem.id);
    expect(applied.state.player.attack).toBe(18);
    expect(applied.state.player.gold).toBe(900);
    expect(applied.state.inventory[0]?.runeId).toBe('rune-of-rage');
    await expect(service.applyRune(registered.user.id, 'rune-of-guard', inventoryItem.id)).rejects.toMatchObject({
      code: 'runeAlreadyApplied'
    });

    const unequipped = await service.unequipItem(registered.user.id, inventoryItem.id);
    expect(unequipped.state.player.attack).toBe(10);
    const equippedAgain = await service.equipItem(registered.user.id, inventoryItem.id);
    expect(equippedAgain.state.player.attack).toBe(18);
  });

  it('consumes and regenerates energy for dungeons and PvP', async () => {
    const attacker = await registerPlayer('energy-attacker');
    const defender = await registerPlayer('energy-defender');
    let attackerPlayer = await repository.getPlayerByUserId(attacker.user.id);
    const defenderPlayer = await repository.getPlayerByUserId(defender.user.id);
    if (!attackerPlayer || !defenderPlayer) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...attackerPlayer,
      attack: 10000,
      defense: 10000,
      maxHealth: 10000,
      health: 10000
    }, {
      ...defenderPlayer,
      attack: 1,
      defense: 1,
      maxHealth: 1,
      health: 1
    }]);

    const started = await service.startDungeon(attacker.user.id, 'sunken-catacombs');
    expect(started.state.player.energy?.current).toBe(80);
    now = new Date(now.getTime() + 5 * 60 * 1000);
    const regenerated = await service.getState(attacker.user.id);
    expect(regenerated.player.energy?.current).toBe(81);

    attackerPlayer = await repository.getPlayerByUserId(attacker.user.id);
    if (!attackerPlayer) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...attackerPlayer,
      energy: { current: 100, max: 100, updatedAt: now.toISOString() }
    }]);
    const fought = await service.fight(attacker.user.id, { targetPlayerId: defenderPlayer.id });
    expect(fought.state.player.energy?.current).toBe(90);

    attackerPlayer = await repository.getPlayerByUserId(attacker.user.id);
    if (!attackerPlayer) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...attackerPlayer,
      energy: { current: 0, max: 100, updatedAt: now.toISOString() }
    }]);
    await expect(service.fight(attacker.user.id, { targetPlayerId: defenderPlayer.id })).rejects.toMatchObject({
      code: 'notEnoughEnergy'
    });
  });

  it('unlocks and equips titles based on player achievements', async () => {
    const registered = await registerPlayer('title-hunter');
    await expect(service.equipTitle(registered.user.id, 'arena-veteran')).rejects.toMatchObject({
      code: 'titleLocked'
    });
    const rookie = await service.equipTitle(registered.user.id, 'rookie');
    expect(rookie.state.player.titleId).toBe('rookie');

    let player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...player, pvpWins: 5, honor: 100 }]);
    const veteran = await service.equipTitle(registered.user.id, 'arena-veteran');
    expect(veteran.state.player.titleId).toBe('arena-veteran');
    expect(veteran.state.titles.find((title) => title.definition.id === 'arena-veteran')?.unlocked).toBe(true);

    const unequipped = await service.unequipTitle(registered.user.id);
    expect(unequipped.state.player.titleId).toBeNull();
    player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    const honored = await service.equipTitle(registered.user.id, 'honored-warrior');
    expect(honored.state.player.titleId).toBe('honored-warrior');
  });
});

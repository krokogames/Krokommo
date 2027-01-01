import { beforeEach, describe, expect, it } from 'vitest';
import type { InventoryItem } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('crafting and missions', () => {
  let repository: InMemoryRepository;
  let service: GameService;
  let now: Date;

  beforeEach(() => {
    repository = new InMemoryRepository();
    now = new Date('2026-01-01T00:00:00.000Z');
    service = new GameService(repository, 'test-secret', () => now, () => 0.99);
  });

  async function registerPlayer() {
    return service.register({ username: 'hero', password: 'password123', locale: 'en' });
  }

  it('crafts an item and prevents duplicate production', async () => {
    const registered = await registerPlayer();
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...player, gold: 1000 }]);

    const result = await service.craftItem(registered.user.id, 'craft-iron-helmet');
    expect(result.state.inventory.some((item) => item.itemId === 'iron-helmet')).toBe(true);
    expect(result.state.player.gold).toBe(910);
    await expect(service.craftItem(registered.user.id, 'craft-iron-helmet')).rejects.toMatchObject({
      code: 'alreadyOwned'
    });
  });

  it('upgrades an equipped item and updates its bonuses', async () => {
    const registered = await registerPlayer();
    let player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    player = { ...player, gold: 1000 };
    const inventoryItem: InventoryItem = {
      id: 'inventory-rusty-sword',
      playerId: player.id,
      itemId: 'rusty-sword',
      runeId: null,
      equipped: false,
      marketListed: false,
      acquiredAt: now.toISOString()
    };
    await repository.savePlayerAndInventory(player, [inventoryItem]);
    await service.equipItem(registered.user.id, inventoryItem.id);
    const beforeUpgrade = await repository.getPlayerByUserId(registered.user.id);
    if (!beforeUpgrade) {
      throw new Error('Player missing.');
    }

    const result = await service.craftItem(registered.user.id, 'upgrade-rusty-sword');
    expect(result.state.inventory[0]?.itemId).toBe('iron-sword');
    expect(result.state.inventory[0]?.equipped).toBe(true);
    expect(result.state.player.attack).toBe(beforeUpgrade.attack + 4);
    expect(result.state.player.gold).toBe(beforeUpgrade.gold - 80);
  });

  it('requires the original item for an upgrade', async () => {
    const registered = await registerPlayer();
    await expect(service.craftItem(registered.user.id, 'upgrade-rusty-sword')).rejects.toMatchObject({
      code: 'itemNotOwned'
    });
  });

  it('starts, completes and claims a mission', async () => {
    const registered = await registerPlayer();
    const mission = registered.state.player.missions.find((candidate) => candidate.templateId === 'arena-scout');
    if (!mission) {
      throw new Error('Mission missing.');
    }

    const started = await service.startMission(registered.user.id, mission.id);
    expect(started.state.player.missions.find((candidate) => candidate.id === mission.id)?.status).toBe('active');
    await expect(service.completeMission(registered.user.id, mission.id)).rejects.toMatchObject({
      code: 'questNotFinished'
    });

    now = new Date(now.getTime() + 10 * 60 * 1000);
    const completed = await service.completeMission(registered.user.id, mission.id);
    expect(completed.state.player.missions.find((candidate) => candidate.id === mission.id)?.status).toBe('completed');
    const beforeClaim = await repository.getPlayerByUserId(registered.user.id);
    if (!beforeClaim) {
      throw new Error('Player missing.');
    }

    const claimed = await service.claimMission(registered.user.id, mission.id);
    expect(claimed.rewardXp).toBe(80);
    expect(claimed.rewardGold).toBe(35);
    expect(claimed.rewardHonor).toBe(5);
    expect(claimed.state.player.missions.find((candidate) => candidate.id === mission.id)?.status).toBe('claimed');
    const afterClaim = await repository.getPlayerByUserId(registered.user.id);
    expect(afterClaim?.gold).toBe(beforeClaim.gold + 35);
    expect(afterClaim?.honor).toBe(beforeClaim.honor + 5);
    await expect(service.claimMission(registered.user.id, mission.id)).rejects.toMatchObject({
      code: 'questAlreadyClaimed'
    });
  });
});

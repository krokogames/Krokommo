import { beforeEach, describe, expect, it } from 'vitest';
import { shopItems } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('item shop', () => {
  let repository: InMemoryRepository;
  let service: GameService;
  let userId: string;

  beforeEach(async () => {
    repository = new InMemoryRepository();
    service = new GameService(repository, 'test-secret');
    const registered = await service.register({
      username: 'hero',
      password: 'password123',
      locale: 'en'
    });
    userId = registered.user.id;
    const player = await repository.getPlayerByUserId(userId);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{
      ...player,
      gold: 1000,
      shopRotation: {
        startedAt: new Date().toISOString(),
        finishesAt: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(),
        itemIds: shopItems.map((item) => item.id)
      }
    }]);
  });

  it('buys, equips, switches slots and unequips items', async () => {
    const swordPurchase = await service.buyItem(userId, 'rusty-sword');
    expect(swordPurchase.state.player.gold).toBe(960);
    const sword = swordPurchase.state.inventory[0];
    const equippedSword = await service.equipItem(userId, sword.id);
    expect(equippedSword.state.player.attack).toBe(13);
    expect(equippedSword.state.inventory[0]?.equipped).toBe(true);

    const armorPurchase = await service.buyItem(userId, 'leather-armor');
    const armor = armorPurchase.state.inventory.find((item) => item.itemId === 'leather-armor');
    if (!armor) {
      throw new Error('Armor missing.');
    }
    const equippedArmor = await service.equipItem(userId, armor.id);
    expect(equippedArmor.state.player.defense).toBe(8);
    expect(equippedArmor.state.player.maxHealth).toBe(110);

    const ironPurchase = await service.buyItem(userId, 'iron-sword');
    const ironSword = ironPurchase.state.inventory.find((item) => item.itemId === 'iron-sword');
    if (!ironSword) {
      throw new Error('Iron sword missing.');
    }
    const switched = await service.equipItem(userId, ironSword.id);
    expect(switched.state.player.attack).toBe(17);
    expect(switched.state.inventory.find((item) => item.itemId === 'rusty-sword')?.equipped).toBe(false);
    expect(switched.state.inventory.find((item) => item.itemId === 'iron-sword')?.equipped).toBe(true);

    const unequipped = await service.unequipItem(userId, ironSword.id);
    expect(unequipped.state.player.attack).toBe(10);
    expect(unequipped.state.inventory.find((item) => item.itemId === 'iron-sword')?.equipped).toBe(false);
  });

  it('rejects duplicate purchases and insufficient gold', async () => {
    const player = await repository.getPlayerByUserId(userId);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...player, gold: 50 }]);
    await service.buyItem(userId, 'rusty-sword');
    await expect(service.buyItem(userId, 'rusty-sword')).rejects.toMatchObject({
      status: 400,
      code: 'alreadyOwned'
    });
    await expect(service.buyItem(userId, 'gladiator-blade')).rejects.toMatchObject({
      status: 400,
      code: 'needGold'
    });
  });
});

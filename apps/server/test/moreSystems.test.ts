import { beforeEach, describe, expect, it } from 'vitest';
import type { InventoryItem } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('achievements, market and guild wars', () => {
  let repository: InMemoryRepository;
  let service: GameService;

  beforeEach(() => {
    repository = new InMemoryRepository();
    service = new GameService(repository, 'test-secret', () => new Date('2026-01-01T00:00:00.000Z'), () => 0.99);
  });

  async function registerPlayer(username: string) {
    return service.register({ username, password: 'password123', locale: 'en' });
  }

  async function updatePlayer(userId: string, stats: { level?: number; gold?: number; honor?: number; attack?: number; defense?: number; maxHealth?: number; health?: number }) {
    const player = await repository.getPlayerByUserId(userId);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...player, ...stats }]);
  }

  it('completes achievements, claims rewards once and advances rank', async () => {
    const registered = await registerPlayer('hero');
    expect(registered.state.rank.id).toBe('recruit');
    await updatePlayer(registered.user.id, { level: 2, gold: 1000, honor: 25 });

    const state = await service.getState(registered.user.id);
    expect(state.achievements.find((achievement) => achievement.definition.id === 'level-two')?.completed).toBe(true);
    expect(state.rank.id).toBe('recruit');

    const claimed = await service.claimAchievement(registered.user.id, 'level-two');
    expect(claimed.rewardGold).toBe(50);
    expect(claimed.state.achievements.find((achievement) => achievement.definition.id === 'level-two')?.claimed).toBe(true);
    await expect(service.claimAchievement(registered.user.id, 'level-two')).rejects.toMatchObject({
      code: 'achievementAlreadyClaimed'
    });

    await updatePlayer(registered.user.id, { level: 5, honor: 25 });
    expect((await service.getState(registered.user.id)).rank.id).toBe('veteran');
  });

  it('lists and transfers an item between players', async () => {
    const seller = await registerPlayer('seller');
    const buyer = await registerPlayer('buyer');
    const sellerPlayer = await repository.getPlayerByUserId(seller.user.id);
    const buyerPlayer = await repository.getPlayerByUserId(buyer.user.id);
    if (!sellerPlayer || !buyerPlayer) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...sellerPlayer, gold: 100 }, { ...buyerPlayer, gold: 1000 }]);
    const inventoryItem: InventoryItem = {
      id: 'seller-rusty-sword',
      playerId: sellerPlayer.id,
      itemId: 'rusty-sword',
      runeId: null,
      equipped: false,
      marketListed: false,
      acquiredAt: new Date().toISOString()
    };
    await repository.savePlayerAndInventory({ ...sellerPlayer, gold: 100 }, [inventoryItem]);

    await service.setMarketListing(seller.user.id, inventoryItem.id, true);
    const marketState = await service.getState(buyer.user.id);
    expect(marketState.marketListings[0]?.inventoryItemId).toBe(inventoryItem.id);
    expect(marketState.marketListings[0]?.price).toBe(40);

    const purchased = await service.buyMarketItem(buyer.user.id, inventoryItem.id);
    expect(purchased.state.inventory.some((item) => item.itemId === 'rusty-sword')).toBe(true);
    expect(purchased.state.player.gold).toBe(960);
    expect((await repository.getPlayerByUserId(seller.user.id))?.gold).toBe(140);
    expect(await repository.listInventory(sellerPlayer.id)).toHaveLength(0);
    await expect(service.buyMarketItem(buyer.user.id, inventoryItem.id)).rejects.toMatchObject({
      code: 'invalidInput'
    });
  });

  it('resolves a guild war and updates both guild records', async () => {
    const attacker = await registerPlayer('attacker');
    const defender = await registerPlayer('defender');
    const attackerGuild = await service.createGuild(attacker.user.id, { name: 'Wolf Pack', tag: 'wolf' });
    const defenderGuild = await service.createGuild(defender.user.id, { name: 'Dragon Den', tag: 'drag' });
    if (!attackerGuild.state.guild || !defenderGuild.state.guild) {
      throw new Error('Guild missing.');
    }
    await updatePlayer(attacker.user.id, { attack: 1000, defense: 1000, maxHealth: 1000, health: 1000 });
    await updatePlayer(defender.user.id, { attack: 1, defense: 1, maxHealth: 1, health: 1 });

    const result = await service.guildWar(attacker.user.id, { targetGuildId: defenderGuild.state.guild.id });
    expect(result.battle.winnerId).toBe(result.state.player.id);
    expect(result.state.guild?.warsWon).toBe(1);
    expect(result.state.guilds.find((guild) => guild.id === defenderGuild.state.guild?.id)?.warsLost).toBe(1);
  });
});

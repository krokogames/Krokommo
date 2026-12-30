import { describe, expect, it } from 'vitest';
import { getShopItem } from '@krokommo/shared';
import { createPlayer } from '../src/game/engine.js';
import { addItemBonuses, removeItemBonuses } from '../src/game/itemEngine.js';

describe('item engine', () => {
  it('adds and removes equipment bonuses', () => {
    const player = createPlayer('user-1', 'Hero');
    const item = getShopItem('iron-sword');
    if (!item) {
      throw new Error('Item missing.');
    }
    const equipped = addItemBonuses(player, item);
    expect(equipped.attack).toBe(player.attack + item.attackBonus);
    const unequipped = removeItemBonuses(equipped, item);
    expect(unequipped.attack).toBe(player.attack);
    expect(unequipped.defense).toBe(player.defense);
    expect(unequipped.maxHealth).toBe(player.maxHealth);
  });
});

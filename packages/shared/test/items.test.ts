import { describe, expect, it } from 'vitest';
import { getEquippedItems, shopItems } from '../src/index.js';

describe('equipped items', () => {
  it('returns only equipped item definitions', () => {
    const equipped = getEquippedItems([
      { id: '1', playerId: 'player', itemId: 'rusty-sword', equipped: true, acquiredAt: '2026-01-01' },
      { id: '2', playerId: 'player', itemId: 'leather-armor', equipped: false, acquiredAt: '2026-01-02' },
      { id: '3', playerId: 'player', itemId: 'iron-sword', equipped: true, acquiredAt: '2026-01-03' }
    ]);
    expect(equipped.map((item) => item.id)).toEqual(['rusty-sword', 'iron-sword']);
  });

  it('contains unique items across the full armor slots', () => {
    expect(new Set(shopItems.map((item) => item.id)).size).toBe(shopItems.length);
    for (const slot of ['helmet', 'gloves', 'belt', 'boots']) {
      expect(shopItems.some((item) => item.slot === slot)).toBe(true);
    }
  });
});

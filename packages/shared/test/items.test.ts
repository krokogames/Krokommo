import { describe, expect, it } from 'vitest';
import { getEquippedItems } from '../src/index.js';

describe('equipped items', () => {
  it('returns only equipped item definitions', () => {
    const equipped = getEquippedItems([
      { id: '1', playerId: 'player', itemId: 'rusty-sword', equipped: true, acquiredAt: '2026-01-01' },
      { id: '2', playerId: 'player', itemId: 'leather-armor', equipped: false, acquiredAt: '2026-01-02' },
      { id: '3', playerId: 'player', itemId: 'iron-sword', equipped: true, acquiredAt: '2026-01-03' }
    ]);
    expect(equipped.map((item) => item.id)).toEqual(['rusty-sword', 'iron-sword']);
  });
});

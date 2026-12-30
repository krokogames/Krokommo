import { describe, expect, it } from 'vitest';
import {
  applyLevelUps,
  applyUpgrade,
  createPlayer,
  resolveBattle,
  upgradeCost
} from '../src/game/engine.js';

describe('game engine', () => {
  it('resolves a battle with a winner and damage values', () => {
    const attacker = createPlayer('user-1', 'Attacker');
    const defender = {
      ...createPlayer('user-2', 'Defender'),
      id: 'defender',
      maxHealth: 10,
      health: 10,
      attack: 1,
      defense: 0
    };
    const outcome = resolveBattle(attacker, defender, () => 0.99);
    expect(outcome.winnerId).toBe(attacker.id);
    expect(outcome.attackerDamage).toBeGreaterThan(0);
  });

  it('levels up and restores health', () => {
    const player = { ...createPlayer('user-1', 'Hero'), xp: 100, health: 1 };
    const leveled = applyLevelUps(player);
    expect(leveled.level).toBe(2);
    expect(leveled.xp).toBe(0);
    expect(leveled.health).toBe(leveled.maxHealth);
  });

  it('charges gold for upgrades', () => {
    const player = { ...createPlayer('user-1', 'Hero'), gold: 1000 };
    const cost = upgradeCost(player, 'attack');
    const upgraded = applyUpgrade(player, 'attack');
    expect(upgraded.attack).toBe(player.attack + 1);
    expect(upgraded.gold).toBe(player.gold - cost);
  });
});

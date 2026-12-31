import type { Locale, Player } from '@krokommo/shared';
import { createOpponent } from './engine.js';

export function createTournamentOpponent(player: Player, locale: Locale, round: number): Player {
  const base = createOpponent({ ...player, level: player.level + round * 2 }, locale);
  const maxHealth = base.maxHealth + round * 15;
  return {
    ...base,
    name: `${base.name} ${round + 1}`,
    level: base.level + round,
    maxHealth,
    health: maxHealth,
    attack: base.attack + round * 2,
    defense: base.defense + round
  };
}

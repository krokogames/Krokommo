import type { BossDefinition, Locale, Player } from '@krokommo/shared';
import { createOpponent } from './engine.js';

export function createBoss(player: Player, definition: BossDefinition, locale: Locale): Player {
  const base = createOpponent({ ...player, level: definition.level }, locale);
  const maxHealth = base.maxHealth + definition.level * 20;
  return {
    ...base,
    id: `boss-${definition.id}`,
    userId: 'boss-ai',
    name: definition.name[locale],
    level: definition.level,
    maxHealth,
    health: maxHealth,
    attack: base.attack + definition.level * 2,
    defense: base.defense + definition.level
  };
}

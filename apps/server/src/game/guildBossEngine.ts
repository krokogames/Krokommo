import type { GuildBossDefinition, Locale, Player } from '@krokommo/shared';
import { createOpponent } from './engine.js';

export function createGuildBoss(
  player: Player,
  definition: GuildBossDefinition,
  locale: Locale,
  hp: number
): Player {
  const base = createOpponent({ ...player, level: definition.level }, locale);
  const currentHp = Math.max(1, hp);
  return {
    ...base,
    id: `guild-boss-${definition.id}`,
    userId: 'guild-boss-ai',
    name: definition.name[locale],
    level: definition.level,
    maxHealth: currentHp,
    health: currentHp,
    attack: definition.attack,
    defense: definition.defense
  };
}

import type { ItemDefinition, Player } from '@krokommo/shared';

export function addItemBonuses(player: Player, item: ItemDefinition): Player {
  return {
    ...player,
    attack: player.attack + item.attackBonus,
    defense: player.defense + item.defenseBonus,
    maxHealth: player.maxHealth + item.maxHealthBonus,
    health: player.health + item.maxHealthBonus
  };
}

export function removeItemBonuses(player: Player, item: ItemDefinition): Player {
  const maxHealth = Math.max(1, player.maxHealth - item.maxHealthBonus);
  return {
    ...player,
    attack: Math.max(1, player.attack - item.attackBonus),
    defense: Math.max(1, player.defense - item.defenseBonus),
    maxHealth,
    health: Math.min(player.health, maxHealth)
  };
}

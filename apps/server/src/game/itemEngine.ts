import type { ItemDefinition, Player, RuneDefinition } from '@krokommo/shared';

function runeValue(rune: RuneDefinition | undefined, stat: 'attack' | 'defense' | 'maxHealth'): number {
  return rune?.stat === stat ? rune.bonus : 0;
}

export function addRuneBonuses(player: Player, rune: RuneDefinition): Player {
  const maxHealthBonus = runeValue(rune, 'maxHealth');
  return {
    ...player,
    attack: player.attack + runeValue(rune, 'attack'),
    defense: player.defense + runeValue(rune, 'defense'),
    maxHealth: player.maxHealth + maxHealthBonus,
    health: player.health + maxHealthBonus
  };
}

export function addItemBonuses(player: Player, item: ItemDefinition, rune?: RuneDefinition): Player {
  const maxHealthBonus = item.maxHealthBonus + runeValue(rune, 'maxHealth');
  return {
    ...player,
    attack: player.attack + item.attackBonus + runeValue(rune, 'attack'),
    defense: player.defense + item.defenseBonus + runeValue(rune, 'defense'),
    maxHealth: player.maxHealth + maxHealthBonus,
    health: player.health + maxHealthBonus
  };
}

export function removeItemBonuses(player: Player, item: ItemDefinition, rune?: RuneDefinition): Player {
  const maxHealthBonus = item.maxHealthBonus + runeValue(rune, 'maxHealth');
  const maxHealth = Math.max(1, player.maxHealth - maxHealthBonus);
  return {
    ...player,
    attack: Math.max(1, player.attack - item.attackBonus - runeValue(rune, 'attack')),
    defense: Math.max(1, player.defense - item.defenseBonus - runeValue(rune, 'defense')),
    maxHealth,
    health: Math.min(player.health, maxHealth)
  };
}

import { getPetBonus, type PetDefinition, type Player } from '@krokommo/shared';

export function addPetBonuses(player: Player, definition: PetDefinition, level: number): Player {
  const bonus = getPetBonus(definition, level);
  return {
    ...player,
    attack: player.attack + bonus.attack,
    defense: player.defense + bonus.defense,
    maxHealth: player.maxHealth + bonus.maxHealth,
    health: player.health + bonus.maxHealth,
    pets: {
      ...player.pets,
      equippedId: definition.id,
      levels: { ...player.pets.levels, [definition.id]: level }
    }
  };
}

export function removePetBonuses(player: Player, definition: PetDefinition, level: number): Player {
  const bonus = getPetBonus(definition, level);
  const maxHealth = Math.max(1, player.maxHealth - bonus.maxHealth);
  return {
    ...player,
    attack: Math.max(1, player.attack - bonus.attack),
    defense: Math.max(1, player.defense - bonus.defense),
    maxHealth,
    health: Math.min(player.health, maxHealth),
    pets: { ...player.pets, equippedId: null }
  };
}

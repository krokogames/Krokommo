import type { PetBonus, PetDefinition, PetState } from './types.js';

export const petDefinitions: PetDefinition[] = [
  {
    id: 'ember-fox',
    name: { en: 'Ember Fox', cs: 'Žhavá liška' },
    description: { en: 'A loyal fox that improves your attacks.', cs: 'Věrná liška, která ti zlepší útok.' },
    icon: '🦊',
    unlockCost: 150,
    upgradeCost: 100,
    maxLevel: 5,
    attackBonus: 2,
    defenseBonus: 0,
    maxHealthBonus: 0
  },
  {
    id: 'stone-turtle',
    name: { en: 'Stone Turtle', cs: 'Kamenná želva' },
    description: { en: 'A sturdy companion that improves defense and health.', cs: 'Odolný společník, který zlepší obranu a životy.' },
    icon: '🐢',
    unlockCost: 200,
    upgradeCost: 120,
    maxLevel: 5,
    attackBonus: 0,
    defenseBonus: 2,
    maxHealthBonus: 10
  },
  {
    id: 'shadow-owl',
    name: { en: 'Shadow Owl', cs: 'Stínová sova' },
    description: { en: 'A watchful owl with balanced bonuses.', cs: 'Bystrá sova s vyváženými bonusy.' },
    icon: '🦉',
    unlockCost: 250,
    upgradeCost: 150,
    maxLevel: 5,
    attackBonus: 1,
    defenseBonus: 1,
    maxHealthBonus: 5
  }
];

export function getPetDefinition(id: string): PetDefinition | undefined {
  return petDefinitions.find((pet) => pet.id === id);
}

export function createEmptyPetState(): PetState {
  return { owned: [], equippedId: null, levels: {} };
}

export function getPetBonus(definition: PetDefinition, level: number): PetBonus {
  return {
    attack: definition.attackBonus * level,
    defense: definition.defenseBonus * level,
    maxHealth: definition.maxHealthBonus * level
  };
}

export function getPetUpgradeCost(definition: PetDefinition, level: number): number {
  return definition.upgradeCost * level;
}

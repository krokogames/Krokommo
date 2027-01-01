import type { RuneDefinition } from './types.js';

export const runeDefinitions: RuneDefinition[] = [
  {
    id: 'rune-of-rage',
    name: { en: 'Rune of Rage', cs: 'Rúna zuřivosti' },
    description: { en: 'Permanently increases attack by 5.', cs: 'Trvale zvyšuje útok o 5.' },
    stat: 'attack',
    bonus: 5,
    cost: 100
  },
  {
    id: 'rune-of-guard',
    name: { en: 'Rune of Guard', cs: 'Rúna ochrany' },
    description: { en: 'Permanently increases defense by 5.', cs: 'Trvale zvyšuje obranu o 5.' },
    stat: 'defense',
    bonus: 5,
    cost: 100
  },
  {
    id: 'rune-of-vitality',
    name: { en: 'Rune of Vitality', cs: 'Rúna vitality' },
    description: { en: 'Permanently increases maximum health by 20.', cs: 'Trvale zvyšuje maximální životy o 20.' },
    stat: 'maxHealth',
    bonus: 20,
    cost: 150
  }
];

export function getRuneDefinition(id: string): RuneDefinition | undefined {
  return runeDefinitions.find((rune) => rune.id === id);
}

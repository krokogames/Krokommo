import type { TitleDefinition } from './types.js';

export const titleDefinitions: TitleDefinition[] = [
  {
    id: 'rookie',
    name: { en: 'Rookie', cs: 'Nováček' },
    description: { en: 'A title for every new gladiator.', cs: 'Titul pro každého nového gladiátora.' },
    requirement: {}
  },
  {
    id: 'arena-veteran',
    name: { en: 'Arena Veteran', cs: 'Arénový veterán' },
    description: { en: 'Win 5 PvP battles.', cs: 'Vyhraj 5 PvP soubojů.' },
    requirement: { pvpWins: 5 }
  },
  {
    id: 'honored-warrior',
    name: { en: 'Honored Warrior', cs: 'Vážený válečník' },
    description: { en: 'Earn 100 honor.', cs: 'Získej 100 cti.' },
    requirement: { honor: 100 }
  },
  {
    id: 'boss-slayer',
    name: { en: 'Boss Slayer', cs: 'Lovci bossů' },
    description: { en: 'Defeat 3 bosses.', cs: 'Poraž 3 bossy.' },
    requirement: { bossWins: 3 }
  },
  {
    id: 'dungeon-explorer',
    name: { en: 'Dungeon Explorer', cs: 'Průzkumník dungeonů' },
    description: { en: 'Claim rewards from 3 dungeons.', cs: 'Vyzvedni odměny ze 3 dungeonů.' },
    requirement: { dungeons: 3 }
  },
  {
    id: 'guild-founder',
    name: { en: 'Guild Founder', cs: 'Zakladatel gildie' },
    description: { en: 'Create or join a guild.', cs: 'Vytvoř nebo vstup do gildie.' },
    requirement: { requireGuild: true }
  }
];

export function getTitleDefinition(id: string): TitleDefinition | undefined {
  return titleDefinitions.find((title) => title.id === id);
}

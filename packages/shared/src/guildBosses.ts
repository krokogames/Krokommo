import type { GuildBossDefinition } from './types.js';

export const guildBossDefinitions: GuildBossDefinition[] = [
  {
    id: 'guild-sand-wyrm',
    name: { en: 'Guild Sand Wyrm', cs: 'Gildovní Pískový drak' },
    description: { en: 'Weaken this shared guardian together as a guild.', cs: 'Oslabte společného strážce jako gilda.' },
    level: 4,
    maxHp: 240,
    attack: 22,
    defense: 8,
    rewardGold: 200,
    rewardXp: 120,
    rewardHonor: 15
  },
  {
    id: 'guild-crown-golem',
    name: { en: 'Guild Crown Golem', cs: 'Gildovní Golem koruny' },
    description: { en: 'A powerful guild encounter with greater rewards.', cs: 'Mocný gildovní souboj s většími odměnami.' },
    level: 7,
    maxHp: 420,
    attack: 32,
    defense: 14,
    rewardGold: 400,
    rewardXp: 220,
    rewardHonor: 30
  }
];

export function getGuildBossDefinition(id: string): GuildBossDefinition | undefined {
  return guildBossDefinitions.find((boss) => boss.id === id);
}

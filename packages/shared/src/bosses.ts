import type { BossDefinition } from './types.js';

export const bossDefinitions: BossDefinition[] = [
  {
    id: 'sand-wyrm',
    name: { en: 'Sand Wyrm', cs: 'Pískový drak' },
    description: { en: 'A powerful creature hiding beneath the arena sand.', cs: 'Mocná bytost ukrytá pod arénovým pískem.' },
    level: 3,
    rewardGold: 150,
    rewardXp: 100,
    rewardHonor: 10
  },
  {
    id: 'crown-golem',
    name: { en: 'Crown Golem', cs: 'Golem koruny' },
    description: { en: 'An ancient guardian empowered by the shattered crown.', cs: 'Starobylý strážce posílený rozbitou korunou.' },
    level: 6,
    rewardGold: 300,
    rewardXp: 200,
    rewardHonor: 20
  }
];

export function getBossDefinition(id: string): BossDefinition | undefined {
  return bossDefinitions.find((boss) => boss.id === id);
}

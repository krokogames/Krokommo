import type { AchievementDefinition, RankDefinition } from './types.js';

export const achievementDefinitions: AchievementDefinition[] = [
  {
    id: 'level-two',
    name: { en: 'Rising Gladiator', cs: 'Vzestupný gladiátor' },
    description: { en: 'Reach level 2.', cs: 'Dosaž 2. úrovně.' },
    requiredLevel: 2,
    requiredGold: 0,
    requiredHonor: 0,
    requiredStoryChapter: 0,
    requireGuild: false,
    rewardGold: 50,
    rewardXp: 25,
    rewardHonor: 0
  },
  {
    id: 'honor-seeker',
    name: { en: 'Honor Seeker', cs: 'Hledač cti' },
    description: { en: 'Earn 25 honor.', cs: 'Získej 25 cti.' },
    requiredLevel: 1,
    requiredGold: 0,
    requiredHonor: 25,
    requiredStoryChapter: 0,
    requireGuild: false,
    rewardGold: 100,
    rewardXp: 50,
    rewardHonor: 5
  },
  {
    id: 'treasure-hunter',
    name: { en: 'Treasure Hunter', cs: 'Lovci pokladů' },
    description: { en: 'Hold 500 gold.', cs: 'Vlastni 500 zlata.' },
    requiredLevel: 1,
    requiredGold: 500,
    requiredHonor: 0,
    requiredStoryChapter: 0,
    requireGuild: false,
    rewardGold: 0,
    rewardXp: 100,
    rewardHonor: 0
  },
  {
    id: 'storyteller',
    name: { en: 'Story Teller', cs: 'Vypravěč příběhů' },
    description: { en: 'Complete the first story chapter.', cs: 'Dokonči první kapitolu příběhu.' },
    requiredLevel: 1,
    requiredGold: 0,
    requiredHonor: 0,
    requiredStoryChapter: 1,
    requireGuild: false,
    rewardGold: 150,
    rewardXp: 75,
    rewardHonor: 0
  },
  {
    id: 'guild-member',
    name: { en: 'Guild Member', cs: 'Člen gildie' },
    description: { en: 'Join a guild.', cs: 'Vstup do gildie.' },
    requiredLevel: 1,
    requiredGold: 0,
    requiredHonor: 0,
    requiredStoryChapter: 0,
    requireGuild: true,
    rewardGold: 0,
    rewardXp: 50,
    rewardHonor: 10
  }
];

export const rankDefinitions: RankDefinition[] = [
  { id: 'recruit', name: { en: 'Recruit', cs: 'Nováček' }, minLevel: 1, minHonor: 0 },
  { id: 'veteran', name: { en: 'Veteran', cs: 'Veterán' }, minLevel: 5, minHonor: 25 },
  { id: 'champion', name: { en: 'Champion', cs: 'Šampion' }, minLevel: 10, minHonor: 75 },
  { id: 'legend', name: { en: 'Legend', cs: 'Legenda' }, minLevel: 15, minHonor: 150 }
];

export function getRankForPlayer(player: { level: number; honor: number }): RankDefinition {
  return [...rankDefinitions].reverse().find((rank) => player.level >= rank.minLevel && player.honor >= rank.minHonor)
    ?? rankDefinitions[0];
}

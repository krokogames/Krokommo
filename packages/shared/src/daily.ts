import type { DailyTaskDefinition } from './types.js';

export const dailyTaskDefinitions: DailyTaskDefinition[] = [
  {
    id: 'arena-victory',
    type: 'battle',
    name: { en: 'Arena Victory', cs: 'Vítězství v aréně' },
    description: { en: 'Win one arena battle today.', cs: 'Dnes vyhraj jeden arénový souboj.' },
    required: 1,
    rewardGold: 50,
    rewardXp: 25,
    rewardHonor: 0
  },
  {
    id: 'master-crafter',
    type: 'craft',
    name: { en: 'Master Crafter', cs: 'Mistr řemesla' },
    description: { en: 'Craft or upgrade one item today.', cs: 'Dnes vytvoř nebo vylepši jeden předmět.' },
    required: 1,
    rewardGold: 75,
    rewardXp: 50,
    rewardHonor: 0
  },
  {
    id: 'mission-complete',
    type: 'mission',
    name: { en: 'Mission Complete', cs: 'Mise dokončena' },
    description: { en: 'Complete one mission today.', cs: 'Dnes dokonči jednu misi.' },
    required: 1,
    rewardGold: 100,
    rewardXp: 75,
    rewardHonor: 5
  }
];

export const dailyLoginReward = { gold: 25, xp: 10 } as const;

export function getDailyTaskDefinition(id: string): DailyTaskDefinition | undefined {
  return dailyTaskDefinitions.find((task) => task.id === id);
}

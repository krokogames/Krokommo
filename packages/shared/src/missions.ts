import type { MissionTemplate } from './types.js';

export const missionTemplates: MissionTemplate[] = [
  {
    id: 'arena-scout',
    title: { en: 'Scout the Tunnels', cs: 'Prozkoumej tunely' },
    description: { en: 'Explore the tunnels beneath the arena and report back.', cs: 'Prozkoumej tunely pod arénou a vrať se se zprávou.' },
    durationMinutes: 10,
    rewardXp: 80,
    rewardGold: 35,
    rewardHonor: 5
  },
  {
    id: 'guild-oath',
    title: { en: 'Swear the Guild Oath', cs: 'Slož gildianskou přísahu' },
    description: { en: 'Complete the old rituals required by the guild.', cs: 'Dokonči staré rituály vyžadované gildií.' },
    durationMinutes: 20,
    rewardXp: 120,
    rewardGold: 50,
    rewardHonor: 10
  },
  {
    id: 'crown-trail',
    title: { en: 'Trace the Crown', cs: 'Stopa koruny' },
    description: { en: 'Follow the trail of the shattered crown.', cs: 'Sleduj stopu rozbité koruny.' },
    durationMinutes: 30,
    rewardXp: 180,
    rewardGold: 75,
    rewardHonor: 15
  }
];

export function getMissionTemplate(id: string): MissionTemplate | undefined {
  return missionTemplates.find((template) => template.id === id);
}

import type { WorldEventDefinition, WorldEventPeriod } from './types.js';

const dayMilliseconds = 24 * 60 * 60 * 1000;

export const worldEventDefinitions: WorldEventDefinition[] = [
  {
    id: 'world-ash-beast',
    name: { en: 'Ash Beast', cs: 'Popelavá bestie' },
    description: { en: 'A world boss rises from the arena ashes.', cs: 'Světový boss vystupuje z arénového popela.' },
    bossId: 'sand-wyrm',
    targetDamage: 300,
    rewardGold: 250,
    rewardXp: 120,
    rewardHonor: 15
  },
  {
    id: 'world-crown-warden',
    name: { en: 'Crown Warden', cs: 'Strážce koruny' },
    description: { en: 'Defeat the guardian of the shattered crown.', cs: 'Poraž strážce, který chrání rozbitou korunu.' },
    bossId: 'crown-golem',
    targetDamage: 500,
    rewardGold: 400,
    rewardXp: 200,
    rewardHonor: 25
  },
  {
    id: 'world-hollow-sentinel',
    name: { en: 'Hollow Sentinel', cs: 'Prázdný strážce' },
    description: { en: 'The Hollow King sends his strongest sentinel.', cs: 'Král Prázdna posílá svého nejsilnějšího strážce.' },
    bossId: 'crown-golem',
    targetDamage: 700,
    rewardGold: 600,
    rewardXp: 300,
    rewardHonor: 40
  }
];

export function getWorldEventPeriod(date: Date): WorldEventPeriod {
  const startsAt = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const endsAt = new Date(startsAt.getTime() + dayMilliseconds);
  return {
    id: `world-${startsAt.toISOString().slice(0, 10)}`,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString()
  };
}

export function getCurrentWorldEvent(date: Date): { period: WorldEventPeriod; definition: WorldEventDefinition } {
  const period = getWorldEventPeriod(date);
  const dayNumber = Math.floor(new Date(period.startsAt).getTime() / dayMilliseconds);
  const index = ((dayNumber % worldEventDefinitions.length) + worldEventDefinitions.length) % worldEventDefinitions.length;
  return { period, definition: worldEventDefinitions[index] };
}

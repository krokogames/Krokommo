import type { SeasonPeriod, SeasonReward } from './types.js';

export const seasonRewards: SeasonReward[] = [
  { rank: 1, gold: 500, xp: 300, honor: 50 },
  { rank: 2, gold: 300, xp: 200, honor: 30 },
  { rank: 3, gold: 150, xp: 100, honor: 15 }
];

export function getSeasonPeriod(date: Date): SeasonPeriod {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - daysSinceMonday);
  const startsAt = new Date(day);
  const endsAt = new Date(startsAt);
  endsAt.setUTCDate(endsAt.getUTCDate() + 7);
  return {
    id: `season-${startsAt.toISOString().slice(0, 10)}`,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString()
  };
}

export function getSeasonReward(rank: number): SeasonReward | undefined {
  return seasonRewards.find((reward) => reward.rank === rank);
}

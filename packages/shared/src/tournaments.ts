import type { TournamentDefinition } from './types.js';

export const tournamentDefinitions: TournamentDefinition[] = [
  {
    id: 'aurelia-cup',
    name: { en: 'Aurelia Cup', cs: 'Aurelin pohár' },
    description: {
      en: 'Win three arena rounds to claim the Aurelia Cup rewards.',
      cs: 'Vyhraj tři kola arény a získej odměny Aurelinho poháru.'
    },
    rounds: 3,
    rewardGold: 250,
    rewardXp: 200,
    rewardHonor: 25
  }
];

export function getTournamentDefinition(id: string): TournamentDefinition | null {
  return tournamentDefinitions.find((tournament) => tournament.id === id) ?? null;
}

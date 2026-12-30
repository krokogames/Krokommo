import type { Locale } from './types.js';

export interface TavernTemplate {
  id: string;
  title: Record<Locale, string>;
  description: Record<Locale, string>;
  difficulty: number;
  baseXp: number;
  baseGold: number;
}

export const tavernTemplates: TavernTemplate[] = [
  {
    id: 'rat-cellar',
    title: { en: 'Rats in the Cellar', cs: 'Krysy ve sklepě' },
    description: {
      en: 'Clear the rats from the tavern cellar.',
      cs: 'Vyčisti sklep hospody od krys.'
    },
    difficulty: 1,
    baseXp: 20,
    baseGold: 10
  },
  {
    id: 'stray-cart',
    title: { en: 'The Stray Cart', cs: 'Zabloudilý vůz' },
    description: {
      en: 'Find the missing merchant cart on the road.',
      cs: 'Najdi chybějící vozík kupce na cestě.'
    },
    difficulty: 1,
    baseXp: 25,
    baseGold: 12
  },
  {
    id: 'drunk-fight',
    title: { en: 'Bar Fight', cs: 'Hospoda v rvačce' },
    description: {
      en: 'Calm down two drunk gladiators before they fight.',
      cs: 'Uklidni dva opilé gladiátory dřív, než se poperou.'
    },
    difficulty: 2,
    baseXp: 40,
    baseGold: 20
  },
  {
    id: 'lost-lion',
    title: { en: 'The Lost Lion', cs: 'Ztracený lev' },
    description: {
      en: 'Find a lion cub that escaped into the tunnels.',
      cs: 'Najdi lvíče, které uprchlo do tunelů.'
    },
    difficulty: 2,
    baseXp: 45,
    baseGold: 22
  },
  {
    id: 'serpent-eggs',
    title: { en: 'Serpent Eggs', cs: 'Hadí vejce' },
    description: {
      en: 'Collect serpent eggs from the lower arena.',
      cs: 'Seber hadí vejce v dolní aréně.'
    },
    difficulty: 3,
    baseXp: 70,
    baseGold: 35
  },
  {
    id: 'hollow-shadow',
    title: { en: 'Hollow Shadow', cs: 'Polý stín' },
    description: {
      en: 'Investigate a shadow moving beneath the arena.',
      cs: 'Prozkoumej stín, který se pohybuje pod arénou.'
    },
    difficulty: 3,
    baseXp: 80,
    baseGold: 40
  }
];

export function getTavernTemplate(templateId: string): TavernTemplate | undefined {
  return tavernTemplates.find((template) => template.id === templateId);
}

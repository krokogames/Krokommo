import type { CraftingRecipe } from './types.js';

export const craftingRecipes: CraftingRecipe[] = [
  {
    id: 'craft-iron-sword',
    kind: 'craft',
    name: { en: 'Forge Iron Sword', cs: 'Vykuj železný meč' },
    description: { en: 'Forge a reliable sword from arena steel.', cs: 'Vykuj spolehlivý meč z arénové oceli.' },
    resultItemId: 'iron-sword',
    goldCost: 120
  },
  {
    id: 'craft-chain-armor',
    kind: 'craft',
    name: { en: 'Forge Chain Armor', cs: 'Vykuj řetízkové brnění' },
    description: { en: 'Forge heavy protection for arena veterans.', cs: 'Vykuj těžkou ochranu pro arénové veterány.' },
    resultItemId: 'chain-armor',
    goldCost: 150
  },
  {
    id: 'craft-iron-helmet',
    kind: 'craft',
    name: { en: 'Forge Iron Helmet', cs: 'Vykuj železnou helmu' },
    description: { en: 'Forge sturdy protection for your head.', cs: 'Vykuj pevnou ochranu pro tvoji hlavu.' },
    resultItemId: 'iron-helmet',
    goldCost: 90
  },
  {
    id: 'upgrade-rusty-sword',
    kind: 'upgrade',
    name: { en: 'Upgrade Rusty Sword', cs: 'Vylepši zrezivělý meč' },
    description: { en: 'Replace a rusty blade with an iron sword.', cs: 'Vyměň zrezivělou čepel za železný meč.' },
    resultItemId: 'iron-sword',
    requiredItemId: 'rusty-sword',
    goldCost: 80
  },
  {
    id: 'upgrade-iron-sword',
    kind: 'upgrade',
    name: { en: 'Upgrade Iron Sword', cs: 'Vylepši železný meč' },
    description: { en: 'Forge an iron sword into a gladiator blade.', cs: 'Vykuj železný meč v gladiátorskou čepel.' },
    resultItemId: 'gladiator-blade',
    requiredItemId: 'iron-sword',
    goldCost: 180
  },
  {
    id: 'upgrade-leather-armor',
    kind: 'upgrade',
    name: { en: 'Upgrade Leather Armor', cs: 'Vylepši kožené brnění' },
    description: { en: 'Replace leather armor with chain armor.', cs: 'Vyměň kožené brnění za řetízkové.' },
    resultItemId: 'chain-armor',
    requiredItemId: 'leather-armor',
    goldCost: 100
  },
  {
    id: 'upgrade-chain-armor',
    kind: 'upgrade',
    name: { en: 'Upgrade Chain Armor', cs: 'Vylepši řetízkové brnění' },
    description: { en: 'Replace chain armor with full plate armor.', cs: 'Vyměň řetízkové brnění za plné plátové.' },
    resultItemId: 'plate-armor',
    requiredItemId: 'chain-armor',
    goldCost: 220
  },
  {
    id: 'upgrade-leather-hood',
    kind: 'upgrade',
    name: { en: 'Upgrade Leather Hood', cs: 'Vylepši koženou kuklu' },
    description: { en: 'Replace a leather hood with an iron helmet.', cs: 'Vyměň koženou kuklu za železnou helmu.' },
    resultItemId: 'iron-helmet',
    requiredItemId: 'leather-hood',
    goldCost: 60
  }
];

export function getCraftingRecipe(id: string): CraftingRecipe | undefined {
  return craftingRecipes.find((recipe) => recipe.id === id);
}

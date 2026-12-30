import type { InventoryItem, ItemDefinition } from './types.js';

export const shopItems: ItemDefinition[] = [
  {
    id: 'rusty-sword',
    slot: 'weapon',
    rarity: 'common',
    name: { en: 'Rusty Sword', cs: 'Zrezivělý meč' },
    description: {
      en: 'A basic blade from the arena stores.',
      cs: 'Základní čepel z arénového obchodu.'
    },
    icon: '🗡️',
    price: 40,
    attackBonus: 3,
    defenseBonus: 0,
    maxHealthBonus: 0
  },
  {
    id: 'iron-sword',
    slot: 'weapon',
    rarity: 'rare',
    name: { en: 'Iron Sword', cs: 'Železný meč' },
    description: {
      en: 'Reliable steel for serious gladiators.',
      cs: 'Spolehlivá ocel pro opravdové gladiátory.'
    },
    icon: '⚔️',
    price: 120,
    attackBonus: 7,
    defenseBonus: 0,
    maxHealthBonus: 0
  },
  {
    id: 'gladiator-blade',
    slot: 'weapon',
    rarity: 'epic',
    name: { en: 'Gladiator Blade', cs: 'Gladiátorská čepel' },
    description: {
      en: 'Forged for champions of Aurelia.',
      cs: 'Vykována pro šampiony Aurelie.'
    },
    icon: '🗡️',
    price: 300,
    attackBonus: 12,
    defenseBonus: 0,
    maxHealthBonus: 0
  },
  {
    id: 'leather-armor',
    slot: 'armor',
    rarity: 'common',
    name: { en: 'Leather Armor', cs: 'Kožené brnění' },
    description: {
      en: 'Light protection for the arena sand.',
      cs: 'Lehká ochrana do arénového písku.'
    },
    icon: '🛡️',
    price: 50,
    attackBonus: 0,
    defenseBonus: 3,
    maxHealthBonus: 10
  },
  {
    id: 'chain-armor',
    slot: 'armor',
    rarity: 'rare',
    name: { en: 'Chain Armor', cs: 'Řetízkové brnění' },
    description: {
      en: 'Heavy armor worn by arena veterans.',
      cs: 'Těžké brnění zkušených arénových bojovníků.'
    },
    icon: '🛡️',
    price: 150,
    attackBonus: 0,
    defenseBonus: 7,
    maxHealthBonus: 20
  },
  {
    id: 'lucky-amulet',
    slot: 'trinket',
    rarity: 'epic',
    name: { en: 'Lucky Amulet', cs: 'Šťastný amulet' },
    description: {
      en: 'A mysterious charm from the tunnels below.',
      cs: 'Záhadný talisman z tunelů pod arénou.'
    },
    icon: '📿',
    price: 200,
    attackBonus: 2,
    defenseBonus: 2,
    maxHealthBonus: 15
  }
];

export function getShopItem(itemId: string): ItemDefinition | undefined {
  return shopItems.find((item) => item.id === itemId);
}

export function getEquippedItems(inventory: InventoryItem[]): ItemDefinition[] {
  return inventory
    .filter((inventoryItem) => inventoryItem.equipped)
    .map((inventoryItem) => getShopItem(inventoryItem.itemId))
    .filter((item): item is ItemDefinition => Boolean(item));
}

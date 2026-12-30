import type { InventoryItem, ItemDefinition } from './types.js';

export const shopItems: ItemDefinition[] = [
  {
    id: 'rusty-sword',
    slot: 'weapon',
    rarity: 'common',
    name: { en: 'Rusty Sword', cs: 'Zrezivělý meč' },
    description: { en: 'A basic blade from the arena stores.', cs: 'Základní čepel z arénového obchodu.' },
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
    description: { en: 'Reliable steel for serious gladiators.', cs: 'Spolehlivá ocel pro opravdové gladiátory.' },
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
    description: { en: 'Forged for champions of Aurelia.', cs: 'Vykována pro šampiony Aurelie.' },
    icon: '🗡️',
    price: 300,
    attackBonus: 12,
    defenseBonus: 0,
    maxHealthBonus: 0
  },
  {
    id: 'obsidian-blade',
    slot: 'weapon',
    rarity: 'epic',
    name: { en: 'Obsidian Blade', cs: 'Čepel z obsidiánu' },
    description: { en: 'A dark blade cut from volcanic stone.', cs: 'Tmavá čepel z vulkanického kamene.' },
    icon: '🗡️',
    price: 450,
    attackBonus: 16,
    defenseBonus: 0,
    maxHealthBonus: 0
  },
  {
    id: 'leather-armor',
    slot: 'armor',
    rarity: 'common',
    name: { en: 'Leather Armor', cs: 'Kožené brnění' },
    description: { en: 'Light protection for the arena sand.', cs: 'Lehká ochrana do arénového písku.' },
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
    description: { en: 'Heavy armor worn by arena veterans.', cs: 'Těžké brnění zkušených arénových bojovníků.' },
    icon: '🛡️',
    price: 150,
    attackBonus: 0,
    defenseBonus: 7,
    maxHealthBonus: 20
  },
  {
    id: 'plate-armor',
    slot: 'armor',
    rarity: 'epic',
    name: { en: 'Plate Armor', cs: 'Plechové brnění' },
    description: { en: 'Full plate armor for a champion.', cs: 'Kompletní plátové brnění pro šampiona.' },
    icon: '🛡️',
    price: 280,
    attackBonus: 0,
    defenseBonus: 12,
    maxHealthBonus: 30
  },
  {
    id: 'leather-hood',
    slot: 'helmet',
    rarity: 'common',
    name: { en: 'Leather Hood', cs: 'Kožená kukla' },
    description: { en: 'Simple protection for the head.', cs: 'Jednoduchá ochrana hlavy.' },
    icon: '⛑️',
    price: 30,
    attackBonus: 0,
    defenseBonus: 2,
    maxHealthBonus: 5
  },
  {
    id: 'iron-helmet',
    slot: 'helmet',
    rarity: 'rare',
    name: { en: 'Iron Helmet', cs: 'Železná helma' },
    description: { en: 'Sturdy iron protection.', cs: 'Pevná ochrana ze železa.' },
    icon: '⛑️',
    price: 90,
    attackBonus: 0,
    defenseBonus: 5,
    maxHealthBonus: 10
  },
  {
    id: 'gladiator-helm',
    slot: 'helmet',
    rarity: 'epic',
    name: { en: 'Gladiator Helm', cs: 'Gladiátorská helma' },
    description: { en: 'A helm fit for an arena champion.', cs: 'Helma hodná arénového šampiona.' },
    icon: '⛑️',
    price: 180,
    attackBonus: 0,
    defenseBonus: 8,
    maxHealthBonus: 15
  },
  {
    id: 'dragon-helm',
    slot: 'helmet',
    rarity: 'epic',
    name: { en: 'Dragon Helm', cs: 'Dračí helma' },
    description: { en: 'A fearsome helm with dragon horns.', cs: 'Děsivá helma s dračími rohy.' },
    icon: '🐉',
    price: 350,
    attackBonus: 0,
    defenseBonus: 12,
    maxHealthBonus: 25
  },
  {
    id: 'leather-gloves',
    slot: 'gloves',
    rarity: 'common',
    name: { en: 'Leather Gloves', cs: 'Kožené rukavice' },
    description: { en: 'Basic grip and hand protection.', cs: 'Základní úchop a ochrana rukou.' },
    icon: '🧤',
    price: 25,
    attackBonus: 1,
    defenseBonus: 1,
    maxHealthBonus: 0
  },
  {
    id: 'iron-gauntlets',
    slot: 'gloves',
    rarity: 'rare',
    name: { en: 'Iron Gauntlets', cs: 'Železné náramky' },
    description: { en: 'Reinforced gloves for heavy blows.', cs: 'Vyztužené rukavice pro těžké údery.' },
    icon: '🧤',
    price: 80,
    attackBonus: 3,
    defenseBonus: 3,
    maxHealthBonus: 0
  },
  {
    id: 'gladiator-gloves',
    slot: 'gloves',
    rarity: 'epic',
    name: { en: 'Gladiator Gloves', cs: 'Gladiátorské rukavice' },
    description: { en: 'Gloves worn by famous fighters.', cs: 'Rukavice známých bojovníků.' },
    icon: '🧤',
    price: 170,
    attackBonus: 5,
    defenseBonus: 5,
    maxHealthBonus: 0
  },
  {
    id: 'leather-belt',
    slot: 'belt',
    rarity: 'common',
    name: { en: 'Leather Belt', cs: 'Kožený opasek' },
    description: { en: 'A simple belt for the arena.', cs: 'Jednoduchý opasek do arény.' },
    icon: '🪢',
    price: 20,
    attackBonus: 0,
    defenseBonus: 1,
    maxHealthBonus: 5
  },
  {
    id: 'iron-belt',
    slot: 'belt',
    rarity: 'rare',
    name: { en: 'Iron Belt', cs: 'Železný opasek' },
    description: { en: 'A reinforced belt with iron plates.', cs: 'Vyztužený opasek s železnými pláty.' },
    icon: '🪢',
    price: 70,
    attackBonus: 0,
    defenseBonus: 3,
    maxHealthBonus: 10
  },
  {
    id: 'champion-belt',
    slot: 'belt',
    rarity: 'epic',
    name: { en: 'Champion Belt', cs: 'Šampionský opasek' },
    description: { en: 'A belt awarded to arena champions.', cs: 'Opasek udělovaný arénovým šampionům.' },
    icon: '🏅',
    price: 160,
    attackBonus: 0,
    defenseBonus: 5,
    maxHealthBonus: 15
  },
  {
    id: 'leather-boots',
    slot: 'boots',
    rarity: 'common',
    name: { en: 'Leather Boots', cs: 'Kožené boty' },
    description: { en: 'Durable boots for running through sand.', cs: 'Odolné boty pro běh po písku.' },
    icon: '🥾',
    price: 25,
    attackBonus: 0,
    defenseBonus: 1,
    maxHealthBonus: 5
  },
  {
    id: 'iron-boots',
    slot: 'boots',
    rarity: 'rare',
    name: { en: 'Iron Boots', cs: 'Železné boty' },
    description: { en: 'Heavy boots with iron reinforcement.', cs: 'Těžké boty se železnou výztuží.' },
    icon: '🥾',
    price: 75,
    attackBonus: 0,
    defenseBonus: 3,
    maxHealthBonus: 10
  },
  {
    id: 'gladiator-boots',
    slot: 'boots',
    rarity: 'epic',
    name: { en: 'Gladiator Boots', cs: 'Gladiátorské boty' },
    description: { en: 'Boots built for the arena floor.', cs: 'Boty postavené pro arénovou podlahu.' },
    icon: '🥾',
    price: 150,
    attackBonus: 0,
    defenseBonus: 5,
    maxHealthBonus: 15
  },
  {
    id: 'lucky-amulet',
    slot: 'trinket',
    rarity: 'epic',
    name: { en: 'Lucky Amulet', cs: 'Šťastný amulet' },
    description: { en: 'A mysterious charm from the tunnels below.', cs: 'Záhadný talisman z tunelů pod arénou.' },
    icon: '📿',
    price: 200,
    attackBonus: 2,
    defenseBonus: 2,
    maxHealthBonus: 15
  },
  {
    id: 'serpent-ring',
    slot: 'trinket',
    rarity: 'epic',
    name: { en: 'Serpent Ring', cs: 'Hadí prsten' },
    description: { en: 'A ring humming with serpent magic.', cs: 'Prsten vibrující hadí magií.' },
    icon: '💍',
    price: 220,
    attackBonus: 3,
    defenseBonus: 3,
    maxHealthBonus: 10
  }
];

export function getShopItem(itemId: string): ItemDefinition | undefined {
  return shopItems.find((item) => item.id === itemId);
}

export function getEquippedItems(inventory: InventoryItem[], items: ItemDefinition[] = shopItems): ItemDefinition[] {
  return inventory
    .filter((inventoryItem) => inventoryItem.equipped)
    .map((inventoryItem) => items.find((item) => item.id === inventoryItem.itemId))
    .filter((item): item is ItemDefinition => Boolean(item));
}

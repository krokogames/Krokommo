import type { DungeonDefinition } from './types.js';

export const dungeonDefinitions: DungeonDefinition[] = [
  {
    id: 'sunken-catacombs',
    name: { en: 'Sunken Catacombs', cs: 'Zaplavené katakomby' },
    description: { en: 'Explore flooded tunnels and defeat the Sand Wyrm.', cs: 'Prozkoumej zaplavené tunely a poraz Pískového draka.' },
    requiredLevel: 1,
    durationMinutes: 10,
    bossId: 'sand-wyrm',
    rewardGold: 120,
    rewardXp: 80,
    rewardHonor: 8,
    itemRewardId: 'iron-sword'
  },
  {
    id: 'crown-vault',
    name: { en: 'Crown Vault', cs: 'Trezor koruny' },
    description: { en: 'Break into the vault guarded by the Crown Golem.', cs: 'Vnikni do trezoru střeženého Golemem koruny.' },
    requiredLevel: 3,
    durationMinutes: 20,
    bossId: 'crown-golem',
    rewardGold: 250,
    rewardXp: 160,
    rewardHonor: 15,
    itemRewardId: 'gladiator-helm'
  },
  {
    id: 'obsidian-depths',
    name: { en: 'Obsidian Depths', cs: 'Hlubiny z obsidiánu' },
    description: { en: 'Descend into volcanic tunnels for powerful loot.', cs: 'Sestoup do vulkanických tunelů pro mocný loot.' },
    requiredLevel: 5,
    durationMinutes: 30,
    bossId: 'crown-golem',
    rewardGold: 400,
    rewardXp: 240,
    rewardHonor: 25,
    itemRewardId: 'obsidian-blade'
  }
];

export function getDungeonDefinition(id: string): DungeonDefinition | undefined {
  return dungeonDefinitions.find((dungeon) => dungeon.id === id);
}

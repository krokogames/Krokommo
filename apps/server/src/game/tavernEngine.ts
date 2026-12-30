import { randomUUID } from 'node:crypto';
import { shopItems, tavernTemplates, type TavernQuest } from '@krokommo/shared';

function pickIndex(length: number, random: () => number): number {
  return Math.min(length - 1, Math.floor(random() * length));
}

export function generateTavernQuest(random: () => number): TavernQuest {
  const template = tavernTemplates[pickIndex(tavernTemplates.length, random)];
  const rewardXp = template.baseXp + Math.floor(random() * 21);
  const rewardGold = template.baseGold + Math.floor(random() * 11);
  const itemRewardId = random() < 0.25
    ? shopItems[pickIndex(shopItems.length, random)]?.id ?? null
    : null;
  return {
    id: randomUUID(),
    templateId: template.id,
    difficulty: template.difficulty,
    rewardXp,
    rewardGold,
    itemRewardId
  };
}

export function generateTavernQuests(random: () => number, count = 3): TavernQuest[] {
  return Array.from({ length: count }, () => generateTavernQuest(random));
}

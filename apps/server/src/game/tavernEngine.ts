import { randomUUID } from 'node:crypto';
import { shopItems, tavernTemplates, type ItemDefinition, type TavernQuest } from '@krokommo/shared';

function pickIndex(length: number, random: () => number): number {
  return Math.min(length - 1, Math.floor(random() * length));
}

export function generateTavernQuest(
  random: () => number,
  items: ItemDefinition[] = shopItems,
  durationRange: { min: number; max: number } = { min: 5, max: 30 }
): TavernQuest {
  const template = tavernTemplates[pickIndex(tavernTemplates.length, random)];
  const rewardXp = template.baseXp + Math.floor(random() * 21);
  const rewardGold = template.baseGold + Math.floor(random() * 11);
  const itemRewardId = random() < 0.25
    ? items[pickIndex(items.length, random)]?.id ?? null
    : null;
  return {
    id: randomUUID(),
    templateId: template.id,
    difficulty: template.difficulty,
    durationMinutes: durationRange.min + Math.floor(random() * (Math.max(durationRange.min, durationRange.max) - durationRange.min + 1)),
    startedAt: null,
    finishesAt: null,
    rewardXp,
    rewardGold,
    itemRewardId
  };
}

export function generateTavernQuests(
  random: () => number,
  items: ItemDefinition[] = shopItems,
  count = 3,
  durationRange: { min: number; max: number } = { min: 5, max: 30 }
): TavernQuest[] {
  return Array.from({ length: count }, () => generateTavernQuest(random, items, durationRange));
}

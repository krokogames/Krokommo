import { shopItems, type ItemDefinition } from '@krokommo/shared';

export function generateShopRotation(random: () => number, items: ItemDefinition[] = shopItems, count = 8): string[] {
  const pool = [...items];
  const selected: string[] = [];
  while (selected.length < count && pool.length > 0) {
    const index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
    const [item] = pool.splice(index, 1);
    if (item) {
      selected.push(item.id);
    }
  }
  return selected;
}

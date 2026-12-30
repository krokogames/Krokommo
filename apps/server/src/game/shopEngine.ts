import { shopItems } from '@krokommo/shared';

export function generateShopRotation(random: () => number, count = 8): string[] {
  const pool = [...shopItems];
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

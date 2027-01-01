export const trainingSkipRubyCost = 5;
export const tavernSkipRubyCost = 3;

export function getItemRubyPrice(item: { price: number; rubyPrice?: number }): number {
  return item.rubyPrice ?? Math.max(1, Math.ceil(item.price / 20));
}

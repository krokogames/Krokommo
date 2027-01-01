export function getGuildTreasuryUpgradeCost(level: number): number {
  return 500 * (level + 1);
}

export function getGuildBossDamageBonus(level: number): number {
  return level * 5;
}

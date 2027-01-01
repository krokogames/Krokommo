import { randomUUID } from 'node:crypto';
import { arenaOpponents, createEmptyPetState } from '@krokommo/shared';
import type { Locale, Player, UpgradeStat } from '@krokommo/shared';

export interface BattleOutcome {
  winnerId: string;
  attackerDamage: number;
  defenderDamage: number;
}

export function createPlayer(userId: string, username: string): Player {
  return {
    id: randomUUID(),
    userId,
    name: username,
    level: 1,
    xp: 0,
    gold: 100,
    rubies: 0,
    honor: 0,
    health: 100,
    maxHealth: 100,
    attack: 10,
    defense: 5,
    guildId: null,
    guildContribution: 0,
    storyChapterIndex: 0,
    bossWins: {},
    pvpWins: 0,
    pvpLosses: 0,
    daily: null,
    dungeonRuns: [],
    pets: createEmptyPetState(),
    season: null,
    worldEvent: null,
    energy: null,
    titleId: null,
    training: null,
    tavernQuests: [],
    missions: [],
    shopRotation: null,
    createdAt: new Date().toISOString()
  };
}

export function createOpponent(player: Player, locale: Locale): Player {
  const opponents = arenaOpponents[locale];
  const template = opponents[Math.min(Math.floor(player.level / 2), opponents.length - 1)];
  const maxHealth = 80 + template.level * 20;
  return {
    id: `ai-${randomUUID()}`,
    userId: 'arena-ai',
    name: template.name,
    level: template.level,
    xp: 0,
    gold: 0,
    rubies: 0,
    honor: 0,
    health: maxHealth,
    maxHealth,
    attack: 8 + template.level * 3,
    defense: 4 + template.level * 2,
    guildId: null,
    guildContribution: 0,
    storyChapterIndex: 0,
    bossWins: {},
    pvpWins: 0,
    pvpLosses: 0,
    daily: null,
    dungeonRuns: [],
    pets: createEmptyPetState(),
    season: null,
    worldEvent: null,
    energy: null,
    titleId: null,
    training: null,
    tavernQuests: [],
    missions: [],
    shopRotation: null,
    createdAt: new Date().toISOString()
  };
}

export function resolveBattle(
  attacker: Player,
  defender: Player,
  random: () => number = Math.random
): BattleOutcome {
  let attackerHealth = attacker.maxHealth;
  let defenderHealth = defender.maxHealth;
  let attackerDamage = 0;
  let defenderDamage = 0;

  for (let round = 0; round < 20 && attackerHealth > 0 && defenderHealth > 0; round += 1) {
    const hit = Math.max(1, attacker.attack + Math.floor(random() * 6) - defender.defense);
    defenderHealth -= hit;
    attackerDamage += hit;
    if (defenderHealth <= 0) {
      break;
    }
    const counter = Math.max(1, defender.attack + Math.floor(random() * 6) - attacker.defense);
    attackerHealth -= counter;
    defenderDamage += counter;
  }

  const winnerId = defenderHealth <= 0 && attackerHealth > 0
    ? attacker.id
    : attackerHealth <= 0 && defenderHealth > 0
      ? defender.id
      : attackerDamage >= defenderDamage
        ? attacker.id
        : defender.id;

  return { winnerId, attackerDamage, defenderDamage };
}

export function applyLevelUps(player: Player): Player {
  let updated = { ...player };
  while (updated.xp >= updated.level * 100) {
    updated.xp -= updated.level * 100;
    updated.level += 1;
    updated.maxHealth += 10;
    updated.attack += 1;
    updated.defense += 1;
    updated.health = updated.maxHealth;
  }
  return updated;
}

export function trainPlayer(player: Player): { player: Player; xpGain: number } {
  const xpGain = 15 + player.level * 2;
  return {
    player: applyLevelUps({ ...player, xp: player.xp + xpGain }),
    xpGain
  };
}

export function upgradeCost(player: Player, stat: UpgradeStat): number {
  const current = stat === 'maxHealth' ? player.maxHealth : player[stat];
  return 40 + current * 5;
}

export function applyUpgrade(player: Player, stat: UpgradeStat): Player {
  const cost = upgradeCost(player, stat);
  if (player.gold < cost) {
    throw new Error('Not enough gold.');
  }
  if (stat === 'maxHealth') {
    return { ...player, gold: player.gold - cost, maxHealth: player.maxHealth + 10, health: player.health + 10 };
  }
  return { ...player, gold: player.gold - cost, [stat]: player[stat] + 1 };
}

export function battleRewards(attacker: Player, defender: Player, won: boolean) {
  return {
    gold: won ? 20 + defender.level * 10 : 5,
    xp: won ? 25 + defender.level * 5 : 10,
    honor: won ? 3 + defender.level : 1
  };
}

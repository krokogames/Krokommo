export const locales = ['en', 'cs'] as const;

export type Locale = (typeof locales)[number];

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value);
}

export interface User {
  id: string;
  username: string;
  locale: Locale;
  createdAt: string;
}

export interface Player {
  id: string;
  userId: string;
  name: string;
  level: number;
  xp: number;
  gold: number;
  honor: number;
  health: number;
  maxHealth: number;
  attack: number;
  defense: number;
  guildId: string | null;
  storyChapterIndex: number;
  createdAt: string;
}

export interface Guild {
  id: string;
  name: string;
  tag: string;
  description: string;
  ownerUserId: string;
  createdAt: string;
}

export interface BattleRecord {
  id: string;
  attackerId: string;
  attackerName: string;
  defenderId: string;
  defenderName: string;
  winnerId: string;
  attackerDamage: number;
  defenderDamage: number;
  goldReward: number;
  xpReward: number;
  honorReward: number;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  username: string;
  text: string;
  createdAt: string;
}

export interface GameState {
  player: Player;
  guild: Guild | null;
  recentBattles: BattleRecord[];
}

export interface AuthResponse {
  token: string;
  user: User;
  state: GameState;
}

export type UpgradeStat = 'attack' | 'defense' | 'maxHealth';

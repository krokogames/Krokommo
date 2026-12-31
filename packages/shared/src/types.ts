export const locales = ['en', 'cs'] as const;

export type Locale = (typeof locales)[number];

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value);
}

export interface User {
  id: string;
  username: string;
  locale: Locale;
  isAdmin: boolean;
  createdAt: string;
}

export interface PlayerSummary {
  id: string;
  name: string;
  level: number;
  guildId: string | null;
  pvpWins: number;
  pvpLosses: number;
  honor: number;
}

export interface TrainingSession {
  startedAt: string;
  finishesAt: string;
  rewardXp: number;
  rewardGold: number;
}

export interface TavernQuest {
  id: string;
  templateId: string;
  difficulty: number;
  durationMinutes: number;
  startedAt: string | null;
  finishesAt: string | null;
  rewardXp: number;
  rewardGold: number;
  itemRewardId: string | null;
}

export type TournamentStatus = 'registered' | 'completed' | 'claimed';

export interface TournamentDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  rounds: number;
  rewardGold: number;
  rewardXp: number;
  rewardHonor: number;
}

export interface TournamentEntry {
  tournamentId: string;
  playerId: string;
  currentRound: number;
  status: TournamentStatus;
  registeredAt: string;
  completedAt: string | null;
  claimedAt: string | null;
}

export interface TournamentState {
  definition: TournamentDefinition;
  entry: TournamentEntry | null;
}

export interface CraftingRecipe {
  id: string;
  kind: 'craft' | 'upgrade';
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  resultItemId: string;
  requiredItemId?: string;
  goldCost: number;
}

export type MissionStatus = 'available' | 'active' | 'completed' | 'claimed';

export interface Mission {
  id: string;
  templateId: string;
  status: MissionStatus;
  startedAt: string | null;
  finishedAt: string | null;
  completedAt: string | null;
  claimedAt: string | null;
}

export interface MissionTemplate {
  id: string;
  title: Record<Locale, string>;
  description: Record<Locale, string>;
  durationMinutes: number;
  rewardXp: number;
  rewardGold: number;
  rewardHonor: number;
}

export interface AchievementDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  requiredLevel: number;
  requiredGold: number;
  requiredHonor: number;
  requiredStoryChapter: number;
  requireGuild: boolean;
  rewardGold: number;
  rewardXp: number;
  rewardHonor: number;
}

export interface AchievementState {
  definition: AchievementDefinition;
  completed: boolean;
  claimed: boolean;
}

export interface RankDefinition {
  id: string;
  name: Record<Locale, string>;
  minLevel: number;
  minHonor: number;
}

export interface BossDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  level: number;
  rewardGold: number;
  rewardXp: number;
  rewardHonor: number;
}

export interface BossState {
  definition: BossDefinition;
  wins: number;
}

export type DailyTaskType = 'battle' | 'craft' | 'mission';

export interface DailyTaskDefinition {
  id: string;
  type: DailyTaskType;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  required: number;
  rewardGold: number;
  rewardXp: number;
  rewardHonor: number;
}

export interface DailyState {
  date: string;
  battles: number;
  crafts: number;
  missions: number;
  loginClaimed: boolean;
  claimedTasks: string[];
}

export interface DailyTaskState {
  definition: DailyTaskDefinition;
  progress: number;
  completed: boolean;
  claimed: boolean;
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
  bossWins: Record<string, number>;
  pvpWins: number;
  pvpLosses: number;
  daily: DailyState | null;
  training: TrainingSession | null;
  tavernQuests: TavernQuest[];
  missions: Mission[];
  shopRotation: ShopRotation | null;
  createdAt: string;
}

export interface Guild {
  id: string;
  name: string;
  tag: string;
  description: string;
  ownerUserId: string;
  warsWon: number;
  warsLost: number;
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
  guildId: string | null;
  createdAt: string;
}

export type ItemSlot = 'weapon' | 'armor' | 'helmet' | 'gloves' | 'belt' | 'boots' | 'trinket';

export interface ShopRotation {
  startedAt: string;
  finishesAt: string;
  itemIds: string[];
}
export type ItemRarity = 'common' | 'rare' | 'epic';

export interface ItemDefinition {
  id: string;
  slot: ItemSlot;
  rarity: ItemRarity;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  icon: string;
  price: number;
  attackBonus: number;
  defenseBonus: number;
  maxHealthBonus: number;
}

export interface MarketListing {
  inventoryItemId: string;
  sellerPlayerId: string;
  sellerName: string;
  itemId: string;
}

export interface MarketListingView extends MarketListing {
  price: number;
}

export interface InventoryItem {
  id: string;
  playerId: string;
  itemId: string;
  equipped: boolean;
  marketListed: boolean;
  acquiredAt: string;
}

export interface ShopConfig {
  items: ItemDefinition[];
  rotationHours: number;
  trainingDurationMinutes: number;
  trainingRewardXp: number;
  trainingRewardGold: number;
  tavernQuestCount: number;
  tavernMinDurationMinutes: number;
  tavernMaxDurationMinutes: number;
  arenaEnabled: boolean;
  tavernEnabled: boolean;
  registrationEnabled: boolean;
}

export interface GameState {
  player: Player;
  guild: Guild | null;
  recentBattles: BattleRecord[];
  tournaments: TournamentState[];
  achievements: AchievementState[];
  rank: RankDefinition;
  marketListings: MarketListingView[];
  guilds: Guild[];
  players: PlayerSummary[];
  bosses: BossState[];
  leaderboard: PlayerSummary[];
  dailyTasks: DailyTaskState[];
  dailyLoginClaimed: boolean;
  inventory: InventoryItem[];
  items: ItemDefinition[];
  shopRotationHours: number;
  config: ShopConfig;
}

export interface AuthResponse {
  token: string;
  user: User;
  state: GameState;
}

export type UpgradeStat = 'attack' | 'defense' | 'maxHealth';

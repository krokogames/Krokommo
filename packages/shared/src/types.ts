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
  seasonId: string | null;
  seasonWins: number;
  seasonHonor: number;
  worldEventId: string | null;
  worldEventDamage: number;
  worldEventClaimed: boolean;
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

export interface DungeonDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  requiredLevel: number;
  durationMinutes: number;
  bossId: string;
  rewardGold: number;
  rewardXp: number;
  rewardHonor: number;
  itemRewardId: string | null;
}

export type DungeonRunStatus = 'available' | 'active' | 'completed' | 'failed' | 'claimed';

export interface DungeonRun {
  id: string;
  dungeonId: string;
  status: DungeonRunStatus;
  startedAt: string | null;
  finishedAt: string | null;
  completedAt: string | null;
  claimedAt: string | null;
}

export interface DungeonState {
  definition: DungeonDefinition;
  run: DungeonRun;
}

export interface SeasonPeriod {
  id: string;
  startsAt: string;
  endsAt: string;
}

export interface PlayerSeasonState {
  id: string;
  wins: number;
  honor: number;
  claimedSeasons: string[];
}

export interface SeasonReward {
  rank: number;
  gold: number;
  xp: number;
  honor: number;
}

export interface SeasonLeaderboardEntry extends PlayerSummary {
  rank: number;
}

export interface SeasonState {
  period: SeasonPeriod;
  entry: PlayerSeasonState | null;
  rank: number | null;
  leaderboard: SeasonLeaderboardEntry[];
  reward: SeasonReward | null;
  claimed: boolean;
}

export interface PetDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  icon: string;
  unlockCost: number;
  upgradeCost: number;
  maxLevel: number;
  attackBonus: number;
  defenseBonus: number;
  maxHealthBonus: number;
}

export interface PetBonus {
  attack: number;
  defense: number;
  maxHealth: number;
}

export interface PetState {
  owned: string[];
  equippedId: string | null;
  levels: Record<string, number>;
}

export interface PetView {
  definition: PetDefinition;
  owned: boolean;
  equipped: boolean;
  level: number;
}

export interface GuildBossDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  rewardGold: number;
  rewardXp: number;
  rewardHonor: number;
}

export interface GuildBossState {
  guildId: string;
  bossId: string;
  hp: number;
  maxHp: number;
  encounter: number;
  lastDefeatedAt: string | null;
}

export interface GuildBossView {
  definition: GuildBossDefinition;
  state: GuildBossState | null;
}

export interface WorldEventPeriod {
  id: string;
  startsAt: string;
  endsAt: string;
}

export interface WorldEventDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  bossId: string;
  targetDamage: number;
  rewardGold: number;
  rewardXp: number;
  rewardHonor: number;
}

export interface PlayerWorldEventState {
  eventId: string;
  damage: number;
  claimed: boolean;
}

export interface WorldEventState {
  period: WorldEventPeriod;
  definition: WorldEventDefinition;
  progress: number;
  completed: boolean;
  playerContribution: number;
  claimed: boolean;
  canClaim: boolean;
}

export type RuneStat = 'attack' | 'defense' | 'maxHealth';

export interface RuneDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  stat: RuneStat;
  bonus: number;
  cost: number;
}

export interface EnergyState {
  current: number;
  max: number;
  updatedAt: string;
}

export interface TitleRequirement {
  level?: number;
  pvpWins?: number;
  honor?: number;
  bossWins?: number;
  dungeons?: number;
  requireGuild?: boolean;
}

export interface TitleDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  requirement: TitleRequirement;
}

export interface TitleView {
  definition: TitleDefinition;
  unlocked: boolean;
  equipped: boolean;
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
  rubies: number;
  honor: number;
  health: number;
  maxHealth: number;
  attack: number;
  defense: number;
  guildId: string | null;
  guildContribution: number;
  storyChapterIndex: number;
  bossWins: Record<string, number>;
  pvpWins: number;
  pvpLosses: number;
  daily: DailyState | null;
  dungeonRuns: DungeonRun[];
  pets: PetState;
  season: PlayerSeasonState | null;
  worldEvent: PlayerWorldEventState | null;
  energy: EnergyState | null;
  titleId: string | null;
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
  treasuryGold: number;
  treasuryLevel: number;
  guildBoss: GuildBossState | null;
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
  rubyPrice?: number;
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
  runeId: string | null;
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
  dungeons: DungeonState[];
  season: SeasonState;
  guildBosses: GuildBossView[];
  pets: PetView[];
  worldEvent: WorldEventState;
  runes: RuneDefinition[];
  titles: TitleView[];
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

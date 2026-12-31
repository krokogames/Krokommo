import type {
  BattleRecord,
  ChatMessage,
  Guild,
  InventoryItem,
  Locale,
  Player,
  ShopConfig,
  TournamentEntry,
  User
} from '@krokommo/shared';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface CreateAccountInput {
  username: string;
  passwordHash: string;
  locale: Locale;
}

export interface CreateGuildData {
  name: string;
  tag: string;
  description: string;
  ownerUserId: string;
}

export interface GameRepository {
  createAccount(input: CreateAccountInput): Promise<{ user: User; player: Player }>;
  findUserByUsername(username: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<User | null>;
  getPlayerByUserId(userId: string): Promise<Player | null>;
  getPlayerById(id: string): Promise<Player | null>;
  savePlayers(players: Player[]): Promise<void>;
  savePlayerAndInventory(player: Player, items: InventoryItem[]): Promise<void>;
  listInventory(playerId: string): Promise<InventoryItem[]>;
  createGuild(input: CreateGuildData): Promise<Guild>;
  getGuildById(id: string): Promise<Guild | null>;
  addBattle(battle: BattleRecord): Promise<void>;
  listBattles(playerId: string, limit: number): Promise<BattleRecord[]>;
  getTournamentEntry(tournamentId: string, playerId: string): Promise<TournamentEntry | null>;
  listTournamentEntries(playerId: string): Promise<TournamentEntry[]>;
  saveTournamentEntry(entry: TournamentEntry): Promise<void>;
  saveTournamentClaim(player: Player, entry: TournamentEntry): Promise<void>;
  addChatMessage(message: ChatMessage): Promise<void>;
  listChatMessages(limit: number): Promise<ChatMessage[]>;
  getShopConfig(): Promise<ShopConfig | null>;
  saveShopConfig(config: ShopConfig): Promise<void>;
}

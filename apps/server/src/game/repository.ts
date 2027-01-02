import type {
  ApiKeyRecord,
  BattleRecord,
  ChatMessage,
  Guild,
  InventoryItem,
  Locale,
  MarketListing,
  PaymentRecord,
  PaymentSettings,
  Player,
  PlayerSummary,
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

export interface StoredApiKey extends ApiKeyRecord {
  keyHash: string;
}

export interface GameRepository {
  createAccount(input: CreateAccountInput): Promise<{ user: User; player: Player }>;
  findUserByUsername(username: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<User | null>;
  getPlayerByUserId(userId: string): Promise<Player | null>;
  getPlayerById(id: string): Promise<Player | null>;
  listPlayers(): Promise<PlayerSummary[]>;
  savePlayers(players: Player[]): Promise<void>;
  savePlayerAndInventory(player: Player, items: InventoryItem[]): Promise<void>;
  savePlayerWithRubySpend(player: Player, rubyCost: number, items?: InventoryItem[]): Promise<boolean>;
  listInventory(playerId: string): Promise<InventoryItem[]>;
  createGuild(input: CreateGuildData): Promise<Guild>;
  getGuildById(id: string): Promise<Guild | null>;
  listGuilds(): Promise<Guild[]>;
  saveGuild(guild: Guild): Promise<void>;
  addBattle(battle: BattleRecord): Promise<void>;
  listBattles(playerId: string, limit: number): Promise<BattleRecord[]>;
  getTournamentEntry(tournamentId: string, playerId: string): Promise<TournamentEntry | null>;
  listTournamentEntries(playerId: string): Promise<TournamentEntry[]>;
  saveTournamentEntry(entry: TournamentEntry): Promise<void>;
  saveTournamentClaim(player: Player, entry: TournamentEntry): Promise<void>;
  listAchievementClaims(playerId: string): Promise<string[]>;
  saveAchievementClaim(player: Player, achievementId: string): Promise<void>;
  getMarketListing(inventoryItemId: string): Promise<MarketListing | null>;
  listMarketListings(): Promise<MarketListing[]>;
  completeMarketSale(seller: Player, buyer: Player, listing: MarketListing, buyerItem: InventoryItem): Promise<void>;
  addChatMessage(message: ChatMessage): Promise<void>;
  listChatMessages(limit: number): Promise<ChatMessage[]>;
  listGuildChatMessages(guildId: string, limit: number): Promise<ChatMessage[]>;
  getShopConfig(): Promise<ShopConfig | null>;
  saveShopConfig(config: ShopConfig): Promise<void>;
  createPayment(payment: PaymentRecord): Promise<void>;
  savePayment(payment: PaymentRecord): Promise<void>;
  findPaymentById(id: string): Promise<PaymentRecord | null>;
  findPaymentByProviderPaymentId(provider: PaymentRecord['provider'], providerPaymentId: string): Promise<PaymentRecord | null>;
  listPaymentsByUserId(userId: string, limit?: number): Promise<PaymentRecord[]>;
  listPayments(limit?: number): Promise<PaymentRecord[]>;
  updatePaymentStatus(paymentId: string, providerPaymentId: string, status: 'failed' | 'cancelled'): Promise<PaymentRecord | null>;
  completePayment(paymentId: string, providerPaymentId: string): Promise<{ payment: PaymentRecord; player: Player } | null>;
  getPaymentSettings(): Promise<PaymentSettings | null>;
  savePaymentSettings(settings: PaymentSettings): Promise<void>;
  createApiKey(key: StoredApiKey): Promise<void>;
  findApiKeyByHash(keyHash: string): Promise<StoredApiKey | null>;
  findApiKeyById(id: string): Promise<StoredApiKey | null>;
  listApiKeysByUserId(userId: string): Promise<StoredApiKey[]>;
  revokeApiKey(id: string, userId: string, revokedAt: string): Promise<StoredApiKey | null>;
  touchApiKey(id: string, lastUsedAt: string): Promise<void>;
}

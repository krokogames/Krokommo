import { randomUUID } from 'node:crypto';
import { getPaymentReward } from '@krokommo/shared';
import type {
  BattleRecord,
  ChatMessage,
  Guild,
  InventoryItem,
  MarketListing,
  PaymentRecord,
  PaymentSettings,
  Player,
  PlayerSummary,
  ShopConfig,
  TournamentEntry,
  User
} from '@krokommo/shared';
import { createPlayer } from './engine.js';
import type {
  CreateAccountInput,
  CreateGuildData,
  GameRepository,
  StoredApiKey,
  StoredUser
} from './repository.js';

function clone<T>(value: T): T {
  return structuredClone(value);
}

function toMarketListing(item: InventoryItem, players: Map<string, Player>): MarketListing | null {
  const seller = players.get(item.playerId);
  if (!item.marketListed || !seller) {
    return null;
  }
  return {
    inventoryItemId: item.id,
    sellerPlayerId: seller.id,
    sellerName: seller.name,
    itemId: item.itemId
  };
}

export class InMemoryRepository implements GameRepository {
  private readonly users = new Map<string, StoredUser>();
  private readonly players = new Map<string, Player>();
  private readonly inventory = new Map<string, InventoryItem>();
  private readonly guilds = new Map<string, Guild>();
  private readonly battles = new Map<string, BattleRecord>();
  private readonly tournamentEntries = new Map<string, TournamentEntry>();
  private readonly achievementClaims = new Map<string, { playerId: string; achievementId: string; claimedAt: string }>();
  private readonly chatMessages = new Map<string, ChatMessage>();
  private readonly payments = new Map<string, PaymentRecord>();
  private readonly apiKeys = new Map<string, StoredApiKey>();
  private shopConfig: ShopConfig | null = null;
  private paymentSettings: PaymentSettings | null = null;

  async createAccount(input: CreateAccountInput): Promise<{ user: User; player: Player }> {
    const existing = [...this.users.values()].find(
      (user) => user.username.toLowerCase() === input.username.toLowerCase()
    );
    if (existing) {
      throw new Error('Username already exists.');
    }
    const user: StoredUser = {
      id: randomUUID(),
      username: input.username,
      passwordHash: input.passwordHash,
      locale: input.locale,
      isAdmin: false,
      createdAt: new Date().toISOString()
    };
    const player = createPlayer(user.id, user.username);
    this.users.set(user.id, user);
    this.players.set(player.id, player);
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return { user: clone(safeUser), player: clone(player) };
  }

  async findUserByUsername(username: string): Promise<StoredUser | null> {
    const user = [...this.users.values()].find(
      (candidate) => candidate.username.toLowerCase() === username.toLowerCase()
    );
    return user ? clone(user) : null;
  }

  async findUserById(id: string): Promise<User | null> {
    const user = this.users.get(id);
    if (!user) {
      return null;
    }
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return clone(safeUser);
  }

  async getPlayerByUserId(userId: string): Promise<Player | null> {
    const player = [...this.players.values()].find((candidate) => candidate.userId === userId);
    return player ? clone(player) : null;
  }

  async getPlayerById(id: string): Promise<Player | null> {
    const player = this.players.get(id);
    return player ? clone(player) : null;
  }

  async listPlayers(): Promise<PlayerSummary[]> {
    return [...this.players.values()]
      .map((player) => ({
        id: player.id,
        name: player.name,
        level: player.level,
        guildId: player.guildId,
        pvpWins: player.pvpWins,
        pvpLosses: player.pvpLosses,
        honor: player.honor,
        seasonId: player.season?.id ?? null,
        seasonWins: player.season?.wins ?? 0,
        seasonHonor: player.season?.honor ?? 0,
        worldEventId: player.worldEvent?.eventId ?? null,
        worldEventDamage: player.worldEvent?.damage ?? 0,
        worldEventClaimed: player.worldEvent?.claimed ?? false
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async savePlayers(players: Player[]): Promise<void> {
    for (const player of players) {
      this.players.set(player.id, clone(player));
    }
  }

  async savePlayerAndInventory(player: Player, items: InventoryItem[]): Promise<void> {
    this.players.set(player.id, clone(player));
    for (const item of items) {
      this.inventory.set(item.id, clone(item));
    }
  }

  async savePlayerWithRubySpend(player: Player, rubyCost: number, items: InventoryItem[] = []): Promise<boolean> {
    if (!Number.isInteger(rubyCost) || rubyCost < 0) {
      return false;
    }
    const current = this.players.get(player.id);
    if (!current || current.rubies < rubyCost || player.rubies !== current.rubies - rubyCost) {
      return false;
    }
    this.players.set(player.id, clone(player));
    for (const item of items) {
      this.inventory.set(item.id, clone(item));
    }
    return true;
  }

  async listInventory(playerId: string): Promise<InventoryItem[]> {
    return [...this.inventory.values()]
      .filter((item) => item.playerId === playerId)
      .sort((a, b) => a.acquiredAt.localeCompare(b.acquiredAt))
      .map(clone);
  }

  async createGuild(input: CreateGuildData): Promise<Guild> {
    const owner = [...this.players.values()].find((player) => player.userId === input.ownerUserId);
    if (!owner) {
      throw new Error('Owner not found.');
    }
    const guild: Guild = {
      id: randomUUID(),
      name: input.name,
      tag: input.tag.toUpperCase(),
      description: input.description,
      ownerUserId: input.ownerUserId,
      warsWon: 0,
      warsLost: 0,
      treasuryGold: 0,
      treasuryLevel: 0,
      guildBoss: null,
      createdAt: new Date().toISOString()
    };
    this.guilds.set(guild.id, guild);
    owner.guildId = guild.id;
    this.players.set(owner.id, owner);
    return clone(guild);
  }

  async getGuildById(id: string): Promise<Guild | null> {
    const guild = this.guilds.get(id);
    return guild ? clone(guild) : null;
  }

  async listGuilds(): Promise<Guild[]> {
    return [...this.guilds.values()].map(clone);
  }

  async saveGuild(guild: Guild): Promise<void> {
    this.guilds.set(guild.id, clone(guild));
  }

  async addBattle(battle: BattleRecord): Promise<void> {
    this.battles.set(battle.id, clone(battle));
  }

  async listBattles(playerId: string, limit: number): Promise<BattleRecord[]> {
    return [...this.battles.values()]
      .filter((battle) => battle.attackerId === playerId || battle.defenderId === playerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(clone);
  }

  async getTournamentEntry(tournamentId: string, playerId: string): Promise<TournamentEntry | null> {
    const entry = this.tournamentEntries.get(`${tournamentId}:${playerId}`);
    return entry ? clone(entry) : null;
  }

  async listTournamentEntries(playerId: string): Promise<TournamentEntry[]> {
    return [...this.tournamentEntries.values()]
      .filter((entry) => entry.playerId === playerId)
      .sort((a, b) => a.registeredAt.localeCompare(b.registeredAt))
      .map(clone);
  }

  async saveTournamentEntry(entry: TournamentEntry): Promise<void> {
    this.tournamentEntries.set(`${entry.tournamentId}:${entry.playerId}`, clone(entry));
  }

  async saveTournamentClaim(player: Player, entry: TournamentEntry): Promise<void> {
    this.players.set(player.id, clone(player));
    this.tournamentEntries.set(`${entry.tournamentId}:${entry.playerId}`, clone(entry));
  }

  async listAchievementClaims(playerId: string): Promise<string[]> {
    return [...this.achievementClaims.values()]
      .filter((claim) => claim.playerId === playerId)
      .map((claim) => claim.achievementId);
  }

  async saveAchievementClaim(player: Player, achievementId: string): Promise<void> {
    this.players.set(player.id, clone(player));
    this.achievementClaims.set(`${player.id}:${achievementId}`, {
      playerId: player.id,
      achievementId,
      claimedAt: new Date().toISOString()
    });
  }

  async getMarketListing(inventoryItemId: string): Promise<MarketListing | null> {
    const item = this.inventory.get(inventoryItemId);
    return item ? toMarketListing(item, this.players) : null;
  }

  async listMarketListings(): Promise<MarketListing[]> {
    return [...this.inventory.values()]
      .map((item) => toMarketListing(item, this.players))
      .filter((listing): listing is MarketListing => Boolean(listing));
  }

  async completeMarketSale(seller: Player, buyer: Player, listing: MarketListing, buyerItem: InventoryItem): Promise<void> {
    this.players.set(seller.id, clone(seller));
    this.players.set(buyer.id, clone(buyer));
    this.inventory.delete(listing.inventoryItemId);
    this.inventory.set(buyerItem.id, clone(buyerItem));
  }

  async addChatMessage(message: ChatMessage): Promise<void> {
    this.chatMessages.set(message.id, clone(message));
  }

  async listChatMessages(limit: number): Promise<ChatMessage[]> {
    return [...this.chatMessages.values()]
      .filter((message) => !message.guildId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .reverse()
      .map(clone);
  }

  async listGuildChatMessages(guildId: string, limit: number): Promise<ChatMessage[]> {
    return [...this.chatMessages.values()]
      .filter((message) => message.guildId === guildId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .reverse()
      .map(clone);
  }

  async getShopConfig(): Promise<ShopConfig | null> {
    return this.shopConfig ? clone(this.shopConfig) : null;
  }

  async saveShopConfig(config: ShopConfig): Promise<void> {
    this.shopConfig = clone(config);
  }

  async createPayment(payment: PaymentRecord): Promise<void> {
    this.payments.set(payment.id, clone(payment));
  }

  async savePayment(payment: PaymentRecord): Promise<void> {
    this.payments.set(payment.id, clone(payment));
  }

  async findPaymentById(id: string): Promise<PaymentRecord | null> {
    const payment = this.payments.get(id);
    return payment ? clone(payment) : null;
  }

  async findPaymentByProviderPaymentId(provider: PaymentRecord['provider'], providerPaymentId: string): Promise<PaymentRecord | null> {
    const payment = [...this.payments.values()].find(
      (candidate) => candidate.provider === provider && candidate.providerPaymentId === providerPaymentId
    );
    return payment ? clone(payment) : null;
  }

  async listPaymentsByUserId(userId: string, limit = 20): Promise<PaymentRecord[]> {
    return [...this.payments.values()]
      .filter((payment) => payment.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(clone);
  }

  async listPayments(limit = 50): Promise<PaymentRecord[]> {
    return [...this.payments.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(clone);
  }

  async updatePaymentStatus(paymentId: string, providerPaymentId: string, status: 'failed' | 'cancelled'): Promise<PaymentRecord | null> {
    const payment = this.payments.get(paymentId);
    if (!payment || payment.status !== 'pending' || payment.providerPaymentId !== providerPaymentId) {
      return null;
    }
    const updated = { ...payment, status, updatedAt: new Date().toISOString() };
    this.payments.set(paymentId, updated);
    return clone(updated);
  }

  async completePayment(paymentId: string, providerPaymentId: string): Promise<{ payment: PaymentRecord; player: Player } | null> {
    const payment = this.payments.get(paymentId);
    if (!payment || payment.status !== 'pending' || payment.providerPaymentId !== providerPaymentId) {
      return null;
    }
    const player = [...this.players.values()].find((candidate) => candidate.userId === payment.userId);
    if (!player) {
      return null;
    }
    const paidAt = new Date().toISOString();
    const updatedPayment: PaymentRecord = { ...payment, status: 'paid', paidAt, updatedAt: paidAt };
    const reward = getPaymentReward(payment);
    const updatedPlayer: Player = reward.currency === 'rubies'
      ? { ...player, rubies: player.rubies + reward.amount }
      : { ...player, gold: player.gold + reward.amount };
    this.payments.set(paymentId, updatedPayment);
    this.players.set(player.id, updatedPlayer);
    return { payment: clone(updatedPayment), player: clone(updatedPlayer) };
  }

  async createApiKey(key: StoredApiKey): Promise<void> {
    this.apiKeys.set(key.id, clone(key));
  }

  async findApiKeyByHash(keyHash: string): Promise<StoredApiKey | null> {
    const key = [...this.apiKeys.values()].find((candidate) => candidate.keyHash === keyHash);
    return key ? clone(key) : null;
  }

  async findApiKeyById(id: string): Promise<StoredApiKey | null> {
    const key = this.apiKeys.get(id);
    return key ? clone(key) : null;
  }

  async listApiKeysByUserId(userId: string): Promise<StoredApiKey[]> {
    return [...this.apiKeys.values()]
      .filter((key) => key.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }

  async revokeApiKey(id: string, userId: string, revokedAt: string): Promise<StoredApiKey | null> {
    const key = this.apiKeys.get(id);
    if (!key || key.userId !== userId || key.revokedAt) {
      return null;
    }
    const updated = { ...key, revokedAt };
    this.apiKeys.set(id, updated);
    return clone(updated);
  }

  async touchApiKey(id: string, lastUsedAt: string): Promise<void> {
    const key = this.apiKeys.get(id);
    if (key && !key.revokedAt) {
      this.apiKeys.set(id, { ...key, lastUsedAt });
    }
  }

  async getPaymentSettings(): Promise<PaymentSettings | null> {
    return this.paymentSettings ? clone(this.paymentSettings) : null;
  }

  async savePaymentSettings(settings: PaymentSettings): Promise<void> {
    this.paymentSettings = clone(settings);
  }
}

import { randomUUID } from 'node:crypto';
import type {
  BattleRecord,
  ChatMessage,
  Guild,
  InventoryItem,
  Player,
  ShopConfig,
  TournamentEntry,
  User
} from '@krokommo/shared';
import { createPlayer } from './engine.js';
import type {
  CreateAccountInput,
  CreateGuildData,
  GameRepository,
  StoredUser
} from './repository.js';

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class InMemoryRepository implements GameRepository {
  private readonly users = new Map<string, StoredUser>();
  private readonly players = new Map<string, Player>();
  private readonly inventory = new Map<string, InventoryItem>();
  private readonly guilds = new Map<string, Guild>();
  private readonly battles = new Map<string, BattleRecord>();
  private readonly tournamentEntries = new Map<string, TournamentEntry>();
  private readonly chatMessages = new Map<string, ChatMessage>();
  private shopConfig: ShopConfig | null = null;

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

  async addChatMessage(message: ChatMessage): Promise<void> {
    this.chatMessages.set(message.id, clone(message));
  }

  async listChatMessages(limit: number): Promise<ChatMessage[]> {
    return [...this.chatMessages.values()]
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
}

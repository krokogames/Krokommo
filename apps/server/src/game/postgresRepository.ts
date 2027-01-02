import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { getPaymentReward } from '@krokommo/shared';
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
import { schemaSql } from '../database/schema.js';
import { createPlayer } from './engine.js';
import type {
  CreateAccountInput,
  CreateGuildData,
  GameRepository,
  StoredApiKey,
  StoredUser
} from './repository.js';

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  locale: Locale;
  is_admin: boolean;
  created_at: Date;
}

interface PlayerRow {
  id: string;
  user_id: string;
  name: string;
  level: number;
  xp: number;
  gold: number;
  rubies: number;
  honor: number;
  health: number;
  max_health: number;
  attack: number;
  defense: number;
  guild_id: string | null;
  guild_contribution: number;
  story_chapter_index: number;
  boss_wins: Player['bossWins'];
  pvp_wins: number;
  pvp_losses: number;
  daily: Player['daily'];
  dungeon_runs: Player['dungeonRuns'];
  pets: Player['pets'];
  season: Player['season'];
  world_event: Player['worldEvent'];
  energy: Player['energy'];
  title_id: Player['titleId'];
  training: Player['training'];
  tavern_quests: Player['tavernQuests'];
  missions: Player['missions'];
  shop_rotation: Player['shopRotation'];
  created_at: Date;
}

interface PlayerSummaryRow {
  id: string;
  name: string;
  level: number;
  guild_id: string | null;
  pvp_wins: number;
  pvp_losses: number;
  honor: number;
  season: Player['season'];
  world_event: Player['worldEvent'];
}

interface GuildRow {
  id: string;
  name: string;
  tag: string;
  description: string;
  owner_user_id: string;
  wars_won: number;
  wars_lost: number;
  treasury_gold: number;
  treasury_level: number;
  guild_boss: Guild['guildBoss'];
  created_at: Date;
}

interface BattleRow {
  id: string;
  attacker_id: string;
  attacker_name: string;
  defender_id: string;
  defender_name: string;
  winner_id: string;
  attacker_damage: number;
  defender_damage: number;
  gold_reward: number;
  xp_reward: number;
  honor_reward: number;
  created_at: Date;
}

interface TournamentEntryRow {
  tournament_id: string;
  player_id: string;
  current_round: number;
  status: TournamentEntry['status'];
  registered_at: Date;
  completed_at: Date | null;
  claimed_at: Date | null;
}

interface AchievementClaimRow {
  player_id: string;
  achievement_id: string;
  claimed_at: Date;
}

interface ChatRow {
  id: string;
  user_id: string;
  username: string;
  text: string;
  guild_id: string | null;
  created_at: Date;
}

interface ShopConfigRow {
  id: number;
  items: ShopConfig['items'];
  rotation_hours: number;
  settings: ShopConfig;
}

interface InventoryRow {
  id: string;
  player_id: string;
  item_id: string;
  rune_id: string | null;
  equipped: boolean;
  market_listed: boolean;
  acquired_at: Date;
}

interface PaymentRow {
  id: string;
  user_id: string;
  provider: PaymentRecord['provider'];
  package_id: string;
  amount_czk: number;
  currency: 'CZK';
  gold_reward: number;
  reward_currency: PaymentRecord['rewardCurrency'];
  ruby_reward: number;
  status: PaymentRecord['status'];
  provider_payment_id: string | null;
  created_at: Date;
  updated_at: Date;
  paid_at: Date | null;
}

interface PaymentSettingsRow {
  id: number;
  settings: PaymentSettings;
  updated_at: Date;
}

interface ApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  key_hash: string;
  scopes: ApiKeyRecord['scopes'];
  created_at: Date;
  last_used_at: Date | null;
  revoked_at: Date | null;
}

function toStoredApiKey(row: ApiKeyRow): StoredApiKey {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    keyHash: row.key_hash,
    scopes: row.scopes,
    createdAt: row.created_at.toISOString(),
    lastUsedAt: row.last_used_at?.toISOString() ?? null,
    revokedAt: row.revoked_at?.toISOString() ?? null
  };
}

function toSafeUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    locale: row.locale,
    isAdmin: row.is_admin,
    createdAt: row.created_at.toISOString()
  };
}

function toStoredUser(row: UserRow): StoredUser {
  return { ...toSafeUser(row), passwordHash: row.password_hash };
}

function toPlayer(row: PlayerRow): Player {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    level: row.level,
    xp: row.xp,
    gold: row.gold,
    rubies: row.rubies ?? 0,
    honor: row.honor,
    health: row.health,
    maxHealth: row.max_health,
    attack: row.attack,
    defense: row.defense,
    guildId: row.guild_id,
    guildContribution: row.guild_contribution,
    storyChapterIndex: row.story_chapter_index,
    bossWins: row.boss_wins,
    pvpWins: row.pvp_wins,
    pvpLosses: row.pvp_losses,
    daily: row.daily,
    dungeonRuns: row.dungeon_runs,
    pets: row.pets,
    season: row.season,
    worldEvent: row.world_event,
    energy: row.energy,
    titleId: row.title_id,
    training: row.training,
    tavernQuests: row.tavern_quests,
    missions: row.missions,
    shopRotation: row.shop_rotation,
    createdAt: row.created_at.toISOString()
  };
}

function toPlayerSummary(row: PlayerSummaryRow): PlayerSummary {
  return {
    id: row.id,
    name: row.name,
    level: row.level,
    guildId: row.guild_id,
    pvpWins: row.pvp_wins,
    pvpLosses: row.pvp_losses,
    honor: row.honor,
    seasonId: row.season?.id ?? null,
    seasonWins: row.season?.wins ?? 0,
    seasonHonor: row.season?.honor ?? 0,
    worldEventId: row.world_event?.eventId ?? null,
    worldEventDamage: row.world_event?.damage ?? 0,
    worldEventClaimed: row.world_event?.claimed ?? false
  };
}

function toGuild(row: GuildRow): Guild {
  return {
    id: row.id,
    name: row.name,
    tag: row.tag,
    description: row.description,
    ownerUserId: row.owner_user_id,
    warsWon: row.wars_won,
    warsLost: row.wars_lost,
    treasuryGold: row.treasury_gold,
    treasuryLevel: row.treasury_level,
    guildBoss: row.guild_boss,
    createdAt: row.created_at.toISOString()
  };
}

function toBattle(row: BattleRow): BattleRecord {
  return {
    id: row.id,
    attackerId: row.attacker_id,
    attackerName: row.attacker_name,
    defenderId: row.defender_id,
    defenderName: row.defender_name,
    winnerId: row.winner_id,
    attackerDamage: row.attacker_damage,
    defenderDamage: row.defender_damage,
    goldReward: row.gold_reward,
    xpReward: row.xp_reward,
    honorReward: row.honor_reward,
    createdAt: row.created_at.toISOString()
  };
}

function toTournamentEntry(row: TournamentEntryRow): TournamentEntry {
  return {
    tournamentId: row.tournament_id,
    playerId: row.player_id,
    currentRound: row.current_round,
    status: row.status,
    registeredAt: row.registered_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null,
    claimedAt: row.claimed_at?.toISOString() ?? null
  };
}

function toChatMessage(row: ChatRow): ChatMessage {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    text: row.text,
    guildId: row.guild_id,
    createdAt: row.created_at.toISOString()
  };
}

function toShopConfig(row: ShopConfigRow): ShopConfig {
  const { items: _items, rotationHours: _rotationHours, ...settings } = row.settings;
  return { items: row.items, rotationHours: row.rotation_hours, ...settings };
}

function toInventoryItem(row: InventoryRow): InventoryItem {
  return {
    id: row.id,
    playerId: row.player_id,
    itemId: row.item_id,
    runeId: row.rune_id,
    equipped: row.equipped,
    marketListed: row.market_listed,
    acquiredAt: row.acquired_at.toISOString()
  };
}

interface MarketListingRow {
  inventory_item_id: string;
  seller_player_id: string;
  seller_name: string;
  item_id: string;
}

function toMarketListing(row: MarketListingRow): MarketListing {
  return {
    inventoryItemId: row.inventory_item_id,
    sellerPlayerId: row.seller_player_id,
    sellerName: row.seller_name,
    itemId: row.item_id
  };
}

function toPayment(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    packageId: row.package_id,
    amountCzk: row.amount_czk,
    currency: row.currency,
    goldReward: row.gold_reward,
    rewardCurrency: row.reward_currency ?? 'gold',
    rubyReward: row.ruby_reward ?? 0,
    status: row.status,
    providerPaymentId: row.provider_payment_id,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    paidAt: row.paid_at?.toISOString() ?? null
  };
}

export class PostgresRepository implements GameRepository {
  private readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
  }

  async ensureSchema(): Promise<void> {
    await this.pool.query(schemaSql);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async createAccount(input: CreateAccountInput): Promise<{ user: User; player: Player }> {
    return this.transaction(async (client) => {
      const user: StoredUser = {
        id: randomUUID(),
        username: input.username,
        passwordHash: input.passwordHash,
        locale: input.locale,
        isAdmin: false,
        createdAt: new Date().toISOString()
      };
      const player = createPlayer(user.id, user.username);
      await client.query(
        `INSERT INTO users (id, username, password_hash, locale, is_admin, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [user.id, user.username, user.passwordHash, user.locale, user.isAdmin, user.createdAt]
      );
      await client.query(
        `INSERT INTO players
          (id, user_id, name, level, xp, gold, honor, health, max_health, attack, defense, guild_id, story_chapter_index, boss_wins, pvp_wins, pvp_losses, daily, dungeon_runs, pets, season, training, tavern_quests, missions, shop_rotation, created_at, guild_contribution, world_event, energy, title_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29)`,
        [
          player.id,
          player.userId,
          player.name,
          player.level,
          player.xp,
          player.gold,
          player.honor,
          player.health,
          player.maxHealth,
          player.attack,
          player.defense,
          player.guildId,
          player.storyChapterIndex,
          JSON.stringify(player.bossWins),
          player.pvpWins,
          player.pvpLosses,
          JSON.stringify(player.daily),
          JSON.stringify(player.dungeonRuns),
          JSON.stringify(player.pets),
          JSON.stringify(player.season),
          player.training,
          JSON.stringify(player.tavernQuests),
          JSON.stringify(player.missions),
          player.shopRotation,
          player.createdAt,
          player.guildContribution,
          JSON.stringify(player.worldEvent),
          JSON.stringify(player.energy),
          player.titleId
        ]
      );
      return { user: this.toSafeUser(user), player };
    });
  }

  async findUserByUsername(username: string): Promise<StoredUser | null> {
    const result = await this.pool.query<UserRow>(
      'SELECT * FROM users WHERE lower(username) = lower($1)',
      [username]
    );
    const row = result.rows[0];
    return row ? toStoredUser(row) : null;
  }

  async findUserById(id: string): Promise<User | null> {
    const result = await this.pool.query<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
    const row = result.rows[0];
    return row ? toSafeUser(row) : null;
  }

  async getPlayerByUserId(userId: string): Promise<Player | null> {
    const result = await this.pool.query<PlayerRow>('SELECT * FROM players WHERE user_id = $1', [userId]);
    const row = result.rows[0];
    return row ? toPlayer(row) : null;
  }

  async getPlayerById(id: string): Promise<Player | null> {
    const result = await this.pool.query<PlayerRow>('SELECT * FROM players WHERE id = $1', [id]);
    const row = result.rows[0];
    return row ? toPlayer(row) : null;
  }

  async listPlayers(): Promise<PlayerSummary[]> {
    const result = await this.pool.query<PlayerSummaryRow>(
      'SELECT id, name, level, guild_id, pvp_wins, pvp_losses, honor, season, world_event FROM players ORDER BY name ASC'
    );
    return result.rows.map(toPlayerSummary);
  }

  async savePlayers(players: Player[]): Promise<void> {
    await this.transaction(async (client) => {
      for (const player of players) {
        await this.updatePlayer(client, player);
      }
    });
  }

  async savePlayerAndInventory(player: Player, items: InventoryItem[]): Promise<void> {
    await this.transaction(async (client) => {
      await this.updatePlayer(client, player);
      for (const item of items) {
        await client.query(
          `INSERT INTO inventory_items (id, player_id, item_id, rune_id, equipped, market_listed, acquired_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO UPDATE SET item_id = EXCLUDED.item_id, rune_id = EXCLUDED.rune_id, equipped = EXCLUDED.equipped, market_listed = EXCLUDED.market_listed`,
          [item.id, item.playerId, item.itemId, item.runeId, item.equipped, item.marketListed, item.acquiredAt]
        );
      }
    });
  }

  async listInventory(playerId: string): Promise<InventoryItem[]> {
    const result = await this.pool.query<InventoryRow>(
      'SELECT * FROM inventory_items WHERE player_id = $1 ORDER BY acquired_at ASC',
      [playerId]
    );
    return result.rows.map(toInventoryItem);
  }

  async createGuild(input: CreateGuildData): Promise<Guild> {
    return this.transaction(async (client) => {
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
      await client.query(
        `INSERT INTO guilds (id, name, tag, description, owner_user_id, wars_won, wars_lost, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [guild.id, guild.name, guild.tag, guild.description, guild.ownerUserId, guild.warsWon, guild.warsLost, guild.createdAt]
      );
      await client.query('UPDATE players SET guild_id = $2 WHERE user_id = $1', [input.ownerUserId, guild.id]);
      return guild;
    });
  }

  async getGuildById(id: string): Promise<Guild | null> {
    const result = await this.pool.query<GuildRow>('SELECT * FROM guilds WHERE id = $1', [id]);
    const row = result.rows[0];
    return row ? toGuild(row) : null;
  }

  async listGuilds(): Promise<Guild[]> {
    const result = await this.pool.query<GuildRow>('SELECT * FROM guilds ORDER BY created_at ASC');
    return result.rows.map(toGuild);
  }

  async saveGuild(guild: Guild): Promise<void> {
    await this.pool.query(
      'UPDATE guilds SET wars_won = $2, wars_lost = $3, treasury_gold = $4, treasury_level = $5, guild_boss = $6 WHERE id = $1',
      [guild.id, guild.warsWon, guild.warsLost, guild.treasuryGold, guild.treasuryLevel, JSON.stringify(guild.guildBoss)]
    );
  }

  async addBattle(battle: BattleRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO battles
        (id, attacker_id, attacker_name, defender_id, defender_name, winner_id, attacker_damage, defender_damage, gold_reward, xp_reward, honor_reward, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        battle.id,
        battle.attackerId,
        battle.attackerName,
        battle.defenderId,
        battle.defenderName,
        battle.winnerId,
        battle.attackerDamage,
        battle.defenderDamage,
        battle.goldReward,
        battle.xpReward,
        battle.honorReward,
        battle.createdAt
      ]
    );
  }

  async listBattles(playerId: string, limit: number): Promise<BattleRecord[]> {
    const result = await this.pool.query<BattleRow>(
      `SELECT * FROM battles
       WHERE attacker_id = $1::uuid OR defender_id = $1::text
       ORDER BY created_at DESC
       LIMIT $2`,
      [playerId, limit]
    );
    return result.rows.map(toBattle);
  }

  async getTournamentEntry(tournamentId: string, playerId: string): Promise<TournamentEntry | null> {
    const result = await this.pool.query<TournamentEntryRow>(
      'SELECT * FROM tournament_entries WHERE tournament_id = $1 AND player_id = $2',
      [tournamentId, playerId]
    );
    const row = result.rows[0];
    return row ? toTournamentEntry(row) : null;
  }

  async listTournamentEntries(playerId: string): Promise<TournamentEntry[]> {
    const result = await this.pool.query<TournamentEntryRow>(
      'SELECT * FROM tournament_entries WHERE player_id = $1 ORDER BY registered_at ASC',
      [playerId]
    );
    return result.rows.map(toTournamentEntry);
  }

  async saveTournamentEntry(entry: TournamentEntry): Promise<void> {
    await this.transaction(async (client) => {
      await this.upsertTournamentEntry(client, entry);
    });
  }

  async saveTournamentClaim(player: Player, entry: TournamentEntry): Promise<void> {
    await this.transaction(async (client) => {
      await this.updatePlayer(client, player);
      await this.upsertTournamentEntry(client, entry);
    });
  }

  async listAchievementClaims(playerId: string): Promise<string[]> {
    const result = await this.pool.query<AchievementClaimRow>(
      'SELECT * FROM achievement_claims WHERE player_id = $1 ORDER BY claimed_at ASC',
      [playerId]
    );
    return result.rows.map((row) => row.achievement_id);
  }

  async saveAchievementClaim(player: Player, achievementId: string): Promise<void> {
    await this.transaction(async (client) => {
      await this.updatePlayer(client, player);
      await client.query(
        `INSERT INTO achievement_claims (player_id, achievement_id, claimed_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (player_id, achievement_id) DO NOTHING`,
        [player.id, achievementId, new Date().toISOString()]
      );
    });
  }

  async getMarketListing(inventoryItemId: string): Promise<MarketListing | null> {
    const result = await this.pool.query<MarketListingRow>(
      `SELECT i.id AS inventory_item_id, p.id AS seller_player_id, p.name AS seller_name, i.item_id
       FROM inventory_items i
       JOIN players p ON p.id = i.player_id
       WHERE i.market_listed = TRUE AND i.id = $1`,
      [inventoryItemId]
    );
    const row = result.rows[0];
    return row ? toMarketListing(row) : null;
  }

  async listMarketListings(): Promise<MarketListing[]> {
    const result = await this.pool.query<MarketListingRow>(
      `SELECT i.id AS inventory_item_id, p.id AS seller_player_id, p.name AS seller_name, i.item_id
       FROM inventory_items i
       JOIN players p ON p.id = i.player_id
       WHERE i.market_listed = TRUE
       ORDER BY i.acquired_at DESC`
    );
    return result.rows.map(toMarketListing);
  }

  async completeMarketSale(seller: Player, buyer: Player, listing: MarketListing, buyerItem: InventoryItem): Promise<void> {
    await this.transaction(async (client) => {
      await this.updatePlayer(client, seller);
      await this.updatePlayer(client, buyer);
      await client.query('DELETE FROM inventory_items WHERE id = $1 AND player_id = $2', [listing.inventoryItemId, seller.id]);
      await client.query(
        `INSERT INTO inventory_items (id, player_id, item_id, rune_id, equipped, market_listed, acquired_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [buyerItem.id, buyerItem.playerId, buyerItem.itemId, buyerItem.runeId, buyerItem.equipped, buyerItem.marketListed, buyerItem.acquiredAt]
      );
    });
  }

  async addChatMessage(message: ChatMessage): Promise<void> {
    await this.pool.query(
      `INSERT INTO chat_messages (id, user_id, username, text, guild_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [message.id, message.userId, message.username, message.text, message.guildId, message.createdAt]
    );
  }

  async listChatMessages(limit: number): Promise<ChatMessage[]> {
    const result = await this.pool.query<ChatRow>(
      `SELECT * FROM (
         SELECT * FROM chat_messages WHERE guild_id IS NULL ORDER BY created_at DESC LIMIT $1
       ) recent
       ORDER BY created_at ASC`,
      [limit]
    );
    return result.rows.map(toChatMessage);
  }

  async listGuildChatMessages(guildId: string, limit: number): Promise<ChatMessage[]> {
    const result = await this.pool.query<ChatRow>(
      `SELECT * FROM (
         SELECT * FROM chat_messages WHERE guild_id = $1 ORDER BY created_at DESC LIMIT $2
       ) recent
       ORDER BY created_at ASC`,
      [guildId, limit]
    );
    return result.rows.map(toChatMessage);
  }

  async getShopConfig(): Promise<ShopConfig | null> {
    const result = await this.pool.query<ShopConfigRow>('SELECT * FROM shop_config WHERE id = 1');
    const row = result.rows[0];
    return row ? toShopConfig(row) : null;
  }

  async saveShopConfig(config: ShopConfig): Promise<void> {
    const { items, rotationHours, ...settings } = config;
    await this.pool.query(
      `INSERT INTO shop_config (id, items, rotation_hours, settings)
       VALUES (1, $1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET items = EXCLUDED.items, rotation_hours = EXCLUDED.rotation_hours, settings = EXCLUDED.settings`,
      [JSON.stringify(items), rotationHours, JSON.stringify(settings)]
    );
  }

  async createPayment(payment: PaymentRecord): Promise<void> {
    const reward = getPaymentReward(payment);
    await this.pool.query(
      `INSERT INTO payments
        (id, user_id, provider, package_id, amount_czk, currency, gold_reward, reward_currency, ruby_reward, status, provider_payment_id, created_at, updated_at, paid_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        payment.id,
        payment.userId,
        payment.provider,
        payment.packageId,
        payment.amountCzk,
        payment.currency,
        payment.goldReward,
        reward.currency,
        reward.currency === 'rubies' ? reward.amount : 0,
        payment.status,
        payment.providerPaymentId,
        payment.createdAt,
        payment.updatedAt,
        payment.paidAt
      ]
    );
  }

  async savePayment(payment: PaymentRecord): Promise<void> {
    await this.pool.query(
      `UPDATE payments SET
        provider_payment_id = $2,
        status = $3,
        updated_at = $4,
        paid_at = $5
       WHERE id = $1`,
      [payment.id, payment.providerPaymentId, payment.status, payment.updatedAt, payment.paidAt]
    );
  }

  async findPaymentById(id: string): Promise<PaymentRecord | null> {
    const result = await this.pool.query<PaymentRow>('SELECT * FROM payments WHERE id = $1', [id]);
    const row = result.rows[0];
    return row ? toPayment(row) : null;
  }

  async findPaymentByProviderPaymentId(provider: PaymentRecord['provider'], providerPaymentId: string): Promise<PaymentRecord | null> {
    const result = await this.pool.query<PaymentRow>(
      'SELECT * FROM payments WHERE provider = $1 AND provider_payment_id = $2',
      [provider, providerPaymentId]
    );
    const row = result.rows[0];
    return row ? toPayment(row) : null;
  }

  async listPaymentsByUserId(userId: string, limit = 20): Promise<PaymentRecord[]> {
    const result = await this.pool.query<PaymentRow>(
      'SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
      [userId, limit]
    );
    return result.rows.map(toPayment);
  }

  async listPayments(limit = 50): Promise<PaymentRecord[]> {
    const result = await this.pool.query<PaymentRow>(
      'SELECT * FROM payments ORDER BY created_at DESC LIMIT $1',
      [limit]
    );
    return result.rows.map(toPayment);
  }

  async updatePaymentStatus(paymentId: string, providerPaymentId: string, status: 'failed' | 'cancelled'): Promise<PaymentRecord | null> {
    const result = await this.pool.query<PaymentRow>(
      `UPDATE payments SET status = $3, updated_at = now()
       WHERE id = $1 AND provider_payment_id = $2 AND status = 'pending'
       RETURNING *`,
      [paymentId, providerPaymentId, status]
    );
    const row = result.rows[0];
    return row ? toPayment(row) : null;
  }

  async completePayment(paymentId: string, providerPaymentId: string): Promise<{ payment: PaymentRecord; player: Player } | null> {
    return this.transaction(async (client) => {
      const paymentResult = await client.query<PaymentRow>('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [paymentId]);
      const row = paymentResult.rows[0];
      if (!row || row.status !== 'pending' || row.provider_payment_id !== providerPaymentId) {
        return null;
      }
      const reward = getPaymentReward({
        goldReward: row.gold_reward,
        rubyReward: row.ruby_reward,
        rewardCurrency: row.reward_currency
      });
      const playerResult = reward.currency === 'rubies'
        ? await client.query<PlayerRow>(
          'UPDATE players SET rubies = rubies + $2 WHERE user_id = $1 RETURNING *',
          [row.user_id, reward.amount]
        )
        : await client.query<PlayerRow>(
          'UPDATE players SET gold = gold + $2 WHERE user_id = $1 RETURNING *',
          [row.user_id, reward.amount]
        );
      const playerRow = playerResult.rows[0];
      if (!playerRow) {
        return null;
      }
      const paidAt = new Date().toISOString();
      await client.query(
        `UPDATE payments SET status = 'paid', updated_at = $2, paid_at = $2 WHERE id = $1`,
        [paymentId, paidAt]
      );
      return {
        payment: { ...toPayment(row), status: 'paid', updatedAt: paidAt, paidAt },
        player: toPlayer(playerRow)
      };
    });
  }

  async createApiKey(key: StoredApiKey): Promise<void> {
    await this.pool.query(
      `INSERT INTO api_keys (id, user_id, name, key_hash, scopes, created_at, last_used_at, revoked_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [key.id, key.userId, key.name, key.keyHash, JSON.stringify(key.scopes), key.createdAt, key.lastUsedAt, key.revokedAt]
    );
  }

  async findApiKeyByHash(keyHash: string): Promise<StoredApiKey | null> {
    const result = await this.pool.query<ApiKeyRow>('SELECT * FROM api_keys WHERE key_hash = $1', [keyHash]);
    const row = result.rows[0];
    return row ? toStoredApiKey(row) : null;
  }

  async findApiKeyById(id: string): Promise<StoredApiKey | null> {
    const result = await this.pool.query<ApiKeyRow>('SELECT * FROM api_keys WHERE id = $1', [id]);
    const row = result.rows[0];
    return row ? toStoredApiKey(row) : null;
  }

  async listApiKeysByUserId(userId: string): Promise<StoredApiKey[]> {
    const result = await this.pool.query<ApiKeyRow>(
      'SELECT * FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return result.rows.map(toStoredApiKey);
  }

  async revokeApiKey(id: string, userId: string, revokedAt: string): Promise<StoredApiKey | null> {
    const result = await this.pool.query<ApiKeyRow>(
      `UPDATE api_keys SET revoked_at = $3
       WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
       RETURNING *`,
      [id, userId, revokedAt]
    );
    const row = result.rows[0];
    return row ? toStoredApiKey(row) : null;
  }

  async touchApiKey(id: string, lastUsedAt: string): Promise<void> {
    await this.pool.query(
      'UPDATE api_keys SET last_used_at = $2 WHERE id = $1 AND revoked_at IS NULL',
      [id, lastUsedAt]
    );
  }

  async getPaymentSettings(): Promise<PaymentSettings | null> {
    const result = await this.pool.query<PaymentSettingsRow>('SELECT * FROM payment_settings WHERE id = 1');
    const row = result.rows[0];
    return row ? row.settings : null;
  }

  async savePaymentSettings(settings: PaymentSettings): Promise<void> {
    await this.pool.query(
      `INSERT INTO payment_settings (id, settings, updated_at)
       VALUES (1, $1, now())
       ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = now()`,
      [JSON.stringify(settings)]
    );
  }

  async savePlayerWithRubySpend(player: Player, rubyCost: number, items: InventoryItem[] = []): Promise<boolean> {
    if (!Number.isInteger(rubyCost) || rubyCost < 0) {
      return false;
    }
    return this.transaction(async (client) => {
      const updated = await this.updatePlayer(client, player, rubyCost);
      if (!updated) {
        return false;
      }
      for (const item of items) {
        await client.query(
          `INSERT INTO inventory_items (id, player_id, item_id, rune_id, equipped, market_listed, acquired_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO UPDATE SET item_id = EXCLUDED.item_id, rune_id = EXCLUDED.rune_id, equipped = EXCLUDED.equipped, market_listed = EXCLUDED.market_listed`,
          [item.id, item.playerId, item.itemId, item.runeId, item.equipped, item.marketListed, item.acquiredAt]
        );
      }
      return true;
    });
  }

  private toSafeUser(user: StoredUser): User {
    return {
      id: user.id,
      username: user.username,
      locale: user.locale,
      isAdmin: user.isAdmin,
      createdAt: user.createdAt
    };
  }

  private async upsertTournamentEntry(client: PoolClient, entry: TournamentEntry): Promise<void> {
    await client.query(
      `INSERT INTO tournament_entries
        (tournament_id, player_id, current_round, status, registered_at, completed_at, claimed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (tournament_id, player_id) DO UPDATE SET
        current_round = EXCLUDED.current_round,
        status = EXCLUDED.status,
        completed_at = EXCLUDED.completed_at,
        claimed_at = EXCLUDED.claimed_at`,
      [
        entry.tournamentId,
        entry.playerId,
        entry.currentRound,
        entry.status,
        entry.registeredAt,
        entry.completedAt,
        entry.claimedAt
      ]
    );
  }

  private async updatePlayer(client: PoolClient, player: Player, rubyCost?: number): Promise<boolean> {
    const balanceCheck = rubyCost === undefined ? 'rubies >= 0' : 'rubies >= $28 AND rubies - $28 = $27';
    const rubyAssignment = rubyCost === undefined ? '' : ', rubies = $27';
    const params: unknown[] = [
      player.id,
      player.level,
      player.xp,
      player.gold,
      player.honor,
      player.health,
      player.maxHealth,
      player.attack,
      player.defense,
      player.guildId,
      player.storyChapterIndex,
      JSON.stringify(player.bossWins),
      player.pvpWins,
      player.pvpLosses,
      JSON.stringify(player.daily),
      player.training,
      JSON.stringify(player.tavernQuests),
      JSON.stringify(player.missions),
      player.shopRotation,
      JSON.stringify(player.dungeonRuns),
      JSON.stringify(player.pets),
      JSON.stringify(player.season),
      player.guildContribution,
      JSON.stringify(player.worldEvent),
      JSON.stringify(player.energy),
      player.titleId
    ];
    if (rubyCost !== undefined) {
      params.push(player.rubies, rubyCost);
    }
    const result = await client.query(
      `UPDATE players SET
        level = $2,
        xp = $3,
        gold = $4,
        honor = $5,
        health = $6,
        max_health = $7,
        attack = $8,
        defense = $9,
        guild_id = $10,
        story_chapter_index = $11,
        boss_wins = $12,
        pvp_wins = $13,
        pvp_losses = $14,
        daily = $15,
        training = $16,
        tavern_quests = $17,
        missions = $18,
        shop_rotation = $19,
        dungeon_runs = $20,
        pets = $21,
        season = $22,
        guild_contribution = $23,
        world_event = $24,
        energy = $25,
        title_id = $26${rubyAssignment}
       WHERE id = $1 AND ${balanceCheck}
       RETURNING id`,
      params
    );
    return result.rowCount === 1;
  }

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

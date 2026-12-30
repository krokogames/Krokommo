import type {
  BattleRecord,
  ChatMessage,
  Guild,
  Locale,
  Player,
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
  createGuild(input: CreateGuildData): Promise<Guild>;
  getGuildById(id: string): Promise<Guild | null>;
  addBattle(battle: BattleRecord): Promise<void>;
  listBattles(playerId: string, limit: number): Promise<BattleRecord[]>;
  addChatMessage(message: ChatMessage): Promise<void>;
  listChatMessages(limit: number): Promise<ChatMessage[]>;
}

import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  isLocale,
  storyChapters,
  type BattleRecord,
  type ChatMessage,
  type CreateGuildInput,
  type FightInput,
  type GameState,
  type LoginInput,
  type RegisterInput,
  type UpgradeInput,
  type User
} from '@krokommo/shared';
import { HttpError } from '../errors.js';
import { hashPassword, signToken, verifyPassword } from '../security.js';
import {
  applyLevelUps,
  applyUpgrade,
  battleRewards,
  createOpponent,
  resolveBattle,
  trainPlayer,
  upgradeCost
} from './engine.js';
import type { GameRepository, StoredUser } from './repository.js';

interface ActionResult {
  state: GameState;
}

export class GameService {
  readonly events = new EventEmitter();

  constructor(
    private readonly repository: GameRepository,
    private readonly jwtSecret: string
  ) {
    this.events.setMaxListeners(100);
  }

  async register(input: RegisterInput) {
    const username = input.username?.trim() ?? '';
    const password = input.password ?? '';
    if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(username) || password.length < 8 || !isLocale(input.locale)) {
      throw new HttpError(400, 'invalidInput');
    }
    if (await this.repository.findUserByUsername(username)) {
      throw new HttpError(409, 'usernameTaken');
    }
    const passwordHash = await hashPassword(password);
    const { user } = await this.repository.createAccount({ username, passwordHash, locale: input.locale });
    const token = signToken({ userId: user.id, username: user.username }, this.jwtSecret);
    return { token, user, state: await this.getState(user.id) };
  }

  async login(input: LoginInput) {
    const username = input.username?.trim() ?? '';
    const stored = await this.repository.findUserByUsername(username);
    if (!stored || !(await verifyPassword(input.password ?? '', stored.passwordHash))) {
      throw new HttpError(401, 'invalidCredentials');
    }
    const user = this.toSafeUser(stored);
    const token = signToken({ userId: user.id, username: user.username }, this.jwtSecret);
    return { token, user, state: await this.getState(user.id) };
  }

  async getState(userId: string): Promise<GameState> {
    const player = await this.requirePlayer(userId);
    const guild = player.guildId ? await this.repository.getGuildById(player.guildId) : null;
    const recentBattles = await this.repository.listBattles(player.id, 8);
    return { player, guild, recentBattles };
  }

  async train(userId: string): Promise<ActionResult & { xpGain: number }> {
    const player = await this.requirePlayer(userId);
    const result = trainPlayer(player);
    await this.repository.savePlayers([result.player]);
    return { state: await this.getState(userId), xpGain: result.xpGain };
  }

  async fight(userId: string, input: FightInput): Promise<ActionResult & { battle: BattleRecord }> {
    const attacker = await this.requirePlayer(userId);
    const user = await this.repository.findUserById(userId);
    if (!user) {
      throw new HttpError(404, 'invalidInput');
    }
    let defender;
    let persistentDefender = false;
    if (input.targetPlayerId) {
      const target = await this.repository.getPlayerById(input.targetPlayerId);
      if (!target || target.id === attacker.id) {
        throw new HttpError(400, 'invalidInput');
      }
      defender = target;
      persistentDefender = true;
    } else {
      defender = createOpponent(attacker, user.locale);
    }

    const outcome = resolveBattle(attacker, defender);
    const attackerWon = outcome.winnerId === attacker.id;
    const rewards = battleRewards(attacker, defender, attackerWon);
    let updatedAttacker = applyLevelUps({
      ...attacker,
      xp: attacker.xp + rewards.xp,
      gold: attacker.gold + rewards.gold,
      honor: attacker.honor + rewards.honor,
      health: attacker.maxHealth
    });
    const playersToSave = [updatedAttacker];

    if (persistentDefender) {
      const defenderRewards = battleRewards(defender, attacker, !attackerWon);
      const updatedDefender = applyLevelUps({
        ...defender,
        xp: defender.xp + defenderRewards.xp,
        gold: defender.gold + defenderRewards.gold,
        honor: defender.honor + defenderRewards.honor,
        health: defender.maxHealth
      });
      playersToSave.push(updatedDefender);
    }

    await this.repository.savePlayers(playersToSave);
    const battle: BattleRecord = {
      id: randomUUID(),
      attackerId: attacker.id,
      attackerName: attacker.name,
      defenderId: defender.id,
      defenderName: defender.name,
      winnerId: outcome.winnerId,
      attackerDamage: outcome.attackerDamage,
      defenderDamage: outcome.defenderDamage,
      goldReward: rewards.gold,
      xpReward: rewards.xp,
      honorReward: rewards.honor,
      createdAt: new Date().toISOString()
    };
    await this.repository.addBattle(battle);
    this.events.emit('battle', { userId: updatedAttacker.userId, battle });
    if (persistentDefender) {
      const defenderPlayer = playersToSave.find((player) => player.id === defender.id);
      if (defenderPlayer) {
        this.events.emit('battle', { userId: defenderPlayer.userId, battle });
      }
    }
    updatedAttacker = playersToSave[0];
    return { state: await this.getState(userId), battle };
  }

  async upgrade(userId: string, input: UpgradeInput): Promise<ActionResult & { cost: number }> {
    const player = await this.requirePlayer(userId);
    if (!['attack', 'defense', 'maxHealth'].includes(input.stat)) {
      throw new HttpError(400, 'invalidInput');
    }
    const cost = upgradeCost(player, input.stat);
    if (player.gold < cost) {
      throw new HttpError(400, 'needGold');
    }
    const updated = applyUpgrade(player, input.stat);
    await this.repository.savePlayers([updated]);
    return { state: await this.getState(userId), cost };
  }

  async createGuild(userId: string, input: CreateGuildInput) {
    const player = await this.requirePlayer(userId);
    if (player.guildId) {
      throw new HttpError(400, 'invalidInput');
    }
    const name = input.name?.trim() ?? '';
    const tag = input.tag?.trim().toUpperCase() ?? '';
    const description = input.description?.trim() ?? '';
    if (!/^[a-zA-Z0-9 ČŠŽščžÁ-ž'-]{3,40}$/u.test(name) || !/^[A-Z0-9]{2,5}$/.test(tag) || description.length > 280) {
      throw new HttpError(400, 'invalidInput');
    }
    const guild = await this.repository.createGuild({ name, tag, description, ownerUserId: userId });
    return { state: await this.getState(userId), guild };
  }

  async advanceStory(userId: string) {
    const player = await this.requirePlayer(userId);
    const user = await this.repository.findUserById(userId);
    if (!user) {
      throw new HttpError(404, 'invalidInput');
    }
    const chapters = storyChapters[user.locale];
    const chapter = chapters[player.storyChapterIndex];
    if (!chapter) {
      throw new HttpError(400, 'invalidInput');
    }
    if (player.xp < chapter.requiredXp || player.honor < chapter.requiredHonor) {
      throw new HttpError(400, 'invalidInput');
    }
    const updated = {
      ...player,
      gold: player.gold + chapter.rewardGold,
      storyChapterIndex: player.storyChapterIndex + 1
    };
    await this.repository.savePlayers([updated]);
    this.events.emit('story', { userId, chapterIndex: updated.storyChapterIndex });
    return { state: await this.getState(userId) };
  }

  async addChatMessage(userId: string, text: string): Promise<ChatMessage> {
    const user = await this.repository.findUserById(userId);
    const cleanText = text?.trim() ?? '';
    if (!user || cleanText.length === 0 || cleanText.length > 280) {
      throw new HttpError(400, 'invalidInput');
    }
    const message: ChatMessage = {
      id: randomUUID(),
      userId: user.id,
      username: user.username,
      text: cleanText,
      createdAt: new Date().toISOString()
    };
    await this.repository.addChatMessage(message);
    return message;
  }

  async listChatMessages(): Promise<ChatMessage[]> {
    return this.repository.listChatMessages(50);
  }

  private async requirePlayer(userId: string) {
    const player = await this.repository.getPlayerByUserId(userId);
    if (!player) {
      throw new HttpError(404, 'invalidInput');
    }
    return player;
  }

  private toSafeUser(stored: StoredUser): User {
    return {
      id: stored.id,
      username: stored.username,
      locale: stored.locale,
      createdAt: stored.createdAt
    };
  }
}

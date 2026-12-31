import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  isLocale,
  shopItems,
  storyChapters,
  achievementDefinitions,
  bossDefinitions,
  dailyLoginReward,
  dailyTaskDefinitions,
  getBossDefinition,
  getRankForPlayer,
  getCraftingRecipe,
  getMissionTemplate,
  getTournamentDefinition,
  tournamentDefinitions,
  type BattleRecord,
  type AchievementDefinition,
  type DailyState,
  type DailyTaskType,
  type ChatMessage,
  type CreateGuildInput,
  type FightInput,
  type GameState,
  type InventoryItem,
  type LoginInput,
  type Mission,
  type Player,
  type RegisterInput,
  type ShopConfig,
  type TournamentDefinition,
  type TournamentEntry,
  type TournamentState,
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
  upgradeCost
} from './engine.js';
import { addItemBonuses, removeItemBonuses } from './itemEngine.js';
import { createBoss } from './bossEngine.js';
import { generateTavernQuest, generateTavernQuests } from './tavernEngine.js';
import { generateShopRotation } from './shopEngine.js';
import { generateMissions } from './missionEngine.js';
import { createTournamentOpponent } from './tournamentEngine.js';
import type { GameRepository, StoredUser } from './repository.js';

interface ActionResult {
  state: GameState;
}

const defaultShopConfig: ShopConfig = {
  items: shopItems,
  rotationHours: 5,
  trainingDurationMinutes: 60,
  trainingRewardXp: 60,
  trainingRewardGold: 25,
  tavernQuestCount: 3,
  tavernMinDurationMinutes: 5,
  tavernMaxDurationMinutes: 30,
  arenaEnabled: true,
  tavernEnabled: true,
  registrationEnabled: true
};

export class GameService {
  readonly events = new EventEmitter();
  private config: ShopConfig | null = null;

  constructor(
    private readonly repository: GameRepository,
    private readonly jwtSecret: string,
    private readonly now: () => Date = () => new Date(),
    private readonly random: () => number = Math.random
  ) {
    this.events.setMaxListeners(100);
  }

  async initialize(): Promise<void> {
    await this.getConfig();
  }

  async isAdmin(userId: string): Promise<boolean> {
    const user = await this.repository.findUserById(userId);
    return Boolean(user?.isAdmin);
  }

  async getAdminConfig(): Promise<ShopConfig> {
    return this.getConfig();
  }

  async saveAdminConfig(config: ShopConfig): Promise<void> {
    if (!Array.isArray(config.items) || config.rotationHours < 1 || config.rotationHours > 168) {
      throw new HttpError(400, 'invalidInput');
    }
    for (const item of config.items) {
      if (!item.id || !item.name?.en || !item.name?.cs || item.price < 0) {
        throw new HttpError(400, 'invalidInput');
      }
    }
    this.config = config;
    await this.repository.saveShopConfig(config);
  }

  private async getConfig(): Promise<ShopConfig> {
    if (!this.config) {
      const stored = await this.repository.getShopConfig();
      if (stored) {
        this.config = { ...defaultShopConfig, ...stored };
      } else {
        this.config = defaultShopConfig;
        await this.repository.saveShopConfig(this.config);
      }
    }
    return this.config;
  }

  async register(input: RegisterInput) {
    const config = await this.getConfig();
    if (!config.registrationEnabled) {
      throw new HttpError(503, 'registrationDisabled');
    }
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
    const config = await this.getConfig();
    let player = await this.requirePlayer(userId);
    let changed = false;
    const today = this.now().toISOString().slice(0, 10);
    if (!player.tavernQuests?.length || player.tavernQuests.some((quest) => !quest.durationMinutes)) {
      player = {
        ...player,
        tavernQuests: generateTavernQuests(this.random, config.items, config.tavernQuestCount, {
          min: config.tavernMinDurationMinutes,
          max: config.tavernMaxDurationMinutes
        })
      };
      changed = true;
    }
    if (!player.missions?.length) {
      player = { ...player, missions: generateMissions() };
      changed = true;
    }
    if (!player.daily || player.daily.date !== today) {
      player = {
        ...player,
        daily: { date: today, battles: 0, crafts: 0, missions: 0, loginClaimed: false, claimedTasks: [] }
      };
      changed = true;
    }
    if (!player.shopRotation || new Date(player.shopRotation.finishesAt).getTime() <= this.now().getTime()) {
      const startedAt = this.now();
      player = {
        ...player,
        shopRotation: {
          startedAt: startedAt.toISOString(),
          finishesAt: new Date(startedAt.getTime() + config.rotationHours * 60 * 60 * 1000).toISOString(),
          itemIds: generateShopRotation(this.random, config.items)
        }
      };
      changed = true;
    }
    if (changed) {
      await this.repository.savePlayers([player]);
    }
    const guild = player.guildId ? await this.repository.getGuildById(player.guildId) : null;
    const recentBattles = await this.repository.listBattles(player.id, 8);
    const inventory = await this.repository.listInventory(player.id);
    const tournaments = await this.getTournamentsForPlayer(player);
    const claimedAchievements = await this.repository.listAchievementClaims(player.id);
    const achievements = achievementDefinitions.map((definition) => ({
      definition,
      completed: this.isAchievementCompleted(definition, player),
      claimed: claimedAchievements.includes(definition.id)
    }));
    const rank = getRankForPlayer(player);
    const marketListings = (await this.repository.listMarketListings()).flatMap((listing) => {
      const item = this.findItem(config, listing.itemId);
      return item ? [{ ...listing, price: item.price }] : [];
    });
    const guilds = await this.repository.listGuilds();
    const players = await this.repository.listPlayers();
    const bosses = bossDefinitions.map((definition) => ({
      definition,
      wins: player.bossWins[definition.id] ?? 0
    }));
    const leaderboard = [...players]
      .sort((a, b) => b.pvpWins - a.pvpWins || b.honor - a.honor || b.level - a.level)
      .slice(0, 10);
    const dailyTasks = dailyTaskDefinitions.map((definition) => {
      const progress = definition.type === 'battle'
        ? player.daily?.battles ?? 0
        : definition.type === 'craft'
          ? player.daily?.crafts ?? 0
          : player.daily?.missions ?? 0;
      return {
        definition,
        progress,
        completed: progress >= definition.required,
        claimed: player.daily?.claimedTasks.includes(definition.id) ?? false
      };
    });
    const dailyLoginClaimed = player.daily?.loginClaimed ?? false;
    return { player, guild, recentBattles, tournaments, achievements, rank, marketListings, guilds, players, bosses, leaderboard, dailyTasks, dailyLoginClaimed, inventory, items: config.items, shopRotationHours: config.rotationHours, config };
  }

  async getTournaments(userId: string): Promise<TournamentState[]> {
    return this.getTournamentsForPlayer(await this.requirePlayer(userId));
  }

  async startTraining(userId: string): Promise<ActionResult> {
    const config = await this.getConfig();
    const player = await this.requirePlayer(userId);
    if (player.training) {
      if (new Date(player.training.finishesAt).getTime() > this.now().getTime()) {
        throw new HttpError(400, 'trainingAlreadyActive');
      }
      throw new HttpError(400, 'trainingRewardPending');
    }
    const startedAt = this.now();
    const training = {
      startedAt: startedAt.toISOString(),
      finishesAt: new Date(startedAt.getTime() + config.trainingDurationMinutes * 60 * 1000).toISOString(),
      rewardXp: config.trainingRewardXp,
      rewardGold: config.trainingRewardGold
    };
    await this.repository.savePlayers([{ ...player, training }]);
    return { state: await this.getState(userId) };
  }

  async claimTraining(userId: string): Promise<ActionResult & { rewardXp: number; rewardGold: number }> {
    const player = await this.requirePlayer(userId);
    const training = player.training;
    if (!training) {
      throw new HttpError(400, 'invalidInput');
    }
    if (new Date(training.finishesAt).getTime() > this.now().getTime()) {
      throw new HttpError(400, 'trainingNotFinished');
    }
    const updated = applyLevelUps({
      ...player,
      xp: player.xp + training.rewardXp,
      gold: player.gold + training.rewardGold,
      training: null
    });
    await this.repository.savePlayers([updated]);
    return {
      state: await this.getState(userId),
      rewardXp: training.rewardXp,
      rewardGold: training.rewardGold
    };
  }

  async startTavernQuest(userId: string, questId: string): Promise<ActionResult> {
    const config = await this.getConfig();
    if (!config.tavernEnabled) {
      throw new HttpError(403, 'tavernDisabled');
    }
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const quest = player.tavernQuests.find((candidate) => candidate.id === questId);
    if (!quest) {
      throw new HttpError(400, 'invalidInput');
    }
    if (quest.startedAt) {
      if (quest.finishesAt && new Date(quest.finishesAt).getTime() > this.now().getTime()) {
        throw new HttpError(400, 'questAlreadyActive');
      }
      throw new HttpError(400, 'questRewardPending');
    }
    const startedAt = this.now();
    const updatedQuest = {
      ...quest,
      startedAt: startedAt.toISOString(),
      finishesAt: new Date(startedAt.getTime() + quest.durationMinutes * 60 * 1000).toISOString()
    };
    await this.repository.savePlayers([{
      ...player,
      tavernQuests: player.tavernQuests.map((candidate) => candidate.id === questId ? updatedQuest : candidate)
    }]);
    return { state: await this.getState(userId) };
  }

  async completeTavernQuest(userId: string, questId: string): Promise<ActionResult> {
    const config = await this.getConfig();
    if (!config.tavernEnabled) {
      throw new HttpError(403, 'tavernDisabled');
    }
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const quest = player.tavernQuests.find((candidate) => candidate.id === questId);
    if (!quest) {
      throw new HttpError(400, 'invalidInput');
    }
    if (!quest.startedAt || !quest.finishesAt) {
      throw new HttpError(400, 'questNotStarted');
    }
    if (new Date(quest.finishesAt).getTime() > this.now().getTime()) {
      throw new HttpError(400, 'questNotFinished');
    }
    let inventory = await this.repository.listInventory(player.id);
    if (quest.itemRewardId) {
      const item = this.findItem(config, quest.itemRewardId);
      if (item) {
        inventory = [...inventory, {
          id: randomUUID(),
          playerId: player.id,
          itemId: item.id,
          equipped: false,
          marketListed: false,
          acquiredAt: this.now().toISOString()
        }];
      }
    }
    const updated = applyLevelUps({
      ...player,
      xp: player.xp + quest.rewardXp,
      gold: player.gold + quest.rewardGold,
      tavernQuests: [
        ...player.tavernQuests.filter((candidate) => candidate.id !== questId),
        generateTavernQuest(this.random, config.items, {
          min: config.tavernMinDurationMinutes,
          max: config.tavernMaxDurationMinutes
        })
      ]
    });
    await this.repository.savePlayerAndInventory(updated, inventory);
    return { state: await this.getState(userId) };
  }

  async startMission(userId: string, missionId: string): Promise<ActionResult> {
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const mission = player.missions.find((candidate) => candidate.id === missionId);
    if (!mission) {
      throw new HttpError(400, 'invalidInput');
    }
    if (mission.status === 'active') {
      throw new HttpError(400, 'questAlreadyActive');
    }
    if (mission.status === 'completed') {
      throw new HttpError(400, 'questRewardPending');
    }
    if (mission.status === 'claimed') {
      throw new HttpError(400, 'questAlreadyClaimed');
    }
    const template = getMissionTemplate(mission.templateId);
    if (!template) {
      throw new HttpError(400, 'invalidInput');
    }
    const startedAt = this.now();
    const updatedMission: Mission = {
      ...mission,
      status: 'active',
      startedAt: startedAt.toISOString(),
      finishedAt: new Date(startedAt.getTime() + template.durationMinutes * 60 * 1000).toISOString()
    };
    await this.repository.savePlayers([{
      ...player,
      missions: player.missions.map((candidate) => candidate.id === missionId ? updatedMission : candidate)
    }]);
    return { state: await this.getState(userId) };
  }

  async completeMission(userId: string, missionId: string): Promise<ActionResult> {
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const mission = player.missions.find((candidate) => candidate.id === missionId);
    if (!mission) {
      throw new HttpError(400, 'invalidInput');
    }
    if (mission.status === 'available') {
      throw new HttpError(400, 'questNotStarted');
    }
    if (mission.status === 'claimed') {
      throw new HttpError(400, 'questAlreadyClaimed');
    }
    if (mission.status === 'completed') {
      throw new HttpError(400, 'questRewardPending');
    }
    if (!mission.finishedAt || new Date(mission.finishedAt).getTime() > this.now().getTime()) {
      throw new HttpError(400, 'questNotFinished');
    }
    const updatedMission: Mission = {
      ...mission,
      status: 'completed',
      completedAt: this.now().toISOString()
    };
    await this.repository.savePlayers([this.incrementDaily({
      ...player,
      missions: player.missions.map((candidate) => candidate.id === missionId ? updatedMission : candidate)
    }, 'mission')]);
    return { state: await this.getState(userId) };
  }

  async claimMission(userId: string, missionId: string): Promise<ActionResult & {
    rewardXp: number;
    rewardGold: number;
    rewardHonor: number;
  }> {
    const player = await this.requirePlayer(userId);
    const mission = player.missions.find((candidate) => candidate.id === missionId);
    if (!mission) {
      throw new HttpError(400, 'invalidInput');
    }
    if (mission.status === 'claimed') {
      throw new HttpError(400, 'questAlreadyClaimed');
    }
    if (mission.status !== 'completed') {
      throw new HttpError(400, 'questRewardPending');
    }
    const template = getMissionTemplate(mission.templateId);
    if (!template) {
      throw new HttpError(400, 'invalidInput');
    }
    const updatedPlayer = applyLevelUps({
      ...player,
      xp: player.xp + template.rewardXp,
      gold: player.gold + template.rewardGold,
      honor: player.honor + template.rewardHonor
    });
    const updatedMission: Mission = {
      ...mission,
      status: 'claimed',
      claimedAt: this.now().toISOString()
    };
    await this.repository.savePlayers([{
      ...updatedPlayer,
      missions: player.missions.map((candidate) => candidate.id === missionId ? updatedMission : candidate)
    }]);
    return {
      state: await this.getState(userId),
      rewardXp: template.rewardXp,
      rewardGold: template.rewardGold,
      rewardHonor: template.rewardHonor
    };
  }

  async guildWar(userId: string, input: FightInput): Promise<ActionResult & { battle: BattleRecord }> {
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const attacker = await this.requirePlayer(userId);
    if (attacker.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    if (!attacker.guildId) {
      throw new HttpError(400, 'noGuild');
    }
    const attackerGuild = await this.repository.getGuildById(attacker.guildId);
    const targetGuild = input.targetGuildId ? await this.repository.getGuildById(input.targetGuildId) : null;
    if (!attackerGuild || !targetGuild || targetGuild.id === attackerGuild.id) {
      throw new HttpError(400, 'invalidInput');
    }
    const defender = await this.repository.getPlayerByUserId(targetGuild.ownerUserId);
    if (!defender || defender.id === attacker.id) {
      throw new HttpError(400, 'invalidInput');
    }

    const outcome = resolveBattle(attacker, defender, this.random);
    const attackerWon = outcome.winnerId === attacker.id;
    const attackerRewards = battleRewards(attacker, defender, attackerWon);
    const defenderRewards = battleRewards(defender, attacker, !attackerWon);
    let updatedAttacker = applyLevelUps({
      ...attacker,
      xp: attacker.xp + attackerRewards.xp,
      gold: attacker.gold + attackerRewards.gold,
      honor: attacker.honor + attackerRewards.honor,
      pvpWins: attacker.pvpWins + (attackerWon ? 1 : 0),
      pvpLosses: attacker.pvpLosses + (attackerWon ? 0 : 1),
      health: attacker.maxHealth
    });
    updatedAttacker = attackerWon ? this.incrementDaily(updatedAttacker, 'battle') : updatedAttacker;
    let updatedDefender = applyLevelUps({
      ...defender,
      xp: defender.xp + defenderRewards.xp,
      gold: defender.gold + defenderRewards.gold,
      honor: defender.honor + defenderRewards.honor,
      pvpWins: defender.pvpWins + (attackerWon ? 0 : 1),
      pvpLosses: defender.pvpLosses + (attackerWon ? 1 : 0),
      health: defender.maxHealth
    });
    updatedDefender = !attackerWon ? this.incrementDaily(updatedDefender, 'battle') : updatedDefender;
    const updatedAttackerGuild = {
      ...attackerGuild,
      warsWon: attackerGuild.warsWon + (attackerWon ? 1 : 0),
      warsLost: attackerGuild.warsLost + (attackerWon ? 0 : 1)
    };
    const updatedTargetGuild = {
      ...targetGuild,
      warsWon: targetGuild.warsWon + (attackerWon ? 0 : 1),
      warsLost: targetGuild.warsLost + (attackerWon ? 1 : 0)
    };
    await this.repository.savePlayers([updatedAttacker, updatedDefender]);
    await this.repository.saveGuild(updatedAttackerGuild);
    await this.repository.saveGuild(updatedTargetGuild);

    const battle: BattleRecord = {
      id: randomUUID(),
      attackerId: attacker.id,
      attackerName: attacker.name,
      defenderId: defender.id,
      defenderName: defender.name,
      winnerId: outcome.winnerId,
      attackerDamage: outcome.attackerDamage,
      defenderDamage: outcome.defenderDamage,
      goldReward: attackerRewards.gold,
      xpReward: attackerRewards.xp,
      honorReward: attackerRewards.honor,
      createdAt: this.now().toISOString()
    };
    await this.repository.addBattle(battle);
    this.events.emit('battle', { userId: updatedAttacker.userId, battle });
    this.events.emit('battle', { userId: updatedDefender.userId, battle });
    return { state: await this.getState(userId), battle };
  }

  async fightBoss(userId: string, bossId: string): Promise<ActionResult & { battle: BattleRecord }> {
    const definition = getBossDefinition(bossId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const user = await this.repository.findUserById(userId);
    if (!user) {
      throw new HttpError(404, 'invalidInput');
    }
    const boss = createBoss(player, definition, user.locale);
    const outcome = resolveBattle(player, boss, this.random);
    const won = outcome.winnerId === player.id;
    const rewards = won
      ? { gold: definition.rewardGold, xp: definition.rewardXp, honor: definition.rewardHonor }
      : { gold: 0, xp: 0, honor: 0 };
    const updated = applyLevelUps({
      ...player,
      xp: player.xp + rewards.xp,
      gold: player.gold + rewards.gold,
      honor: player.honor + rewards.honor,
      bossWins: {
        ...player.bossWins,
        [definition.id]: (player.bossWins[definition.id] ?? 0) + (won ? 1 : 0)
      },
      health: player.maxHealth
    });
    const updatedPlayer = won ? this.incrementDaily(updated, 'battle') : updated;
    await this.repository.savePlayers([updatedPlayer]);
    const battle: BattleRecord = {
      id: randomUUID(),
      attackerId: player.id,
      attackerName: player.name,
      defenderId: boss.id,
      defenderName: boss.name,
      winnerId: outcome.winnerId,
      attackerDamage: outcome.attackerDamage,
      defenderDamage: outcome.defenderDamage,
      goldReward: rewards.gold,
      xpReward: rewards.xp,
      honorReward: rewards.honor,
      createdAt: this.now().toISOString()
    };
    await this.repository.addBattle(battle);
    this.events.emit('battle', { userId, battle });
    return { state: await this.getState(userId), battle };
  }

  async fight(userId: string, input: FightInput): Promise<ActionResult & { battle: BattleRecord }> {
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const attacker = await this.requirePlayer(userId);
    if (attacker.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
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

    if (persistentDefender && defender.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }

    const outcome = resolveBattle(attacker, defender);
    const attackerWon = outcome.winnerId === attacker.id;
    const rewards = battleRewards(attacker, defender, attackerWon);
    let updatedAttacker = applyLevelUps({
      ...attacker,
      xp: attacker.xp + rewards.xp,
      gold: attacker.gold + rewards.gold,
      honor: attacker.honor + rewards.honor,
      pvpWins: attacker.pvpWins + (persistentDefender && attackerWon ? 1 : 0),
      pvpLosses: attacker.pvpLosses + (persistentDefender && !attackerWon ? 1 : 0),
      health: attacker.maxHealth
    });
    updatedAttacker = attackerWon ? this.incrementDaily(updatedAttacker, 'battle') : updatedAttacker;
    const playersToSave = [updatedAttacker];

    if (persistentDefender) {
      const defenderRewards = battleRewards(defender, attacker, !attackerWon);
      let updatedDefender = applyLevelUps({
        ...defender,
        xp: defender.xp + defenderRewards.xp,
        gold: defender.gold + defenderRewards.gold,
        honor: defender.honor + defenderRewards.honor,
        pvpWins: defender.pvpWins + (attackerWon ? 0 : 1),
        pvpLosses: defender.pvpLosses + (attackerWon ? 1 : 0),
        health: defender.maxHealth
      });
      updatedDefender = !attackerWon ? this.incrementDaily(updatedDefender, 'battle') : updatedDefender;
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

  async registerTournament(userId: string, tournamentId: string): Promise<ActionResult> {
    const definition = this.requireTournament(tournamentId);
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const existing = await this.repository.getTournamentEntry(definition.id, player.id);
    if (existing) {
      if (existing.status === 'claimed') {
        throw new HttpError(400, 'tournamentAlreadyClaimed');
      }
      throw new HttpError(400, 'tournamentAlreadyRegistered');
    }
    const entry: TournamentEntry = {
      tournamentId: definition.id,
      playerId: player.id,
      currentRound: 0,
      status: 'registered',
      registeredAt: this.now().toISOString(),
      completedAt: null,
      claimedAt: null
    };
    await this.repository.saveTournamentEntry(entry);
    return { state: await this.getState(userId) };
  }

  async fightTournament(userId: string, tournamentId: string): Promise<ActionResult & { battle: BattleRecord }> {
    const definition = this.requireTournament(tournamentId);
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const attacker = await this.requirePlayer(userId);
    if (attacker.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const entry = await this.repository.getTournamentEntry(definition.id, attacker.id);
    if (!entry) {
      throw new HttpError(400, 'tournamentNotRegistered');
    }
    if (entry.status === 'claimed') {
      throw new HttpError(400, 'tournamentAlreadyClaimed');
    }
    if (entry.status === 'completed' || entry.currentRound >= definition.rounds) {
      throw new HttpError(400, 'tournamentRewardPending');
    }
    const user = await this.repository.findUserById(userId);
    if (!user) {
      throw new HttpError(404, 'invalidInput');
    }
    const defender = createTournamentOpponent(attacker, user.locale, entry.currentRound);
    const outcome = resolveBattle(attacker, defender, this.random);
    const won = outcome.winnerId === attacker.id;
    const currentRound = won ? entry.currentRound + 1 : 0;
    const completed = won && currentRound >= definition.rounds;
    const updatedEntry: TournamentEntry = {
      ...entry,
      currentRound,
      status: completed ? 'completed' : 'registered',
      completedAt: completed ? this.now().toISOString() : null,
      claimedAt: null
    };
    await this.repository.saveTournamentEntry(updatedEntry);
    if (won) {
      await this.repository.savePlayers([this.incrementDaily(attacker, 'battle')]);
    }
    const battle: BattleRecord = {
      id: randomUUID(),
      attackerId: attacker.id,
      attackerName: attacker.name,
      defenderId: defender.id,
      defenderName: defender.name,
      winnerId: outcome.winnerId,
      attackerDamage: outcome.attackerDamage,
      defenderDamage: outcome.defenderDamage,
      goldReward: 0,
      xpReward: 0,
      honorReward: 0,
      createdAt: this.now().toISOString()
    };
    await this.repository.addBattle(battle);
    this.events.emit('battle', { userId, battle });
    return { state: await this.getState(userId), battle };
  }

  async claimTournament(userId: string, tournamentId: string): Promise<ActionResult & {
    rewardGold: number;
    rewardXp: number;
    rewardHonor: number;
  }> {
    const definition = this.requireTournament(tournamentId);
    const player = await this.requirePlayer(userId);
    const entry = await this.repository.getTournamentEntry(definition.id, player.id);
    if (!entry) {
      throw new HttpError(400, 'tournamentNotRegistered');
    }
    if (entry.status === 'claimed') {
      throw new HttpError(400, 'tournamentAlreadyClaimed');
    }
    if (entry.status !== 'completed' || entry.currentRound < definition.rounds) {
      throw new HttpError(400, 'tournamentRewardPending');
    }
    const updatedPlayer = applyLevelUps({
      ...player,
      xp: player.xp + definition.rewardXp,
      gold: player.gold + definition.rewardGold,
      honor: player.honor + definition.rewardHonor
    });
    const updatedEntry: TournamentEntry = {
      ...entry,
      status: 'claimed',
      claimedAt: this.now().toISOString()
    };
    await this.repository.saveTournamentClaim(updatedPlayer, updatedEntry);
    return {
      state: await this.getState(userId),
      rewardGold: definition.rewardGold,
      rewardXp: definition.rewardXp,
      rewardHonor: definition.rewardHonor
    };
  }

  async setMarketListing(userId: string, inventoryItemId: string, listed: boolean): Promise<ActionResult> {
    const config = await this.getConfig();
    const player = await this.requirePlayer(userId);
    const inventory = await this.repository.listInventory(player.id);
    const target = inventory.find((item) => item.id === inventoryItemId);
    if (!target || (listed && target.equipped) || !this.findItem(config, target.itemId)) {
      throw new HttpError(400, 'invalidInput');
    }
    const updatedInventory = inventory.map((item) => item.id === inventoryItemId
      ? { ...item, marketListed: listed }
      : item);
    await this.repository.savePlayerAndInventory(player, updatedInventory);
    this.events.emit('market', {});
    return { state: await this.getState(userId) };
  }

  async buyMarketItem(userId: string, inventoryItemId: string): Promise<ActionResult> {
    const config = await this.getConfig();
    const buyer = await this.requirePlayer(userId);
    const listing = await this.repository.getMarketListing(inventoryItemId);
    if (!listing || listing.sellerPlayerId === buyer.id) {
      throw new HttpError(400, 'invalidInput');
    }
    const seller = await this.repository.getPlayerById(listing.sellerPlayerId);
    const item = this.findItem(config, listing.itemId);
    if (!seller || !item) {
      throw new HttpError(400, 'invalidInput');
    }
    const sellerInventory = await this.repository.listInventory(seller.id);
    const target = sellerInventory.find((inventoryItem) => inventoryItem.id === inventoryItemId && inventoryItem.marketListed);
    if (!target) {
      throw new HttpError(400, 'invalidInput');
    }
    if (buyer.gold < item.price) {
      throw new HttpError(400, 'needGold');
    }
    const buyerItem: InventoryItem = {
      id: randomUUID(),
      playerId: buyer.id,
      itemId: item.id,
      equipped: false,
      marketListed: false,
      acquiredAt: this.now().toISOString()
    };
    const updatedBuyer = { ...buyer, gold: buyer.gold - item.price };
    const updatedSeller = { ...seller, gold: seller.gold + item.price };
    await this.repository.completeMarketSale(updatedSeller, updatedBuyer, listing, buyerItem);
    this.events.emit('market', {});
    return { state: await this.getState(userId) };
  }

  async claimDailyTask(userId: string, taskId: string): Promise<ActionResult & {
    rewardGold: number;
    rewardXp: number;
    rewardHonor: number;
  }> {
    const state = await this.getState(userId);
    const player = state.player;
    const task = state.dailyTasks.find((candidate) => candidate.definition.id === taskId);
    if (!task) {
      throw new HttpError(404, 'invalidInput');
    }
    if (task.claimed) {
      throw new HttpError(400, 'dailyTaskAlreadyClaimed');
    }
    if (!task.completed) {
      throw new HttpError(400, 'dailyTaskNotCompleted');
    }
    const daily = player.daily;
    if (!daily) {
      throw new HttpError(400, 'invalidInput');
    }
    const definition = task.definition;
    const updatedPlayer = applyLevelUps({
      ...player,
      xp: player.xp + definition.rewardXp,
      gold: player.gold + definition.rewardGold,
      honor: player.honor + definition.rewardHonor,
      daily: { ...daily, claimedTasks: [...daily.claimedTasks, taskId] }
    });
    await this.repository.savePlayers([updatedPlayer]);
    return {
      state: await this.getState(userId),
      rewardGold: definition.rewardGold,
      rewardXp: definition.rewardXp,
      rewardHonor: definition.rewardHonor
    };
  }

  async claimDailyLogin(userId: string): Promise<ActionResult & { rewardGold: number; rewardXp: number }> {
    const state = await this.getState(userId);
    const player = state.player;
    const daily = player.daily;
    if (!daily) {
      throw new HttpError(400, 'invalidInput');
    }
    if (daily.loginClaimed) {
      throw new HttpError(400, 'dailyLoginAlreadyClaimed');
    }
    const updatedPlayer = applyLevelUps({
      ...player,
      xp: player.xp + dailyLoginReward.xp,
      gold: player.gold + dailyLoginReward.gold,
      daily: { ...daily, loginClaimed: true }
    });
    await this.repository.savePlayers([updatedPlayer]);
    return {
      state: await this.getState(userId),
      rewardGold: dailyLoginReward.gold,
      rewardXp: dailyLoginReward.xp
    };
  }

  async claimAchievement(userId: string, achievementId: string): Promise<ActionResult & {
    rewardGold: number;
    rewardXp: number;
    rewardHonor: number;
  }> {
    const definition = achievementDefinitions.find((candidate) => candidate.id === achievementId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const player = await this.requirePlayer(userId);
    const claimed = await this.repository.listAchievementClaims(player.id);
    if (claimed.includes(achievementId)) {
      throw new HttpError(400, 'achievementAlreadyClaimed');
    }
    if (!this.isAchievementCompleted(definition, player)) {
      throw new HttpError(400, 'achievementNotCompleted');
    }
    const updatedPlayer = applyLevelUps({
      ...player,
      xp: player.xp + definition.rewardXp,
      gold: player.gold + definition.rewardGold,
      honor: player.honor + definition.rewardHonor
    });
    await this.repository.saveAchievementClaim(updatedPlayer, achievementId);
    return {
      state: await this.getState(userId),
      rewardGold: definition.rewardGold,
      rewardXp: definition.rewardXp,
      rewardHonor: definition.rewardHonor
    };
  }

  async craftItem(userId: string, recipeId: string): Promise<ActionResult> {
    const recipe = getCraftingRecipe(recipeId);
    if (!recipe) {
      throw new HttpError(404, 'invalidInput');
    }
    const config = await this.getConfig();
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const resultItem = this.findItem(config, recipe.resultItemId);
    if (!resultItem) {
      throw new HttpError(400, 'invalidInput');
    }
    const inventory = await this.repository.listInventory(player.id);
    if (inventory.some((item) => item.itemId === resultItem.id)) {
      throw new HttpError(400, 'alreadyOwned');
    }

    if (recipe.kind === 'craft') {
      if (player.gold < recipe.goldCost) {
        throw new HttpError(400, 'needGold');
      }
      const inventoryItem: InventoryItem = {
        id: randomUUID(),
        playerId: player.id,
        itemId: resultItem.id,
        equipped: false,
        marketListed: false,
        acquiredAt: this.now().toISOString()
      };
      const updated = this.incrementDaily({ ...player, gold: player.gold - recipe.goldCost }, 'craft');
      await this.repository.savePlayerAndInventory(updated, [...inventory, inventoryItem]);
      return { state: await this.getState(userId) };
    }

    const requiredItem = recipe.requiredItemId ? this.findItem(config, recipe.requiredItemId) : null;
    if (!requiredItem) {
      throw new HttpError(400, 'invalidInput');
    }
    const target = inventory.find((item) => item.itemId === requiredItem.id);
    if (!target) {
      throw new HttpError(400, 'itemNotOwned');
    }
    if (target.marketListed) {
      throw new HttpError(400, 'itemListed');
    }
    if (player.gold < recipe.goldCost) {
      throw new HttpError(400, 'needGold');
    }
    let updatedPlayer = { ...player, gold: player.gold - recipe.goldCost };
    if (target.equipped) {
      updatedPlayer = removeItemBonuses(updatedPlayer, requiredItem);
      updatedPlayer = addItemBonuses(updatedPlayer, resultItem);
    }
    const updatedInventory = inventory.map((item) => item.id === target.id
      ? { ...item, itemId: resultItem.id, acquiredAt: this.now().toISOString() }
      : item);
    updatedPlayer = this.incrementDaily(updatedPlayer, 'craft');
    await this.repository.savePlayerAndInventory(updatedPlayer, updatedInventory);
    return { state: await this.getState(userId) };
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

  async buyItem(userId: string, itemId: string): Promise<ActionResult> {
    const config = await this.getConfig();
    const player = (await this.getState(userId)).player;
    const item = this.findItem(config, itemId);
    if (!item) {
      throw new HttpError(400, 'invalidInput');
    }
    if (!player.shopRotation?.itemIds.includes(item.id)) {
      throw new HttpError(400, 'itemNotInShop');
    }
    const inventory = await this.repository.listInventory(player.id);
    if (inventory.some((owned) => owned.itemId === item.id)) {
      throw new HttpError(400, 'alreadyOwned');
    }
    if (player.gold < item.price) {
      throw new HttpError(400, 'needGold');
    }
    const inventoryItem: InventoryItem = {
      id: randomUUID(),
      playerId: player.id,
      itemId: item.id,
      equipped: false,
      marketListed: false,
      acquiredAt: new Date().toISOString()
    };
    const updated = { ...player, gold: player.gold - item.price };
    await this.repository.savePlayerAndInventory(updated, [...inventory, inventoryItem]);
    return { state: await this.getState(userId) };
  }

  async equipItem(userId: string, inventoryItemId: string): Promise<ActionResult> {
    const config = await this.getConfig();
    const player = await this.requirePlayer(userId);
    const inventory = await this.repository.listInventory(player.id);
    const target = inventory.find((item) => item.id === inventoryItemId);
    if (!target) {
      throw new HttpError(400, 'invalidInput');
    }
    if (target.marketListed) {
      throw new HttpError(400, 'itemListed');
    }
    const item = this.findItem(config, target.itemId);
    if (!item) {
      throw new HttpError(400, 'invalidInput');
    }
    if (target.equipped) {
      return { state: await this.getState(userId) };
    }
    const sameSlot = inventory.filter((candidate) => {
      const definition = this.findItem(config, candidate.itemId);
      return candidate.equipped && candidate.id !== target.id && definition?.slot === item.slot;
    });
    let updated = player;
    for (const equipped of sameSlot) {
      const definition = this.findItem(config, equipped.itemId);
      if (definition) {
        updated = removeItemBonuses(updated, definition);
      }
    }
    updated = addItemBonuses(updated, item);
    const updatedInventory = inventory.map((candidate) => {
      if (candidate.id === target.id) {
        return { ...candidate, equipped: true };
      }
      if (sameSlot.some((equipped) => equipped.id === candidate.id)) {
        return { ...candidate, equipped: false };
      }
      return candidate;
    });
    await this.repository.savePlayerAndInventory(updated, updatedInventory);
    return { state: await this.getState(userId) };
  }

  async unequipItem(userId: string, inventoryItemId: string): Promise<ActionResult> {
    const config = await this.getConfig();
    const player = await this.requirePlayer(userId);
    const inventory = await this.repository.listInventory(player.id);
    const target = inventory.find((item) => item.id === inventoryItemId);
    if (!target) {
      throw new HttpError(400, 'invalidInput');
    }
    const item = this.findItem(config, target.itemId);
    if (!item) {
      throw new HttpError(400, 'invalidInput');
    }
    if (!target.equipped) {
      return { state: await this.getState(userId) };
    }
    const updated = removeItemBonuses(player, item);
    const updatedInventory = inventory.map((candidate) => {
      return candidate.id === target.id ? { ...candidate, equipped: false } : candidate;
    });
    await this.repository.savePlayerAndInventory(updated, updatedInventory);
    return { state: await this.getState(userId) };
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
      guildId: null,
      createdAt: new Date().toISOString()
    };
    await this.repository.addChatMessage(message);
    return message;
  }

  async listChatMessages(): Promise<ChatMessage[]> {
    return this.repository.listChatMessages(50);
  }

  async addGuildChatMessage(userId: string, text: string): Promise<ChatMessage> {
    const user = await this.repository.findUserById(userId);
    const player = await this.repository.getPlayerByUserId(userId);
    const cleanText = text?.trim() ?? '';
    if (!user || !player?.guildId || cleanText.length === 0 || cleanText.length > 280) {
      throw new HttpError(400, 'invalidInput');
    }
    const message: ChatMessage = {
      id: randomUUID(),
      userId: user.id,
      username: user.username,
      text: cleanText,
      guildId: player.guildId,
      createdAt: this.now().toISOString()
    };
    await this.repository.addChatMessage(message);
    this.events.emit('guildChat', { message });
    return message;
  }

  async listGuildChatMessages(userId: string): Promise<ChatMessage[]> {
    const player = await this.requirePlayer(userId);
    if (!player.guildId) {
      throw new HttpError(400, 'noGuild');
    }
    return this.repository.listGuildChatMessages(player.guildId, 50);
  }

  private incrementDaily(player: Player, type: DailyTaskType): Player {
    const today = this.now().toISOString().slice(0, 10);
    const daily: DailyState = player.daily?.date === today
      ? player.daily
      : { date: today, battles: 0, crafts: 0, missions: 0, loginClaimed: false, claimedTasks: [] };
    const updated = { ...daily };
    const field = type === 'battle' ? 'battles' : type === 'craft' ? 'crafts' : 'missions';
    updated[field] += 1;
    return { ...player, daily: updated };
  }

  private isAchievementCompleted(definition: AchievementDefinition, player: Player): boolean {
    return player.level >= definition.requiredLevel
      && player.gold >= definition.requiredGold
      && player.honor >= definition.requiredHonor
      && player.storyChapterIndex >= definition.requiredStoryChapter
      && (!definition.requireGuild || Boolean(player.guildId));
  }

  private async getTournamentsForPlayer(player: Player): Promise<TournamentState[]> {
    const entries = await this.repository.listTournamentEntries(player.id);
    return tournamentDefinitions.map((definition) => ({
      definition,
      entry: entries.find((entry) => entry.tournamentId === definition.id) ?? null
    }));
  }

  private requireTournament(tournamentId: string): TournamentDefinition {
    const definition = getTournamentDefinition(tournamentId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    return definition;
  }

  private findItem(config: ShopConfig, itemId: string) {
    return config.items.find((item) => item.id === itemId);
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
      isAdmin: stored.isAdmin,
      createdAt: stored.createdAt
    };
  }
}

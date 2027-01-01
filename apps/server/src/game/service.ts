import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  isLocale,
  shopItems,
  storyChapters,
  achievementDefinitions,
  bossDefinitions,
  dungeonDefinitions,
  getDungeonDefinition,
  getSeasonPeriod,
  getSeasonReward,
  petDefinitions,
  getPetDefinition,
  getPetUpgradeCost,
  createEmptyPetState,
  guildBossDefinitions,
  getGuildBossDefinition,
  getGuildTreasuryUpgradeCost,
  getGuildBossDamageBonus,
  getCurrentWorldEvent,
  runeDefinitions,
  getRuneDefinition,
  titleDefinitions,
  getTitleDefinition,
  maxEnergy,
  energyRefillMilliseconds,
  dungeonEnergyCost,
  pvpEnergyCost,
  dailyLoginReward,
  dailyTaskDefinitions,
  getBossDefinition,
  getRankForPlayer,
  getItemRubyPrice,
  trainingSkipRubyCost,
  tavernSkipRubyCost,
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
  type DungeonRun,
  type FightInput,
  type GameState,
  type Guild,
  type InventoryItem,
  type LoginInput,
  type Mission,
  type Player,
  type PlayerSeasonState,
  type RegisterInput,
  type ShopConfig,
  type SeasonState,
  type TournamentDefinition,
  type TournamentEntry,
  type TournamentState,
  type UpgradeInput,
  type User,
  type WorldEventState,
  type TitleDefinition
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
import { addItemBonuses, addRuneBonuses, removeItemBonuses } from './itemEngine.js';
import { createBoss } from './bossEngine.js';
import { createDungeonRun, generateDungeonRuns } from './dungeonEngine.js';
import { addPetBonuses, removePetBonuses } from './petEngine.js';
import { createGuildBoss } from './guildBossEngine.js';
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
      if (
        !item.id ||
        !item.name?.en ||
        !item.name?.cs ||
        item.price < 0 ||
        (item.rubyPrice !== undefined && (!Number.isInteger(item.rubyPrice) || item.rubyPrice < 0))
      ) {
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
    const seasonPeriod = getSeasonPeriod(this.now());
    const currentWorldEvent = getCurrentWorldEvent(this.now());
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
    const dungeonRuns = player.dungeonRuns?.length ? [...player.dungeonRuns] : generateDungeonRuns();
    for (const definition of dungeonDefinitions) {
      if (!dungeonRuns.some((run) => run.dungeonId === definition.id)) {
        dungeonRuns.push(createDungeonRun(definition.id));
      }
    }
    if (dungeonRuns.length !== (player.dungeonRuns?.length ?? 0)) {
      player = { ...player, dungeonRuns };
      changed = true;
    }
    if (!player.pets) {
      player = { ...player, pets: createEmptyPetState() };
      changed = true;
    }
    if (!player.season || player.season.id !== seasonPeriod.id) {
      player = {
        ...player,
        season: {
          id: seasonPeriod.id,
          wins: 0,
          honor: 0,
          claimedSeasons: player.season?.claimedSeasons ?? []
        }
      };
      changed = true;
    }
    if (!player.worldEvent || player.worldEvent.eventId !== currentWorldEvent.period.id) {
      player = {
        ...player,
        worldEvent: { eventId: currentWorldEvent.period.id, damage: 0, claimed: false }
      };
      changed = true;
    }
    const energyResult = this.regenerateEnergy(player);
    if (energyResult.changed) {
      player = energyResult.player;
      changed = true;
    }
    if (player.titleId && !this.isTitleUnlocked(getTitleDefinition(player.titleId), player)) {
      player = { ...player, titleId: null };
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
    const dungeons = dungeonDefinitions.map((definition) => ({
      definition,
      run: player.dungeonRuns.find((run) => run.dungeonId === definition.id) ?? createDungeonRun(definition.id)
    }));
    const seasonPlayers = players.map((summary) => summary.seasonId === seasonPeriod.id
      ? summary
      : { ...summary, seasonId: seasonPeriod.id, seasonWins: 0, seasonHonor: 0 });
    const sortedSeasonPlayers = [...seasonPlayers].sort((a, b) =>
      b.seasonWins - a.seasonWins
      || b.seasonHonor - a.seasonHonor
      || b.honor - a.honor
      || b.level - a.level
      || a.name.localeCompare(b.name)
    );
    const seasonRank = sortedSeasonPlayers.findIndex((summary) => summary.id === player.id) + 1 || null;
    const seasonEntry = player.season?.id === seasonPeriod.id ? player.season : null;
    const season: SeasonState = {
      period: seasonPeriod,
      entry: seasonEntry,
      rank: seasonRank || null,
      leaderboard: sortedSeasonPlayers.slice(0, 10).map((summary, index) => ({ ...summary, rank: index + 1 })),
      reward: seasonEntry && seasonEntry.wins > 0 && seasonRank ? getSeasonReward(seasonRank) ?? null : null,
      claimed: seasonEntry?.claimedSeasons.includes(seasonPeriod.id) ?? false
    };
    const guildBosses = guildBossDefinitions.map((definition) => ({
      definition,
      state: guild?.guildBoss?.bossId === definition.id ? guild.guildBoss : null
    }));
    const pets = petDefinitions.map((definition) => ({
      definition,
      owned: player.pets.owned.includes(definition.id),
      equipped: player.pets.equippedId === definition.id,
      level: player.pets.levels[definition.id] ?? 1
    }));
    const worldEventProgress = players
      .filter((summary) => summary.worldEventId === currentWorldEvent.period.id)
      .reduce((total, summary) => total + summary.worldEventDamage, 0);
    const worldEventEntry = player.worldEvent?.eventId === currentWorldEvent.period.id ? player.worldEvent : null;
    const worldEvent: WorldEventState = {
      period: currentWorldEvent.period,
      definition: currentWorldEvent.definition,
      progress: worldEventProgress,
      completed: worldEventProgress >= currentWorldEvent.definition.targetDamage,
      playerContribution: worldEventEntry?.damage ?? 0,
      claimed: worldEventEntry?.claimed ?? false,
      canClaim: worldEventProgress >= currentWorldEvent.definition.targetDamage
        && (worldEventEntry?.damage ?? 0) > 0
        && !(worldEventEntry?.claimed ?? false)
    };
    const runes = runeDefinitions;
    const titles = titleDefinitions.map((definition) => ({
      definition,
      unlocked: this.isTitleUnlocked(definition, player),
      equipped: player.titleId === definition.id
    }));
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
    return { player, guild, recentBattles, tournaments, achievements, rank, marketListings, guilds, players, bosses, leaderboard, dailyTasks, dailyLoginClaimed, dungeons, season, guildBosses, pets, worldEvent, runes, titles, inventory, items: config.items, shopRotationHours: config.rotationHours, config };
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

  async skipTraining(userId: string): Promise<ActionResult> {
    const player = await this.requirePlayer(userId);
    const training = player.training;
    if (!training) {
      throw new HttpError(400, 'invalidInput');
    }
    if (new Date(training.finishesAt).getTime() <= this.now().getTime()) {
      return { state: await this.getState(userId) };
    }
    if (player.rubies < trainingSkipRubyCost) {
      throw new HttpError(400, 'needRubies');
    }
    const updated = {
      ...player,
      rubies: player.rubies - trainingSkipRubyCost,
      training: { ...training, finishesAt: this.now().toISOString() }
    };
    const saved = await this.repository.savePlayerWithRubySpend(updated, trainingSkipRubyCost);
    if (!saved) {
      throw new HttpError(400, 'needRubies');
    }
    return { state: await this.getState(userId) };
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
          runeId: null,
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

  async skipTavernQuest(userId: string, questId: string): Promise<ActionResult> {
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
    if (new Date(quest.finishesAt).getTime() <= this.now().getTime()) {
      return { state: await this.getState(userId) };
    }
    if (player.rubies < tavernSkipRubyCost) {
      throw new HttpError(400, 'needRubies');
    }
    const updated = {
      ...player,
      rubies: player.rubies - tavernSkipRubyCost,
      tavernQuests: player.tavernQuests.map((candidate) => candidate.id === questId
        ? { ...candidate, finishesAt: this.now().toISOString() }
        : candidate)
    };
    const saved = await this.repository.savePlayerWithRubySpend(updated, tavernSkipRubyCost);
    if (!saved) {
      throw new HttpError(400, 'needRubies');
    }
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

  async fightGuildBoss(userId: string, bossId: string): Promise<ActionResult & { battle: BattleRecord }> {
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const definition = getGuildBossDefinition(bossId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    if (!player.guildId) {
      throw new HttpError(400, 'noGuild');
    }
    const user = await this.repository.findUserById(userId);
    const guild = await this.repository.getGuildById(player.guildId);
    if (!user || !guild) {
      throw new HttpError(404, 'invalidInput');
    }
    let bossState = guild.guildBoss;
    if (bossState && bossState.bossId !== definition.id && bossState.hp < bossState.maxHp) {
      throw new HttpError(400, 'guildBossAlreadyActive');
    }
    if (bossState && bossState.bossId !== definition.id) {
      bossState = null;
    }
    if (!bossState) {
      bossState = {
        guildId: guild.id,
        bossId: definition.id,
        hp: definition.maxHp,
        maxHp: definition.maxHp,
        encounter: 1,
        lastDefeatedAt: null
      };
    }
    const boss = createGuildBoss(player, definition, user.locale, bossState.hp);
    const outcome = resolveBattle(player, boss, this.random);
    const damage = Math.min(bossState.hp, outcome.attackerDamage + getGuildBossDamageBonus(guild.treasuryLevel));
    const remainingHp = Math.max(0, bossState.hp - damage);
    const defeated = remainingHp === 0;
    const rewards = defeated
      ? { gold: definition.rewardGold, xp: definition.rewardXp, honor: definition.rewardHonor }
      : { gold: 0, xp: 0, honor: 0 };
    let updatedPlayer = applyLevelUps({
      ...player,
      xp: player.xp + rewards.xp,
      gold: player.gold + rewards.gold,
      honor: player.honor + rewards.honor,
      health: player.maxHealth
    });
    if (outcome.winnerId === player.id) {
      updatedPlayer = this.incrementDaily(updatedPlayer, 'battle');
    }
    const updatedGuild: Guild = {
      ...guild,
      warsWon: guild.warsWon + (defeated ? 1 : 0),
      guildBoss: defeated
        ? {
            ...bossState,
            hp: definition.maxHp,
            maxHp: definition.maxHp,
            encounter: bossState.encounter + 1,
            lastDefeatedAt: this.now().toISOString()
          }
        : { ...bossState, hp: remainingHp }
    };
    await this.repository.savePlayers([updatedPlayer]);
    await this.repository.saveGuild(updatedGuild);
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
    this.events.emit('guildBoss', { guildId: guild.id, battle });
    return { state: await this.getState(userId), battle };
  }

  async fightWorldEvent(userId: string, eventId: string): Promise<ActionResult & { battle: BattleRecord }> {
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const current = getCurrentWorldEvent(this.now());
    if (current.period.id !== eventId) {
      throw new HttpError(400, 'worldEventNotActive');
    }
    const definition = current.definition;
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const user = await this.repository.findUserById(userId);
    const bossDefinition = getBossDefinition(definition.bossId);
    if (!user || !bossDefinition) {
      throw new HttpError(404, 'invalidInput');
    }
    const boss = createBoss(player, bossDefinition, user.locale);
    const outcome = resolveBattle(player, boss, this.random);
    const worldEvent = player.worldEvent?.eventId === current.period.id
      ? player.worldEvent
      : { eventId: current.period.id, damage: 0, claimed: false };
    let updatedPlayer = applyLevelUps({
      ...player,
      health: player.maxHealth,
      worldEvent: { ...worldEvent, damage: worldEvent.damage + outcome.attackerDamage }
    });
    if (outcome.winnerId === player.id) {
      updatedPlayer = this.incrementDaily(updatedPlayer, 'battle');
    }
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
      goldReward: 0,
      xpReward: 0,
      honorReward: 0,
      createdAt: this.now().toISOString()
    };
    await this.repository.addBattle(battle);
    this.events.emit('battle', { userId, battle });
    this.events.emit('worldEvent', { eventId: current.period.id, battle });
    return { state: await this.getState(userId), battle };
  }

  async claimWorldEventReward(userId: string): Promise<ActionResult & {
    rewardGold: number;
    rewardXp: number;
    rewardHonor: number;
  }> {
    const state = await this.getState(userId);
    const event = state.worldEvent;
    if (event.claimed) {
      throw new HttpError(400, 'worldEventAlreadyClaimed');
    }
    if (!event.completed) {
      throw new HttpError(400, 'worldEventNotCompleted');
    }
    if (!event.canClaim || !state.player.worldEvent) {
      throw new HttpError(400, 'worldEventNoContribution');
    }
    const definition = event.definition;
    const updatedPlayer = applyLevelUps({
      ...state.player,
      xp: state.player.xp + definition.rewardXp,
      gold: state.player.gold + definition.rewardGold,
      honor: state.player.honor + definition.rewardHonor,
      worldEvent: { ...state.player.worldEvent, claimed: true }
    });
    await this.repository.savePlayers([updatedPlayer]);
    return {
      state: await this.getState(userId),
      rewardGold: definition.rewardGold,
      rewardXp: definition.rewardXp,
      rewardHonor: definition.rewardHonor
    };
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

  async startDungeon(userId: string, dungeonId: string): Promise<ActionResult> {
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const definition = getDungeonDefinition(dungeonId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    if (player.level < definition.requiredLevel) {
      throw new HttpError(400, 'dungeonLevelRequired');
    }
    if (player.dungeonRuns.some((run) => run.status === 'active')) {
      throw new HttpError(400, 'dungeonAlreadyActive');
    }
    const run = player.dungeonRuns.find((candidate) => candidate.dungeonId === dungeonId);
    if (!run) {
      throw new HttpError(404, 'invalidInput');
    }
    if (run.status === 'completed') {
      throw new HttpError(400, 'dungeonRewardPending');
    }
    const updatedPlayer = this.consumeEnergy(player, dungeonEnergyCost);
    const startedAt = this.now();
    const updatedRun: DungeonRun = {
      ...run,
      status: 'active',
      startedAt: startedAt.toISOString(),
      finishedAt: new Date(startedAt.getTime() + definition.durationMinutes * 60 * 1000).toISOString(),
      completedAt: null,
      claimedAt: run.claimedAt
    };
    await this.repository.savePlayers([{
      ...updatedPlayer,
      dungeonRuns: updatedPlayer.dungeonRuns.map((candidate) => candidate.id === run.id ? updatedRun : candidate)
    }]);
    return { state: await this.getState(userId) };
  }

  async completeDungeon(userId: string, dungeonId: string): Promise<ActionResult & { battle: BattleRecord }> {
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    const definition = getDungeonDefinition(dungeonId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const player = await this.requirePlayer(userId);
    if (player.training) {
      throw new HttpError(400, 'trainingBlocksActions');
    }
    const run = player.dungeonRuns.find((candidate) => candidate.dungeonId === dungeonId);
    if (!run) {
      throw new HttpError(404, 'invalidInput');
    }
    if (run.status !== 'active') {
      throw new HttpError(400, run.status === 'completed' ? 'dungeonRewardPending' : 'dungeonNotStarted');
    }
    if (!run.finishedAt || new Date(run.finishedAt).getTime() > this.now().getTime()) {
      throw new HttpError(400, 'dungeonNotFinished');
    }
    const user = await this.repository.findUserById(userId);
    const bossDefinition = getBossDefinition(definition.bossId);
    if (!user || !bossDefinition) {
      throw new HttpError(404, 'invalidInput');
    }
    const boss = createBoss(player, bossDefinition, user.locale);
    const outcome = resolveBattle(player, boss, this.random);
    const won = outcome.winnerId === player.id;
    const updatedRun: DungeonRun = {
      ...run,
      status: won ? 'completed' : 'failed',
      completedAt: this.now().toISOString()
    };
    const dungeonRuns = player.dungeonRuns.map((candidate) => candidate.id === run.id ? updatedRun : candidate);
    const updatedPlayer = won
      ? this.incrementDaily({ ...player, dungeonRuns }, 'battle')
      : { ...player, dungeonRuns };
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
      goldReward: won ? definition.rewardGold : 0,
      xpReward: won ? definition.rewardXp : 0,
      honorReward: won ? definition.rewardHonor : 0,
      createdAt: this.now().toISOString()
    };
    await this.repository.addBattle(battle);
    this.events.emit('battle', { userId, battle });
    return { state: await this.getState(userId), battle };
  }

  async claimDungeon(userId: string, dungeonId: string): Promise<ActionResult & {
    rewardGold: number;
    rewardXp: number;
    rewardHonor: number;
  }> {
    const definition = getDungeonDefinition(dungeonId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const player = await this.requirePlayer(userId);
    const run = player.dungeonRuns.find((candidate) => candidate.dungeonId === dungeonId);
    if (!run) {
      throw new HttpError(404, 'invalidInput');
    }
    if (run.status === 'failed') {
      throw new HttpError(400, 'dungeonFailed');
    }
    if (run.status !== 'completed') {
      throw new HttpError(400, 'dungeonRewardPending');
    }
    const config = await this.getConfig();
    const inventory = await this.repository.listInventory(player.id);
    if (definition.itemRewardId) {
      const item = this.findItem(config, definition.itemRewardId);
      if (item) {
        inventory.push({
          id: randomUUID(),
          playerId: player.id,
          itemId: item.id,
          runeId: null,
          equipped: false,
          marketListed: false,
          acquiredAt: this.now().toISOString()
        });
      }
    }
    const updatedRun: DungeonRun = { ...run, status: 'claimed', claimedAt: this.now().toISOString() };
    const updatedPlayer = applyLevelUps({
      ...player,
      xp: player.xp + definition.rewardXp,
      gold: player.gold + definition.rewardGold,
      honor: player.honor + definition.rewardHonor,
      dungeonRuns: player.dungeonRuns.map((candidate) => candidate.id === run.id ? updatedRun : candidate)
    });
    await this.repository.savePlayerAndInventory(updatedPlayer, inventory);
    return {
      state: await this.getState(userId),
      rewardGold: definition.rewardGold,
      rewardXp: definition.rewardXp,
      rewardHonor: definition.rewardHonor
    };
  }

  async fight(userId: string, input: FightInput): Promise<ActionResult & { battle: BattleRecord }> {
    const config = await this.getConfig();
    if (!config.arenaEnabled) {
      throw new HttpError(403, 'arenaDisabled');
    }
    let attacker = await this.requirePlayer(userId);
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
    if (persistentDefender) {
      attacker = this.consumeEnergy(attacker, pvpEnergyCost);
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
    if (persistentDefender) {
      updatedAttacker = this.updateSeason(updatedAttacker, attackerWon, rewards.honor);
    }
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
      updatedDefender = this.updateSeason(updatedDefender, !attackerWon, defenderRewards.honor);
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
      runeId: target.runeId,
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

  async claimSeasonReward(userId: string): Promise<ActionResult & {
    rewardGold: number;
    rewardXp: number;
    rewardHonor: number;
  }> {
    const state = await this.getState(userId);
    const { season } = state;
    if (season.claimed) {
      throw new HttpError(400, 'seasonRewardAlreadyClaimed');
    }
    if (!season.entry || !season.rank || !season.reward) {
      throw new HttpError(400, 'seasonRewardUnavailable');
    }
    const reward = season.reward;
    const updatedPlayer = applyLevelUps({
      ...state.player,
      xp: state.player.xp + reward.xp,
      gold: state.player.gold + reward.gold,
      honor: state.player.honor + reward.honor,
      season: {
        ...season.entry,
        claimedSeasons: [...season.entry.claimedSeasons, season.period.id]
      }
    });
    await this.repository.savePlayers([updatedPlayer]);
    return {
      state: await this.getState(userId),
      rewardGold: reward.gold,
      rewardXp: reward.xp,
      rewardHonor: reward.honor
    };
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

  async unlockPet(userId: string, petId: string): Promise<ActionResult> {
    const definition = getPetDefinition(petId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const player = await this.requirePlayer(userId);
    if (player.pets.owned.includes(petId)) {
      throw new HttpError(400, 'petAlreadyOwned');
    }
    if (player.gold < definition.unlockCost) {
      throw new HttpError(400, 'needGold');
    }
    const updatedPlayer = {
      ...player,
      gold: player.gold - definition.unlockCost,
      pets: {
        ...player.pets,
        owned: [...player.pets.owned, petId],
        levels: { ...player.pets.levels, [petId]: 1 }
      }
    };
    await this.repository.savePlayers([updatedPlayer]);
    return { state: await this.getState(userId) };
  }

  async equipPet(userId: string, petId: string): Promise<ActionResult> {
    const definition = getPetDefinition(petId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const player = await this.requirePlayer(userId);
    if (!player.pets.owned.includes(petId)) {
      throw new HttpError(400, 'petNotOwned');
    }
    if (player.pets.equippedId === petId) {
      throw new HttpError(400, 'petAlreadyEquipped');
    }
    let updatedPlayer = player;
    const currentId = player.pets.equippedId;
    if (currentId) {
      const currentDefinition = getPetDefinition(currentId);
      if (currentDefinition) {
        updatedPlayer = removePetBonuses(
          updatedPlayer,
          currentDefinition,
          player.pets.levels[currentId] ?? 1
        );
      }
    }
    updatedPlayer = addPetBonuses(updatedPlayer, definition, player.pets.levels[petId] ?? 1);
    await this.repository.savePlayers([updatedPlayer]);
    return { state: await this.getState(userId) };
  }

  async unequipPet(userId: string): Promise<ActionResult> {
    const player = await this.requirePlayer(userId);
    const currentId = player.pets.equippedId;
    const definition = currentId ? getPetDefinition(currentId) : undefined;
    if (!currentId || !definition) {
      throw new HttpError(400, 'petNotEquipped');
    }
    const updatedPlayer = removePetBonuses(player, definition, player.pets.levels[currentId] ?? 1);
    await this.repository.savePlayers([updatedPlayer]);
    return { state: await this.getState(userId) };
  }

  async upgradePet(userId: string): Promise<ActionResult & { cost: number }> {
    const player = await this.requirePlayer(userId);
    const currentId = player.pets.equippedId;
    const definition = currentId ? getPetDefinition(currentId) : undefined;
    if (!currentId || !definition) {
      throw new HttpError(400, 'petNotEquipped');
    }
    const level = player.pets.levels[currentId] ?? 1;
    if (level >= definition.maxLevel) {
      throw new HttpError(400, 'petMaxLevel');
    }
    const cost = getPetUpgradeCost(definition, level);
    if (player.gold < cost) {
      throw new HttpError(400, 'needGold');
    }
    let updatedPlayer = removePetBonuses(player, definition, level);
    updatedPlayer = addPetBonuses(
      { ...updatedPlayer, gold: updatedPlayer.gold - cost },
      definition,
      level + 1
    );
    await this.repository.savePlayers([updatedPlayer]);
    return { state: await this.getState(userId), cost };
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
        runeId: null,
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

  async buyItem(userId: string, itemId: string, currency: 'gold' | 'rubies' = 'gold'): Promise<ActionResult> {
    if (currency !== 'gold' && currency !== 'rubies') {
      throw new HttpError(400, 'invalidInput');
    }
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
    const inventoryItem: InventoryItem = {
      id: randomUUID(),
      playerId: player.id,
      itemId: item.id,
      runeId: null,
      equipped: false,
      marketListed: false,
      acquiredAt: this.now().toISOString()
    };
    if (currency === 'rubies') {
      const rubyCost = getItemRubyPrice(item);
      if (player.rubies < rubyCost) {
        throw new HttpError(400, 'needRubies');
      }
      const updated = { ...player, rubies: player.rubies - rubyCost };
      const saved = await this.repository.savePlayerWithRubySpend(updated, rubyCost, [...inventory, inventoryItem]);
      if (!saved) {
        throw new HttpError(400, 'needRubies');
      }
    } else {
      if (player.gold < item.price) {
        throw new HttpError(400, 'needGold');
      }
      const updated = { ...player, gold: player.gold - item.price };
      await this.repository.savePlayerAndInventory(updated, [...inventory, inventoryItem]);
    }
    return { state: await this.getState(userId) };
  }

  async applyRune(userId: string, runeId: string, inventoryItemId: string): Promise<ActionResult> {
    const rune = getRuneDefinition(runeId);
    if (!rune) {
      throw new HttpError(404, 'invalidInput');
    }
    const config = await this.getConfig();
    const player = await this.requirePlayer(userId);
    const inventory = await this.repository.listInventory(player.id);
    const target = inventory.find((item) => item.id === inventoryItemId);
    if (!target) {
      throw new HttpError(400, 'itemNotOwned');
    }
    if (target.runeId) {
      throw new HttpError(400, 'runeAlreadyApplied');
    }
    if (target.marketListed) {
      throw new HttpError(400, 'itemListed');
    }
    const item = this.findItem(config, target.itemId);
    if (!item) {
      throw new HttpError(400, 'invalidInput');
    }
    if (player.gold < rune.cost) {
      throw new HttpError(400, 'needGold');
    }
    const updatedInventory = inventory.map((candidate) => candidate.id === target.id
      ? { ...candidate, runeId: rune.id }
      : candidate);
    let updatedPlayer = { ...player, gold: player.gold - rune.cost };
    if (target.equipped) {
      updatedPlayer = addRuneBonuses(updatedPlayer, rune);
    }
    await this.repository.savePlayerAndInventory(updatedPlayer, updatedInventory);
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
        const rune = equipped.runeId ? getRuneDefinition(equipped.runeId) : undefined;
        updated = removeItemBonuses(updated, definition, rune);
      }
    }
    const targetRune = target.runeId ? getRuneDefinition(target.runeId) : undefined;
    updated = addItemBonuses(updated, item, targetRune);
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
    const rune = target.runeId ? getRuneDefinition(target.runeId) : undefined;
    const updated = removeItemBonuses(player, item, rune);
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

  async equipTitle(userId: string, titleId: string): Promise<ActionResult> {
    const definition = getTitleDefinition(titleId);
    if (!definition) {
      throw new HttpError(404, 'invalidInput');
    }
    const player = await this.requirePlayer(userId);
    if (!this.isTitleUnlocked(definition, player)) {
      throw new HttpError(400, 'titleLocked');
    }
    await this.repository.savePlayers([{ ...player, titleId }]);
    return { state: await this.getState(userId) };
  }

  async unequipTitle(userId: string): Promise<ActionResult> {
    const player = await this.requirePlayer(userId);
    if (!player.titleId) {
      throw new HttpError(400, 'titleNotEquipped');
    }
    await this.repository.savePlayers([{ ...player, titleId: null }]);
    return { state: await this.getState(userId) };
  }

  async contributeGuild(userId: string, amount: number): Promise<ActionResult> {
    const player = await this.requirePlayer(userId);
    if (!player.guildId) {
      throw new HttpError(400, 'noGuild');
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new HttpError(400, 'invalidInput');
    }
    if (player.gold < amount) {
      throw new HttpError(400, 'needGold');
    }
    const guild = await this.repository.getGuildById(player.guildId);
    if (!guild) {
      throw new HttpError(404, 'invalidInput');
    }
    const updatedPlayer = {
      ...player,
      gold: player.gold - amount,
      guildContribution: player.guildContribution + amount
    };
    const updatedGuild = { ...guild, treasuryGold: guild.treasuryGold + amount };
    await this.repository.savePlayers([updatedPlayer]);
    await this.repository.saveGuild(updatedGuild);
    return { state: await this.getState(userId) };
  }

  async upgradeGuildTreasury(userId: string): Promise<ActionResult & { cost: number }> {
    const player = await this.requirePlayer(userId);
    if (!player.guildId) {
      throw new HttpError(400, 'noGuild');
    }
    const guild = await this.repository.getGuildById(player.guildId);
    if (!guild) {
      throw new HttpError(404, 'invalidInput');
    }
    if (guild.ownerUserId !== userId) {
      throw new HttpError(403, 'guildOwnerRequired');
    }
    const cost = getGuildTreasuryUpgradeCost(guild.treasuryLevel);
    if (guild.treasuryGold < cost) {
      throw new HttpError(400, 'treasuryNotEnoughGold');
    }
    const updatedGuild = {
      ...guild,
      treasuryGold: guild.treasuryGold - cost,
      treasuryLevel: guild.treasuryLevel + 1
    };
    await this.repository.saveGuild(updatedGuild);
    return { state: await this.getState(userId), cost };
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

  private regenerateEnergy(player: Player): { player: Player; changed: boolean } {
    const now = this.now();
    if (!player.energy) {
      return {
        player: {
          ...player,
          energy: { current: maxEnergy, max: maxEnergy, updatedAt: now.toISOString() }
        },
        changed: true
      };
    }
    const updatedAt = new Date(player.energy.updatedAt).getTime();
    if (!Number.isFinite(updatedAt)) {
      return {
        player: {
          ...player,
          energy: { current: maxEnergy, max: maxEnergy, updatedAt: now.toISOString() }
        },
        changed: true
      };
    }
    const gained = Math.floor(Math.max(0, now.getTime() - updatedAt) / energyRefillMilliseconds);
    if (gained <= 0) {
      return { player, changed: false };
    }
    const current = Math.min(player.energy.max, player.energy.current + gained);
    const nextUpdatedAt = current >= player.energy.max
      ? now
      : new Date(updatedAt + gained * energyRefillMilliseconds);
    return {
      player: {
        ...player,
        energy: { ...player.energy, current, updatedAt: nextUpdatedAt.toISOString() }
      },
      changed: true
    };
  }

  private consumeEnergy(player: Player, amount: number): Player {
    const result = this.regenerateEnergy(player);
    const energy = result.player.energy;
    if (!energy || energy.current < amount) {
      throw new HttpError(400, 'notEnoughEnergy');
    }
    return {
      ...result.player,
      energy: { ...energy, current: energy.current - amount }
    };
  }

  private isTitleUnlocked(definition: TitleDefinition | undefined, player: Player): boolean {
    if (!definition) {
      return false;
    }
    const requirement = definition.requirement;
    const bossWins = Object.values(player.bossWins).reduce((total, wins) => total + wins, 0);
    const dungeons = player.dungeonRuns.filter((run) => run.claimedAt !== null).length;
    return (requirement.level === undefined || player.level >= requirement.level)
      && (requirement.pvpWins === undefined || player.pvpWins >= requirement.pvpWins)
      && (requirement.honor === undefined || player.honor >= requirement.honor)
      && (requirement.bossWins === undefined || bossWins >= requirement.bossWins)
      && (requirement.dungeons === undefined || dungeons >= requirement.dungeons)
      && (!requirement.requireGuild || Boolean(player.guildId));
  }

  private updateSeason(player: Player, won: boolean, honorReward: number): Player {
    const period = getSeasonPeriod(this.now());
    const current = player.season?.id === period.id
      ? player.season
      : {
          id: period.id,
          wins: 0,
          honor: 0,
          claimedSeasons: player.season?.claimedSeasons ?? []
        };
    const season: PlayerSeasonState = {
      ...current,
      wins: current.wins + (won ? 1 : 0),
      honor: current.honor + (won ? honorReward : 0)
    };
    return { ...player, season };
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

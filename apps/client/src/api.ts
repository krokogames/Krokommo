import type {
  AdminPaymentSettings,
  AdminSecurityOverview,
  ApiKeyRecord,
  CreatedApiKey,
  CreateApiKeyInput,
  AuthResponse,
  BattleRecord,
  ChatMessage,
  CreateGuildInput,
  CreatePaymentInput,
  CreatePaymentResponse,
  FightInput,
  GameState,
  LoginInput,
  PaymentOptions,
  PaymentRecord,
  PaymentSettings,
  RegisterInput,
  ShopConfig,
  UpgradeInput
} from '@krokommo/shared';

const tokenKey = 'krokommo.token';

export class ApiError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = 'ApiError';
  }
}

export function getToken(): string | null {
  return localStorage.getItem(tokenKey);
}

export function saveToken(token: string): void {
  localStorage.setItem(tokenKey, token);
}

export function clearToken(): void {
  localStorage.removeItem(tokenKey);
}

interface ApiOptions {
  method?: string;
  body?: unknown;
}

async function request<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const token = getToken();
  const response = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const data = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) {
    throw new ApiError(data.error ?? 'errorGeneric');
  }
  return data as T;
}

export const api = {
  register: (input: RegisterInput) => request<AuthResponse>('/auth/register', { method: 'POST', body: input }),
  login: (input: LoginInput) => request<AuthResponse>('/auth/login', { method: 'POST', body: input }),
  getState: () => request<GameState>('/game/state'),
  getPaymentOptions: () => request<PaymentOptions>('/payments/options'),
  getPayments: () => request<{ payments: PaymentRecord[] }>('/payments'),
  getApiKeys: () => request<{ keys: ApiKeyRecord[] }>('/security/api-keys'),
  createApiKey: (input: CreateApiKeyInput) => request<CreatedApiKey>('/security/api-keys', { method: 'POST', body: input }),
  revokeApiKey: (keyId: string) => request<ApiKeyRecord>(`/security/api-keys/${keyId}`, { method: 'DELETE' }),
  createPayment: (input: CreatePaymentInput) => request<CreatePaymentResponse>('/payments', { method: 'POST', body: input }),
  startTraining: () => request<{ state: GameState }>('/game/training/start', { method: 'POST' }),
  claimTraining: () => request<{ state: GameState; rewardXp: number; rewardGold: number }>('/game/training/claim', { method: 'POST' }),
  skipTraining: () => request<{ state: GameState }>('/game/training/skip', { method: 'POST' }),
  startTavernQuest: (questId: string) => request<{ state: GameState }>(`/game/tavern/quests/${questId}/start`, { method: 'POST' }),
  completeTavernQuest: (questId: string) => request<{ state: GameState }>(`/game/tavern/quests/${questId}/complete`, { method: 'POST' }),
  skipTavernQuest: (questId: string) => request<{ state: GameState }>(`/game/tavern/quests/${questId}/skip`, { method: 'POST' }),
  fight: (input: FightInput = {}) => request<{ state: GameState; battle: BattleRecord }>('/game/fight', { method: 'POST', body: input }),
  registerTournament: (tournamentId: string) => request<{ state: GameState }>(`/game/tournaments/${tournamentId}/register`, { method: 'POST' }),
  fightTournament: (tournamentId: string) => request<{ state: GameState; battle: BattleRecord }>(`/game/tournaments/${tournamentId}/fight`, { method: 'POST' }),
  claimTournament: (tournamentId: string) => request<{ state: GameState; rewardGold: number; rewardXp: number; rewardHonor: number }>(`/game/tournaments/${tournamentId}/claim`, { method: 'POST' }),
  craftItem: (recipeId: string) => request<{ state: GameState }>(`/game/crafting/${recipeId}`, { method: 'POST' }),
  startMission: (missionId: string) => request<{ state: GameState }>(`/game/missions/${missionId}/start`, { method: 'POST' }),
  completeMission: (missionId: string) => request<{ state: GameState }>(`/game/missions/${missionId}/complete`, { method: 'POST' }),
  claimMission: (missionId: string) => request<{ state: GameState; rewardXp: number; rewardGold: number; rewardHonor: number }>(`/game/missions/${missionId}/claim`, { method: 'POST' }),
  claimAchievement: (achievementId: string) => request<{ state: GameState; rewardGold: number; rewardXp: number; rewardHonor: number }>(`/game/achievements/${achievementId}/claim`, { method: 'POST' }),
  listMarketItem: (inventoryItemId: string) => request<{ state: GameState }>(`/game/market/${inventoryItemId}/list`, { method: 'POST' }),
  unlistMarketItem: (inventoryItemId: string) => request<{ state: GameState }>(`/game/market/${inventoryItemId}/unlist`, { method: 'POST' }),
  buyMarketItem: (inventoryItemId: string) => request<{ state: GameState }>(`/game/market/${inventoryItemId}/buy`, { method: 'POST' }),
  fightBoss: (bossId: string) => request<{ state: GameState; battle: BattleRecord }>(`/game/bosses/${bossId}/fight`, { method: 'POST' }),
  startDungeon: (dungeonId: string) => request<{ state: GameState }>(`/game/dungeons/${dungeonId}/start`, { method: 'POST' }),
  completeDungeon: (dungeonId: string) => request<{ state: GameState; battle: BattleRecord }>(`/game/dungeons/${dungeonId}/complete`, { method: 'POST' }),
  claimDungeon: (dungeonId: string) => request<{ state: GameState; rewardGold: number; rewardXp: number; rewardHonor: number }>(`/game/dungeons/${dungeonId}/claim`, { method: 'POST' }),
  claimSeasonReward: () => request<{ state: GameState; rewardGold: number; rewardXp: number; rewardHonor: number }>('/game/season/claim', { method: 'POST' }),
  fightGuildBoss: (bossId: string) => request<{ state: GameState; battle: BattleRecord }>(`/game/guild-bosses/${bossId}/fight`, { method: 'POST' }),
  fightWorldEvent: (eventId: string) => request<{ state: GameState; battle: BattleRecord }>(`/game/world-events/${eventId}/fight`, { method: 'POST' }),
  claimWorldEventReward: () => request<{ state: GameState; rewardGold: number; rewardXp: number; rewardHonor: number }>('/game/world-events/claim', { method: 'POST' }),
  contributeGuild: (amount: number) => request<{ state: GameState }>('/game/guild/treasury/contribute', { method: 'POST', body: { amount } }),
  upgradeGuildTreasury: () => request<{ state: GameState; cost: number }>('/game/guild/treasury/upgrade', { method: 'POST' }),
  applyRune: (runeId: string, inventoryItemId: string) => request<{ state: GameState }>(`/game/runes/${runeId}/apply`, { method: 'POST', body: { inventoryItemId } }),
  equipTitle: (titleId: string) => request<{ state: GameState }>(`/game/titles/${titleId}/equip`, { method: 'POST' }),
  unequipTitle: () => request<{ state: GameState }>('/game/titles/unequip', { method: 'POST' }),
  unlockPet: (petId: string) => request<{ state: GameState }>(`/game/pets/${petId}/unlock`, { method: 'POST' }),
  equipPet: (petId: string) => request<{ state: GameState }>(`/game/pets/${petId}/equip`, { method: 'POST' }),
  unequipPet: () => request<{ state: GameState }>('/game/pets/unequip', { method: 'POST' }),
  upgradePet: () => request<{ state: GameState; cost: number }>('/game/pets/upgrade', { method: 'POST' }),
  claimDailyTask: (taskId: string) => request<{ state: GameState; rewardGold: number; rewardXp: number; rewardHonor: number }>(`/game/daily/tasks/${taskId}/claim`, { method: 'POST' }),
  claimDailyLogin: () => request<{ state: GameState; rewardGold: number; rewardXp: number }>('/game/daily/login/claim', { method: 'POST' }),
  listGuildChat: () => request<{ messages: ChatMessage[] }>('/game/guild-chat'),
  upgrade: (input: UpgradeInput) => request<{ state: GameState; cost: number }>('/game/upgrades', { method: 'POST', body: input }),
  buyItem: (itemId: string, currency: 'gold' | 'rubies' = 'gold') => request<{ state: GameState }>('/game/shop/buy', { method: 'POST', body: { itemId, currency } }),
  equipItem: (inventoryItemId: string) => request<{ state: GameState }>(`/game/inventory/${inventoryItemId}/equip`, { method: 'POST' }),
  unequipItem: (inventoryItemId: string) => request<{ state: GameState }>(`/game/inventory/${inventoryItemId}/unequip`, { method: 'POST' }),
  createGuild: (input: CreateGuildInput) => request<{ state: GameState }>('/game/guilds', { method: 'POST', body: input }),
  guildWar: (targetGuildId: string) => request<{ state: GameState; battle: BattleRecord }>('/game/guilds/war', { method: 'POST', body: { targetGuildId } }),
  advanceStory: () => request<{ state: GameState }>('/game/story/advance', { method: 'POST' }),
  listChat: () => request<{ messages: ChatMessage[] }>('/chat')
};

export const adminApi = {
  getConfig: () => request<ShopConfig>('/admin/config'),
  saveConfig: (config: ShopConfig) => request<ShopConfig>('/admin/config', { method: 'PUT', body: config }),
  getPayments: () => request<{ payments: PaymentRecord[] }>('/admin/payments'),
  getPaymentSettings: () => request<AdminPaymentSettings>('/admin/payment-settings'),
  getSecurityOverview: () => request<AdminSecurityOverview>('/admin/security'),
  savePaymentSettings: (settings: PaymentSettings) => request<AdminPaymentSettings>('/admin/payment-settings', { method: 'PUT', body: settings })
};

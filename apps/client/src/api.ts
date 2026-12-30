import type {
  AuthResponse,
  ChatMessage,
  CreateGuildInput,
  FightInput,
  GameState,
  LoginInput,
  RegisterInput,
  ShopConfig,
  UpgradeInput
} from '@krokommo/shared';

const tokenKey = 'krokommo.token';
const adminTokenKey = 'krokommo.adminToken';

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

export function getAdminToken(): string | null {
  return localStorage.getItem(adminTokenKey);
}

export function saveAdminToken(token: string): void {
  localStorage.setItem(adminTokenKey, token);
}

export function clearAdminToken(): void {
  localStorage.removeItem(adminTokenKey);
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  admin?: boolean;
}

async function request<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const token = options.admin ? getAdminToken() : getToken();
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
  startTraining: () => request<{ state: GameState }>('/game/training/start', { method: 'POST' }),
  claimTraining: () => request<{ state: GameState; rewardXp: number; rewardGold: number }>('/game/training/claim', { method: 'POST' }),
  startTavernQuest: (questId: string) => request<{ state: GameState }>(`/game/tavern/quests/${questId}/start`, { method: 'POST' }),
  completeTavernQuest: (questId: string) => request<{ state: GameState }>(`/game/tavern/quests/${questId}/complete`, { method: 'POST' }),
  fight: (input: FightInput = {}) => request<{ state: GameState; battle: import('@krokommo/shared').BattleRecord }>('/game/fight', { method: 'POST', body: input }),
  upgrade: (input: UpgradeInput) => request<{ state: GameState; cost: number }>('/game/upgrades', { method: 'POST', body: input }),
  buyItem: (itemId: string) => request<{ state: GameState }>('/game/shop/buy', { method: 'POST', body: { itemId } }),
  equipItem: (inventoryItemId: string) => request<{ state: GameState }>(`/game/inventory/${inventoryItemId}/equip`, { method: 'POST' }),
  unequipItem: (inventoryItemId: string) => request<{ state: GameState }>(`/game/inventory/${inventoryItemId}/unequip`, { method: 'POST' }),
  createGuild: (input: CreateGuildInput) => request<{ state: GameState }>('/game/guilds', { method: 'POST', body: input }),
  advanceStory: () => request<{ state: GameState }>('/game/story/advance', { method: 'POST' }),
  listChat: () => request<{ messages: ChatMessage[] }>('/chat')
};

export const adminApi = {
  login: (password: string) => request<{ token: string }>('/admin/login', { method: 'POST', body: { password }, admin: true }),
  getConfig: () => request<ShopConfig>('/admin/config', { admin: true }),
  saveConfig: (config: ShopConfig) => request<ShopConfig>('/admin/config', { method: 'PUT', body: config, admin: true })
};

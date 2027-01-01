import type { ChatMessage, Locale, UpgradeStat } from './types.js';

export interface RegisterInput {
  username: string;
  password: string;
  locale: Locale;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface FightInput {
  targetPlayerId?: string;
  targetGuildId?: string;
}

export interface UpgradeInput {
  stat: UpgradeStat;
}

export interface CreateGuildInput {
  name: string;
  tag: string;
  description?: string;
}

export interface ChatSendInput {
  text: string;
}

export interface ChatReceivedEvent {
  message: ChatMessage;
}

export const gameEvents = {
  state: 'game:state',
  battle: 'battle:result',
  story: 'story:unlocked',
  market: 'market:update',
  worldEvent: 'world:update',
  guildChat: 'guild:chat',
  chat: 'chat:message'
} as const;

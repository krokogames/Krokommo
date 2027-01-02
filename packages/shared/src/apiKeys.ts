export const apiKeyScopes = ['game:read', 'game:write'] as const;

export type ApiKeyScope = (typeof apiKeyScopes)[number];

export interface CreateApiKeyInput {
  name: string;
  scopes: ApiKeyScope[];
}

export interface ApiKeyRecord {
  id: string;
  userId: string;
  name: string;
  scopes: ApiKeyScope[];
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface CreatedApiKey {
  key: ApiKeyRecord;
  secret: string;
}

export interface ApiKeyPrincipal {
  userId: string;
  keyId: string;
  scopes: ApiKeyScope[];
}

export function isApiKeyScope(value: unknown): value is ApiKeyScope {
  return typeof value === 'string' && (apiKeyScopes as readonly string[]).includes(value);
}

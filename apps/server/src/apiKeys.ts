import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  isApiKeyScope,
  type ApiKeyPrincipal,
  type ApiKeyRecord,
  type CreatedApiKey,
  type CreateApiKeyInput
} from '@krokommo/shared';
import { HttpError } from './errors.js';
import type { GameRepository, StoredApiKey } from './game/repository.js';

export class ApiKeyService {
  constructor(
    private readonly repository: GameRepository,
    private readonly now: () => Date = () => new Date()
  ) {}

  async create(userId: string, input: CreateApiKeyInput): Promise<CreatedApiKey> {
    const name = input?.name?.trim() ?? '';
    const scopes = Array.isArray(input?.scopes) ? [...new Set(input.scopes)] : [];
    if (
      !name ||
      name.length > 80 ||
      /[\u0000-\u001F]/.test(name) ||
      scopes.length === 0 ||
      scopes.some((scope) => !isApiKeyScope(scope))
    ) {
      throw new HttpError(400, 'invalidInput');
    }
    const secret = `kko_${randomBytes(32).toString('base64url')}`;
    const timestamp = this.now().toISOString();
    const stored: StoredApiKey = {
      id: randomUUID(),
      userId,
      name,
      keyHash: this.hash(secret),
      scopes,
      createdAt: timestamp,
      lastUsedAt: null,
      revokedAt: null
    };
    await this.repository.createApiKey(stored);
    return { key: this.toRecord(stored), secret };
  }

  async list(userId: string): Promise<ApiKeyRecord[]> {
    const keys = await this.repository.listApiKeysByUserId(userId);
    return keys.map((key) => this.toRecord(key));
  }

  async revoke(userId: string, keyId: string): Promise<ApiKeyRecord> {
    if (!keyId) {
      throw new HttpError(400, 'invalidInput');
    }
    const key = await this.repository.revokeApiKey(keyId, userId, this.now().toISOString());
    if (!key) {
      throw new HttpError(404, 'invalidInput');
    }
    return this.toRecord(key);
  }

  async authenticate(secret: string): Promise<ApiKeyPrincipal | null> {
    if (!secret.startsWith('kko_') || secret.length < 20 || secret.length > 200) {
      return null;
    }
    const keyHash = this.hash(secret);
    const stored = await this.repository.findApiKeyByHash(keyHash);
    if (!stored || stored.revokedAt || !this.hashesEqual(stored.keyHash, keyHash)) {
      return null;
    }
    await this.repository.touchApiKey(stored.id, this.now().toISOString());
    return { userId: stored.userId, keyId: stored.id, scopes: stored.scopes };
  }

  private hash(secret: string): string {
    return createHash('sha256').update(secret).digest('hex');
  }

  private hashesEqual(stored: string, presented: string): boolean {
    const expected = Buffer.from(stored, 'hex');
    const actual = Buffer.from(presented, 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private toRecord({ keyHash: _keyHash, ...key }: StoredApiKey): ApiKeyRecord {
    return key;
  }
}

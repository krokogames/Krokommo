import { describe, expect, it } from 'vitest';
import { ApiKeyService } from '../src/apiKeys.js';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

async function register(game: GameService, username = 'key-owner') {
  return game.register({ username, password: 'password123', locale: 'en' });
}

describe('API keys', () => {
  it('returns the secret once and stores only its hash', async () => {
    const repository = new InMemoryRepository();
    const game = new GameService(repository, 'test-secret');
    const registered = await register(game);
    const now = new Date('2026-01-01T00:00:00.000Z');
    const service = new ApiKeyService(repository, () => now);
    const created = await service.create(registered.user.id, {
      name: 'Game bot',
      scopes: ['game:read', 'game:write']
    });
    expect(created.secret.startsWith('kko_')).toBe(true);
    const stored = await repository.findApiKeyById(created.key.id);
    expect(stored?.keyHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored?.keyHash).not.toBe(created.secret);
    const listed = await service.list(registered.user.id);
    expect(listed[0]).not.toHaveProperty('keyHash');
    expect(JSON.stringify(listed)).not.toContain(created.secret);
    const principal = await service.authenticate(created.secret);
    expect(principal).toMatchObject({ userId: registered.user.id, keyId: created.key.id });
    expect((await repository.findApiKeyById(created.key.id))?.lastUsedAt).toBe(now.toISOString());
    expect(await service.authenticate('kko_not-a-real-key')).toBeNull();
  });

  it('allows revocation only by the key owner and disables authentication', async () => {
    const repository = new InMemoryRepository();
    const game = new GameService(repository, 'test-secret');
    const owner = await register(game);
    const other = await register(game, 'other-user');
    const service = new ApiKeyService(repository);
    const created = await service.create(owner.user.id, { name: 'Bot', scopes: ['game:read'] });
    await expect(service.revoke(other.user.id, created.key.id)).rejects.toMatchObject({ status: 404 });
    expect((await repository.findApiKeyById(created.key.id))?.revokedAt).toBeNull();
    const revoked = await service.revoke(owner.user.id, created.key.id);
    expect(revoked.revokedAt).not.toBeNull();
    expect(await service.authenticate(created.secret)).toBeNull();
  });

  it('rejects missing names, empty scopes and unknown scopes', async () => {
    const repository = new InMemoryRepository();
    const game = new GameService(repository, 'test-secret');
    const registered = await register(game);
    const service = new ApiKeyService(repository);
    await expect(service.create(registered.user.id, { name: '', scopes: ['game:read'] })).rejects.toMatchObject({ status: 400 });
    await expect(service.create(registered.user.id, { name: 'Bot', scopes: [] })).rejects.toMatchObject({ status: 400 });
    await expect(service.create(registered.user.id, { name: 'Bot', scopes: ['admin'] as never })).rejects.toMatchObject({ status: 400 });
  });
});

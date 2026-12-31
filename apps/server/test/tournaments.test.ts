import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it } from 'vitest';
import type { GameState } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import { createApp } from '../src/http/app.js';

const tournamentId = 'aurelia-cup';
const config = {
  nodeEnv: 'test',
  port: 0,
  clientUrl: 'http://localhost',
  jwtSecret: 'test-secret'
};

async function withServer(service: GameService, run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server = createServer(createApp(service, config));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

describe('tournaments', () => {
  let repository: InMemoryRepository;
  let service: GameService;

  beforeEach(() => {
    repository = new InMemoryRepository();
    service = new GameService(repository, 'test-secret', () => new Date('2026-01-01T00:00:00.000Z'), () => 0.99);
  });

  async function registerPlayer() {
    return service.register({ username: 'hero', password: 'password123', locale: 'en' });
  }

  async function updatePlayer(userId: string, stats: { attack: number; defense: number; maxHealth: number; health: number }) {
    const player = await repository.getPlayerByUserId(userId);
    if (!player) {
      throw new Error('Player missing.');
    }
    await repository.savePlayers([{ ...player, ...stats }]);
  }

  it('registers, advances through rounds and claims rewards once', async () => {
    const registered = await registerPlayer();
    await updatePlayer(registered.user.id, { attack: 1000, defense: 1000, maxHealth: 1000, health: 1000 });

    const initial = await service.getState(registered.user.id);
    expect(initial.tournaments[0]?.entry).toBeNull();

    await service.registerTournament(registered.user.id, tournamentId);
    await expect(service.registerTournament(registered.user.id, tournamentId)).rejects.toMatchObject({
      code: 'tournamentAlreadyRegistered'
    });

    let state = await service.getState(registered.user.id);
    expect(state.tournaments[0]?.entry?.currentRound).toBe(0);
    expect(state.tournaments[0]?.entry?.status).toBe('registered');

    for (let round = 1; round <= 3; round += 1) {
      const result = await service.fightTournament(registered.user.id, tournamentId);
      expect(result.battle.winnerId).toBe(result.state.player.id);
      state = result.state;
      expect(state.tournaments[0]?.entry?.currentRound).toBe(round);
    }
    expect(state.tournaments[0]?.entry?.status).toBe('completed');

    const beforeClaim = await repository.getPlayerByUserId(registered.user.id);
    if (!beforeClaim) {
      throw new Error('Player missing.');
    }
    const claimed = await service.claimTournament(registered.user.id, tournamentId);
    expect(claimed.rewardGold).toBe(250);
    expect(claimed.rewardXp).toBe(200);
    expect(claimed.rewardHonor).toBe(25);
    expect(claimed.state.tournaments[0]?.entry?.status).toBe('claimed');

    const afterClaim = await repository.getPlayerByUserId(registered.user.id);
    expect(afterClaim?.gold).toBe(beforeClaim.gold + 250);
    expect(afterClaim?.honor).toBe(beforeClaim.honor + 25);
    await expect(service.claimTournament(registered.user.id, tournamentId)).rejects.toMatchObject({
      code: 'tournamentAlreadyClaimed'
    });
  });

  it('resets progress after a lost round', async () => {
    const registered = await registerPlayer();
    await updatePlayer(registered.user.id, { attack: 1000, defense: 1000, maxHealth: 1000, health: 1000 });
    await service.registerTournament(registered.user.id, tournamentId);
    const firstRound = await service.fightTournament(registered.user.id, tournamentId);
    expect(firstRound.state.tournaments[0]?.entry?.currentRound).toBe(1);

    await updatePlayer(registered.user.id, { attack: 1, defense: 1, maxHealth: 1, health: 1 });
    const lostRound = await service.fightTournament(registered.user.id, tournamentId);
    expect(lostRound.battle.winnerId).not.toBe(lostRound.state.player.id);
    expect(lostRound.state.tournaments[0]?.entry?.currentRound).toBe(0);
    expect(lostRound.state.tournaments[0]?.entry?.status).toBe('registered');
  });

  it('requires registration before fighting or claiming', async () => {
    const registered = await registerPlayer();
    await expect(service.fightTournament(registered.user.id, tournamentId)).rejects.toMatchObject({
      code: 'tournamentNotRegistered'
    });
    await expect(service.claimTournament(registered.user.id, tournamentId)).rejects.toMatchObject({
      code: 'tournamentNotRegistered'
    });
  });

  it('registers through the HTTP API', async () => {
    const registered = await registerPlayer();
    await withServer(service, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/game/tournaments/${tournamentId}/register`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${registered.token}` }
      });
      expect(response.status).toBe(200);
      const body = await response.json() as { state: GameState };
      expect(body.state.tournaments[0]?.entry?.status).toBe('registered');
    });
  });
});

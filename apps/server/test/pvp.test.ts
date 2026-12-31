import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';

describe('player versus player', () => {
  let repository: InMemoryRepository;
  let service: GameService;

  beforeEach(() => {
    repository = new InMemoryRepository();
    service = new GameService(repository, 'test-secret', () => new Date('2026-01-01T00:00:00.000Z'), () => 0.99);
  });

  async function registerPlayer(username: string) {
    return service.register({ username, password: 'password123', locale: 'en' });
  }

  it('lists players and resolves a PvP battle', async () => {
    const attacker = await registerPlayer('attacker');
    const defender = await registerPlayer('defender');
    const defenderPlayer = await repository.getPlayerByUserId(defender.user.id);
    if (!defenderPlayer) {
      throw new Error('Defender missing.');
    }
    const attackerPlayer = await repository.getPlayerByUserId(attacker.user.id);
    if (!attackerPlayer) {
      throw new Error('Attacker missing.');
    }
    await repository.savePlayers([
      { ...attackerPlayer, attack: 1000, defense: 1000, maxHealth: 1000, health: 1000 },
      { ...defenderPlayer, attack: 1, defense: 1, maxHealth: 1, health: 1 }
    ]);

    const state = await service.getState(attacker.user.id);
    expect(state.players).toHaveLength(2);
    const result = await service.fight(attacker.user.id, { targetPlayerId: defenderPlayer.id });
    expect(result.battle.winnerId).toBe(result.state.player.id);
    expect(result.battle.defenderId).toBe(defenderPlayer.id);
    expect(result.state.recentBattles).toHaveLength(1);
    expect((await repository.getPlayerByUserId(defender.user.id))?.gold).toBeGreaterThan(0);
  });

  it('rejects self fights and fights against a training player', async () => {
    const attacker = await registerPlayer('attacker');
    const defender = await registerPlayer('defender');
    const attackerPlayer = await repository.getPlayerByUserId(attacker.user.id);
    const defenderPlayer = await repository.getPlayerByUserId(defender.user.id);
    if (!attackerPlayer || !defenderPlayer) {
      throw new Error('Player missing.');
    }

    await expect(service.fight(attacker.user.id, { targetPlayerId: attackerPlayer.id })).rejects.toMatchObject({
      code: 'invalidInput'
    });
    await service.startTraining(defender.user.id);
    await expect(service.fight(attacker.user.id, { targetPlayerId: defenderPlayer.id })).rejects.toMatchObject({
      code: 'trainingBlocksActions'
    });
  });
});

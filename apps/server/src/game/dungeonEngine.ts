import { randomUUID } from 'node:crypto';
import { dungeonDefinitions, type DungeonRun } from '@krokommo/shared';

export function createDungeonRun(dungeonId: string): DungeonRun {
  return {
    id: randomUUID(),
    dungeonId,
    status: 'available',
    startedAt: null,
    finishedAt: null,
    completedAt: null,
    claimedAt: null
  };
}

export function generateDungeonRuns(): DungeonRun[] {
  return dungeonDefinitions.map((definition) => createDungeonRun(definition.id));
}

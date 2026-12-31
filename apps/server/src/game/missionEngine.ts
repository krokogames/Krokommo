import { randomUUID } from 'node:crypto';
import { missionTemplates, type Mission } from '@krokommo/shared';

export function generateMissions(): Mission[] {
  return missionTemplates.map((template) => ({
    id: randomUUID(),
    templateId: template.id,
    status: 'available',
    startedAt: null,
    finishedAt: null,
    completedAt: null,
    claimedAt: null
  }));
}

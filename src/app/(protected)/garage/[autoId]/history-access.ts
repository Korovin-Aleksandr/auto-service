import 'server-only';

import { notFound } from 'next/navigation';

import { GarageError, garageActor } from '@/server/garage/access';
import { getHistoryAuto } from '@/server/garage/history-access';

export function historyNotFound(error: unknown): never {
  if (error instanceof GarageError && error.status === 404) notFound();
  throw error;
}

export async function loadHistoryAuto(autoId: string, ownershipId?: string | string[]) {
  const actor = await garageActor();
  return getHistoryAuto(actor.id, autoId, ownershipId).catch(historyNotFound);
}

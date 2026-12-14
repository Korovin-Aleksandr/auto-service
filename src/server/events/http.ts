import 'server-only';

import { z } from 'zod';

import { createEventSchema, editEventSchema, eventFilterInput, eventFiltersSchema, eventVersionSchema } from '@/entities/auto-event';
import { authJson } from '@/server/auth/responses';
import { GarageError } from '@/server/garage/access';
import { getHistoryAuto } from '@/server/garage/history-access';
import { garageId, handleGarageRequest, readGarageBody } from '@/server/garage/http';

import { addEvent, editEvent, listEvents, readEvent, removeEvent } from './events';

export function eventsHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const search = new URL(request.url).searchParams;
    const { item, scope } = await getHistoryAuto(actor.id, autoId, search.get('ownershipId') ?? undefined);
    if (request.method === 'POST') {
      return authJson(await addEvent(scope, await readGarageBody(request, createEventSchema)), { status: 201 });
    }
    const filters = eventFiltersSchema.safeParse(eventFilterInput(Object.fromEntries(search)));
    if (!filters.success) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте фильтры.', z.flattenError(filters.error).fieldErrors);
    }
    return authJson(await listEvents(scope, item, filters.data));
  });
}

export function eventHttp(request: Request, autoId: string, eventId: string) {
  return handleGarageRequest(request, async (actor) => {
    const ownershipId = new URL(request.url).searchParams.get('ownershipId') ?? undefined;
    const { item, scope } = await getHistoryAuto(actor.id, autoId, ownershipId);
    const id = garageId(eventId);
    if (request.method === 'PATCH') {
      const { unlockedAchievements } = await editEvent(scope, id, await readGarageBody(request, editEventSchema));
      return authJson({ success: true, unlockedAchievements });
    } else if (request.method === 'DELETE') {
      const { version } = await readGarageBody(request, eventVersionSchema);
      await removeEvent(scope, id, version);
    } else {
      return authJson({ event: await readEvent(scope, item.startedAt, id) });
    }
    return authJson({ success: true });
  });
}

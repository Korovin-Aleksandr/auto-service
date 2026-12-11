import 'server-only';

import { z } from 'zod';

import { createFuelSchema, deleteFuelSchema, editFuelSchema, fuelFiltersSchema, refueledAtSchema } from '@/entities/fuel';
import { authJson } from '@/server/auth/responses';
import { GarageError } from '@/server/garage/access';
import { getHistoryAuto } from '@/server/garage/history-access';
import { garageId, handleGarageRequest, readGarageBody } from '@/server/garage/http';

import { addFuelRecord, editFuelRecord, removeFuelRecord } from './fuel';
import { listFuelRecords, readFuelRecord, readPreviousFuelOdometer } from './history';

export function fuelHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const search = new URL(request.url).searchParams;
    const { item, scope } = await getHistoryAuto(actor.id, autoId, search.get('ownershipId') ?? undefined);
    if (request.method === 'POST') {
      const record = await addFuelRecord(scope, await readGarageBody(request, createFuelSchema));
      return authJson({ record }, { status: 201 });
    }

    const recordId = search.get('recordId');
    if (recordId !== null) return authJson({ record: await readFuelRecord(scope, garageId(recordId)) });
    const before = search.get('before');
    if (before !== null) {
      const parsed = refueledAtSchema.safeParse(before);
      if (!parsed.success) throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте дату и время заправки.');
      const omitId = search.get('excludeRecordId');
      return authJson({ odometer: await readPreviousFuelOdometer(scope, parsed.data, omitId === null ? undefined : garageId(omitId)) });
    }
    const filters = fuelFiltersSchema.safeParse({
      from: search.get('from') ?? undefined, to: search.get('to') ?? undefined, page: search.get('page') ?? undefined,
    });
    if (!filters.success) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте фильтры.', z.flattenError(filters.error).fieldErrors);
    }
    return authJson(await listFuelRecords(scope, filters.data, item));
  });
}

export function fuelRecordHttp(request: Request, autoId: string, recordId: string) {
  return handleGarageRequest(request, async (actor) => {
    const ownershipId = new URL(request.url).searchParams.get('ownershipId') ?? undefined;
    const { scope } = await getHistoryAuto(actor.id, autoId, ownershipId);
    const id = garageId(recordId);
    if (request.method === 'PATCH') {
      return authJson({ record: await editFuelRecord(scope, id, await readGarageBody(request, editFuelSchema)) });
    }
    if (request.method === 'DELETE') {
      await removeFuelRecord(scope, id, await readGarageBody(request, deleteFuelSchema));
      return authJson({ success: true });
    }
    return new Response(null, { status: 405, headers: { Allow: 'PATCH, DELETE' } });
  });
}

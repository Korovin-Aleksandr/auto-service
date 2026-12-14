import 'server-only';

import { createMileageSchema, editMileageSchema, mileagePageSchema, mileageVersionSchema } from '@/entities/mileage';
import { authJson } from '@/server/auth/responses';
import { GarageError } from '@/server/garage/access';
import { getHistoryAuto } from '@/server/garage/history-access';
import { garageId, handleGarageRequest, readGarageBody } from '@/server/garage/http';

import { addMileage, editMileage, listMileage, removeMileage } from './history';

export function mileageHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const search = new URL(request.url).searchParams;
    const { item, scope } = await getHistoryAuto(actor.id, autoId, search.get('ownershipId') ?? undefined);
    if (request.method === 'POST') {
      return authJson(await addMileage(scope, await readGarageBody(request, createMileageSchema)), { status: 201 });
    }
    const page = mileagePageSchema.safeParse(search.get('page') ?? undefined);
    if (!page.success) throw new GarageError(400, 'VALIDATION_ERROR', 'Номер страницы указан неверно.');
    return authJson(await listMileage(scope, page.data, item));
  });
}

export function mileageRecordHttp(request: Request, autoId: string, recordId: string) {
  return handleGarageRequest(request, async (actor) => {
    const ownershipId = new URL(request.url).searchParams.get('ownershipId') ?? undefined;
    const { scope } = await getHistoryAuto(actor.id, autoId, ownershipId);
    const id = garageId(recordId);
    if (request.method === 'PATCH') {
      const { unlockedAchievements } = await editMileage(scope, id, await readGarageBody(request, editMileageSchema));
      return authJson({ success: true, unlockedAchievements });
    } else {
      const { version } = await readGarageBody(request, mileageVersionSchema);
      await removeMileage(scope, id, version);
    }
    return authJson({ success: true });
  });
}

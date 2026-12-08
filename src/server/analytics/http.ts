import 'server-only';

import { analyticsPeriodSchema } from '@/entities/analytics';
import { authJson } from '@/server/auth/responses';
import { GarageError } from '@/server/garage/access';
import { getHistoryAuto } from '@/server/garage/history-access';
import { handleGarageRequest } from '@/server/garage/http';

import { getAnalyticsSummary } from './analytics';

export function analyticsHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const search = new URL(request.url).searchParams;
    const { scope } = await getHistoryAuto(actor.id, autoId, search.get('ownershipId') ?? undefined);
    const period = analyticsPeriodSchema.safeParse(search.get('period') ?? undefined);
    if (!period.success) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте период.', {
        period: period.error.issues.map(({ message }) => message),
      });
    }
    return authJson(await getAnalyticsSummary(scope, period.data));
  });
}

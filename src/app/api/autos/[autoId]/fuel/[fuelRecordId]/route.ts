import { fuelRecordHttp } from '@/server/fuel/http';

export async function PATCH(request: Request, context: RouteContext<'/api/autos/[autoId]/fuel/[fuelRecordId]'>) {
  const { autoId, fuelRecordId } = await context.params;
  return fuelRecordHttp(request, autoId, fuelRecordId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/autos/[autoId]/fuel/[fuelRecordId]'>) {
  const { autoId, fuelRecordId } = await context.params;
  return fuelRecordHttp(request, autoId, fuelRecordId);
}

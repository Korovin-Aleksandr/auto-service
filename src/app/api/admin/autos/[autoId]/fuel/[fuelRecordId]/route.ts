import { deleteAdminFuelHttp, patchAdminFuelHttp } from '@/server/admin/http';

export async function PATCH(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/fuel/[fuelRecordId]'>,
) {
  const { autoId, fuelRecordId } = await context.params;
  return patchAdminFuelHttp(request, autoId, fuelRecordId);
}

export async function DELETE(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/fuel/[fuelRecordId]'>,
) {
  const { autoId, fuelRecordId } = await context.params;
  return deleteAdminFuelHttp(request, autoId, fuelRecordId);
}

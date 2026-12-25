import { deleteAdminMileageHttp, patchAdminMileageHttp } from '@/server/admin/http';

export async function PATCH(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/mileage/[recordId]'>,
) {
  const { autoId, recordId } = await context.params;
  return patchAdminMileageHttp(request, autoId, recordId);
}

export async function DELETE(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/mileage/[recordId]'>,
) {
  const { autoId, recordId } = await context.params;
  return deleteAdminMileageHttp(request, autoId, recordId);
}

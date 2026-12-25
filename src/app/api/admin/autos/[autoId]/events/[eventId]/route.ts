import { deleteAdminEventHttp, patchAdminEventHttp } from '@/server/admin/http';

export async function PATCH(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/events/[eventId]'>,
) {
  const { autoId, eventId } = await context.params;
  return patchAdminEventHttp(request, autoId, eventId);
}

export async function DELETE(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/events/[eventId]'>,
) {
  const { autoId, eventId } = await context.params;
  return deleteAdminEventHttp(request, autoId, eventId);
}

import { deleteAdminOwnershipHttp, patchAdminOwnershipHttp } from '@/server/admin/http';

export async function PATCH(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/ownerships/[ownershipId]'>,
) {
  const { autoId, ownershipId } = await context.params;
  return patchAdminOwnershipHttp(request, autoId, ownershipId);
}

export async function DELETE(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/ownerships/[ownershipId]'>,
) {
  const { autoId, ownershipId } = await context.params;
  return deleteAdminOwnershipHttp(request, autoId, ownershipId);
}

import { deleteAutoInvite } from '@/server/garage/http';

export async function DELETE(request: Request, context: RouteContext<'/api/autos/[autoId]/invites/[inviteId]'>) {
  const { autoId, inviteId } = await context.params;
  return deleteAutoInvite(request, autoId, inviteId);
}

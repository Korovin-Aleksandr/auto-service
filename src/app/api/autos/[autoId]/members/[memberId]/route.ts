import { deleteAutoMember } from '@/server/garage/http';

export async function DELETE(request: Request, context: RouteContext<'/api/autos/[autoId]/members/[memberId]'>) {
  const { autoId, memberId } = await context.params;
  return deleteAutoMember(request, autoId, memberId);
}

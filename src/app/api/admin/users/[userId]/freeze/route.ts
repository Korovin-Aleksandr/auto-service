import { deleteFreezeAdminUserHttp, postFreezeAdminUserHttp } from '@/server/admin/http';

export async function POST(request: Request, context: RouteContext<'/api/admin/users/[userId]/freeze'>) {
  const { userId } = await context.params;
  return postFreezeAdminUserHttp(request, userId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/admin/users/[userId]/freeze'>) {
  const { userId } = await context.params;
  return deleteFreezeAdminUserHttp(request, userId);
}

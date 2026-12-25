import { deleteAdminUserHttp, getAdminUserHttp, patchAdminUserHttp } from '@/server/admin/http';

export async function GET(request: Request, context: RouteContext<'/api/admin/users/[userId]'>) {
  const { userId } = await context.params;
  return getAdminUserHttp(request, userId);
}

export async function PATCH(request: Request, context: RouteContext<'/api/admin/users/[userId]'>) {
  const { userId } = await context.params;
  return patchAdminUserHttp(request, userId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/admin/users/[userId]'>) {
  const { userId } = await context.params;
  return deleteAdminUserHttp(request, userId);
}

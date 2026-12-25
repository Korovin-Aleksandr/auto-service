import { deleteAdminAutoHttp, getAdminAutoHttp, patchAdminAutoHttp } from '@/server/admin/http';

export async function GET(request: Request, context: RouteContext<'/api/admin/autos/[autoId]'>) {
  const { autoId } = await context.params;
  return getAdminAutoHttp(request, autoId);
}

export async function PATCH(request: Request, context: RouteContext<'/api/admin/autos/[autoId]'>) {
  const { autoId } = await context.params;
  return patchAdminAutoHttp(request, autoId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/admin/autos/[autoId]'>) {
  const { autoId } = await context.params;
  return deleteAdminAutoHttp(request, autoId);
}

import { postAdminOwnershipHttp } from '@/server/admin/http';

export async function POST(request: Request, context: RouteContext<'/api/admin/autos/[autoId]/ownerships'>) {
  const { autoId } = await context.params;
  return postAdminOwnershipHttp(request, autoId);
}

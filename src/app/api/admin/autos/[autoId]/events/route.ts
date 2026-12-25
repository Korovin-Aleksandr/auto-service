import { postAdminEventHttp } from '@/server/admin/http';

export async function POST(request: Request, context: RouteContext<'/api/admin/autos/[autoId]/events'>) {
  const { autoId } = await context.params;
  return postAdminEventHttp(request, autoId);
}

import { coverHttp } from '@/server/attachments/http';

export async function PATCH(request: Request, context: RouteContext<'/api/autos/[autoId]/cover'>) {
  const { autoId } = await context.params;
  return coverHttp(request, autoId);
}

import { analyticsHttp } from '@/server/analytics/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/analytics'>) {
  const { autoId } = await context.params;
  return analyticsHttp(request, autoId);
}

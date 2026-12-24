import { getRatingCardHttp } from '@/server/gamification/http';

export async function GET(request: Request, context: RouteContext<'/api/rating/autos/[autoId]/card'>) {
  return getRatingCardHttp(request, (await context.params).autoId);
}

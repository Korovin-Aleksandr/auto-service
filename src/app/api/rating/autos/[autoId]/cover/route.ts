import { ratingCoverHttp } from '@/server/attachments/http';

export async function GET(request: Request, context: RouteContext<'/api/rating/autos/[autoId]/cover'>) {
  return ratingCoverHttp(request, (await context.params).autoId);
}

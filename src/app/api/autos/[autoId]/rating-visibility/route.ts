import { patchRatingVisibility } from '@/server/garage/http';

export async function PATCH(request: Request, context: RouteContext<'/api/autos/[autoId]/rating-visibility'>) {
  return patchRatingVisibility(request, (await context.params).autoId);
}

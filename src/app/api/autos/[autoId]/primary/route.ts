import { putPrimary } from '@/server/garage/http';

export async function PUT(request: Request, context: RouteContext<'/api/autos/[autoId]/primary'>) {
  const { autoId } = await context.params;
  return putPrimary(request, autoId);
}

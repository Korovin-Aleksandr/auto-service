import { getAuto, patchAuto } from '@/server/garage/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]'>) {
  const { autoId } = await context.params;
  return getAuto(request, autoId);
}

export async function PATCH(request: Request, context: RouteContext<'/api/autos/[autoId]'>) {
  const { autoId } = await context.params;
  return patchAuto(request, autoId);
}

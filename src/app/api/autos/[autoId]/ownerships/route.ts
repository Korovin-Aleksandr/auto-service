import { getOwnerships } from '@/server/garage/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/ownerships'>) {
  const { autoId } = await context.params;
  return getOwnerships(request, autoId);
}

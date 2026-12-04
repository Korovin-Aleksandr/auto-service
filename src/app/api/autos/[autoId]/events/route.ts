import { eventsHttp } from '@/server/events/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/events'>) {
  const { autoId } = await context.params;
  return eventsHttp(request, autoId);
}

export async function POST(request: Request, context: RouteContext<'/api/autos/[autoId]/events'>) {
  const { autoId } = await context.params;
  return eventsHttp(request, autoId);
}

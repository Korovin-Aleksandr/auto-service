import { eventHttp } from '@/server/events/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/events/[eventId]'>) {
  const { autoId, eventId } = await context.params;
  return eventHttp(request, autoId, eventId);
}

export async function PATCH(request: Request, context: RouteContext<'/api/autos/[autoId]/events/[eventId]'>) {
  const { autoId, eventId } = await context.params;
  return eventHttp(request, autoId, eventId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/autos/[autoId]/events/[eventId]'>) {
  const { autoId, eventId } = await context.params;
  return eventHttp(request, autoId, eventId);
}

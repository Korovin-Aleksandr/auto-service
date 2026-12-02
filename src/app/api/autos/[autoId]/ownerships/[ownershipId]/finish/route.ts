import { postFinish } from '@/server/garage/http';

export async function POST(request: Request, context: RouteContext<'/api/autos/[autoId]/ownerships/[ownershipId]/finish'>) {
  const { autoId, ownershipId } = await context.params;
  return postFinish(request, autoId, ownershipId);
}

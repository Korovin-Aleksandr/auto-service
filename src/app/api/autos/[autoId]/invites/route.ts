import { postAutoInvite } from '@/server/garage/http';

export async function POST(request: Request, context: RouteContext<'/api/autos/[autoId]/invites'>) {
  return postAutoInvite(request, (await context.params).autoId);
}

import { postAcceptInvite } from '@/server/garage/http';

export async function POST(request: Request, context: RouteContext<'/api/invites/[token]/accept'>) {
  return postAcceptInvite(request, (await context.params).token);
}

import { getInvitePreview } from '@/server/garage/http';

export async function GET(request: Request, context: RouteContext<'/api/invites/[token]'>) {
  return getInvitePreview(request, (await context.params).token);
}

import { revokeUserSession } from '@/server/auth/sessions';

export async function DELETE(request: Request, context: RouteContext<'/api/profile/sessions/[sessionId]'>) {
  const { sessionId } = await context.params;
  return revokeUserSession(request, sessionId);
}

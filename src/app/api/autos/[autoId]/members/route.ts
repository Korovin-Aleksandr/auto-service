import { getAutoMembers } from '@/server/garage/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/members'>) {
  return getAutoMembers(request, (await context.params).autoId);
}

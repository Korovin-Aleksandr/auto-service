import { postLeaveAuto } from '@/server/garage/http';

export async function POST(request: Request, context: RouteContext<'/api/autos/[autoId]/members/leave'>) {
  return postLeaveAuto(request, (await context.params).autoId);
}

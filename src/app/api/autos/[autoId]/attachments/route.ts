import { attachmentsHttp } from '@/server/attachments/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/attachments'>) {
  const { autoId } = await context.params;
  return attachmentsHttp(request, autoId);
}

export async function POST(request: Request, context: RouteContext<'/api/autos/[autoId]/attachments'>) {
  const { autoId } = await context.params;
  return attachmentsHttp(request, autoId);
}

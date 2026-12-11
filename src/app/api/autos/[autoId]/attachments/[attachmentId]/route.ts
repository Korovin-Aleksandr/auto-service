import { attachmentHttp } from '@/server/attachments/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/attachments/[attachmentId]'>) {
  const { autoId, attachmentId } = await context.params;
  return attachmentHttp(request, autoId, attachmentId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/autos/[autoId]/attachments/[attachmentId]'>) {
  const { autoId, attachmentId } = await context.params;
  return attachmentHttp(request, autoId, attachmentId);
}

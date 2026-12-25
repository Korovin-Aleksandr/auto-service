import { deleteAdminAttachmentHttp, getAdminAttachmentHttp } from '@/server/admin/http';

export async function GET(request: Request, context: RouteContext<'/api/admin/attachments/[attachmentId]'>) {
  const { attachmentId } = await context.params;
  return getAdminAttachmentHttp(request, attachmentId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/admin/attachments/[attachmentId]'>) {
  const { attachmentId } = await context.params;
  return deleteAdminAttachmentHttp(request, attachmentId);
}

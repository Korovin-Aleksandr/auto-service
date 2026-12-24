import { getPublicReportAttachmentHttp } from '@/server/reports';

export async function GET(
  request: Request,
  context: RouteContext<'/api/public/reports/[code]/attachments/[attachmentId]'>,
) {
  const { code, attachmentId } = await context.params;
  return getPublicReportAttachmentHttp(request, code, attachmentId);
}

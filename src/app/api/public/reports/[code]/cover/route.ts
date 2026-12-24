import { getPublicReportCoverHttp } from '@/server/reports';

export async function GET(request: Request, context: RouteContext<'/api/public/reports/[code]/cover'>) {
  return getPublicReportCoverHttp(request, (await context.params).code);
}

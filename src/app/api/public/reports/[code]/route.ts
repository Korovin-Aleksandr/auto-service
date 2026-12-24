import { getPublicReportHttp } from '@/server/reports';

export async function GET(request: Request, context: RouteContext<'/api/public/reports/[code]'>) {
  return getPublicReportHttp(request, (await context.params).code);
}

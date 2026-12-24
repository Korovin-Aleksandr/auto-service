import { postUnlockReportHttp } from '@/server/reports';

export async function POST(request: Request, context: RouteContext<'/api/public/reports/[code]/unlock'>) {
  return postUnlockReportHttp(request, (await context.params).code);
}

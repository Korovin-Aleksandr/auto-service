import { postPublicReportHttp } from '@/server/reports';

export async function POST(request: Request) {
  return postPublicReportHttp(request);
}

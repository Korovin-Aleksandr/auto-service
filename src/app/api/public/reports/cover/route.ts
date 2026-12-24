import { getPublicSearchCoverHttp } from '@/server/reports';

export async function GET(request: Request) {
  return getPublicSearchCoverHttp(request);
}

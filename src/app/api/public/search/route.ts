import { postPublicSearchHttp } from '@/server/reports';

export async function POST(request: Request) {
  return postPublicSearchHttp(request);
}

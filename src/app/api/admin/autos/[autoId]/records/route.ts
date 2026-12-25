import { getAdminAutoRecordsHttp } from '@/server/admin/http';

export async function GET(request: Request, context: RouteContext<'/api/admin/autos/[autoId]/records'>) {
  const { autoId } = await context.params;
  return getAdminAutoRecordsHttp(request, autoId);
}

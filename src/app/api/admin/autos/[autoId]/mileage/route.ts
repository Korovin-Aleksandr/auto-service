import { postAdminMileageHttp } from '@/server/admin/http';

export async function POST(request: Request, context: RouteContext<'/api/admin/autos/[autoId]/mileage'>) {
  const { autoId } = await context.params;
  return postAdminMileageHttp(request, autoId);
}

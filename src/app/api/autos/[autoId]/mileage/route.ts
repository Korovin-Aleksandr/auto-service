import { mileageHttp } from '@/server/mileage/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/mileage'>) {
  const { autoId } = await context.params;
  return mileageHttp(request, autoId);
}

export async function POST(request: Request, context: RouteContext<'/api/autos/[autoId]/mileage'>) {
  const { autoId } = await context.params;
  return mileageHttp(request, autoId);
}

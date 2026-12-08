import { fuelHttp } from '@/server/fuel/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/fuel'>) {
  const { autoId } = await context.params;
  return fuelHttp(request, autoId);
}

export async function POST(request: Request, context: RouteContext<'/api/autos/[autoId]/fuel'>) {
  const { autoId } = await context.params;
  return fuelHttp(request, autoId);
}

import { mileageRecordHttp } from '@/server/mileage/http';

export async function PATCH(request: Request, context: RouteContext<'/api/autos/[autoId]/mileage/[recordId]'>) {
  const { autoId, recordId } = await context.params;
  return mileageRecordHttp(request, autoId, recordId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/autos/[autoId]/mileage/[recordId]'>) {
  const { autoId, recordId } = await context.params;
  return mileageRecordHttp(request, autoId, recordId);
}

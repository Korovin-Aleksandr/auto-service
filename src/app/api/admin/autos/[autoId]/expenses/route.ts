import { postAdminExpenseHttp } from '@/server/admin/http';

export async function POST(request: Request, context: RouteContext<'/api/admin/autos/[autoId]/expenses'>) {
  const { autoId } = await context.params;
  return postAdminExpenseHttp(request, autoId);
}

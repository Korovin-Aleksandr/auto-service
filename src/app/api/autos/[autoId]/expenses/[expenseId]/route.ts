import { expenseHttp } from '@/server/expenses/http';

export async function PATCH(request: Request, context: RouteContext<'/api/autos/[autoId]/expenses/[expenseId]'>) {
  const { autoId, expenseId } = await context.params;
  return expenseHttp(request, autoId, expenseId);
}

export async function DELETE(request: Request, context: RouteContext<'/api/autos/[autoId]/expenses/[expenseId]'>) {
  const { autoId, expenseId } = await context.params;
  return expenseHttp(request, autoId, expenseId);
}

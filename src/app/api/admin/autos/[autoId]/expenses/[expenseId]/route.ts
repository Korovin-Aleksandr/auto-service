import { deleteAdminExpenseHttp, patchAdminExpenseHttp } from '@/server/admin/http';

export async function PATCH(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/expenses/[expenseId]'>,
) {
  const { autoId, expenseId } = await context.params;
  return patchAdminExpenseHttp(request, autoId, expenseId);
}

export async function DELETE(
  request: Request,
  context: RouteContext<'/api/admin/autos/[autoId]/expenses/[expenseId]'>,
) {
  const { autoId, expenseId } = await context.params;
  return deleteAdminExpenseHttp(request, autoId, expenseId);
}

import { expensesHttp } from '@/server/expenses/http';

export async function GET(request: Request, context: RouteContext<'/api/autos/[autoId]/expenses'>) {
  const { autoId } = await context.params;
  return expensesHttp(request, autoId);
}

export async function POST(request: Request, context: RouteContext<'/api/autos/[autoId]/expenses'>) {
  const { autoId } = await context.params;
  return expensesHttp(request, autoId);
}

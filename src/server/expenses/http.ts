import 'server-only';

import { z } from 'zod';

import { createExpenseSchema, editExpenseSchema, expenseFiltersSchema, expenseVersionSchema } from '@/entities/expense';
import { authJson } from '@/server/auth/responses';
import { GarageError } from '@/server/garage/access';
import { getHistoryAuto } from '@/server/garage/history-access';
import { garageId, handleGarageRequest, readGarageBody } from '@/server/garage/http';

import { addExpense, editExpense, listExpenses, removeExpense } from './expenses';

export function expensesHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const search = new URL(request.url).searchParams;
    const { item, scope } = await getHistoryAuto(actor.id, autoId, search.get('ownershipId') ?? undefined);
    if (request.method === 'POST') {
      return authJson(await addExpense(scope, await readGarageBody(request, createExpenseSchema)), { status: 201 });
    }

    const filters = expenseFiltersSchema.safeParse({
      category: search.get('category') ?? undefined,
      source: search.get('source') ?? undefined,
      from: search.get('from') ?? undefined,
      to: search.get('to') ?? undefined,
      page: search.get('page') ?? undefined,
    });
    if (!filters.success) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте фильтры.', z.flattenError(filters.error).fieldErrors);
    }
    return authJson(await listExpenses(scope, filters.data, item));
  });
}

export function expenseHttp(request: Request, autoId: string, expenseId: string) {
  return handleGarageRequest(request, async (actor) => {
    const ownershipId = new URL(request.url).searchParams.get('ownershipId') ?? undefined;
    const { scope } = await getHistoryAuto(actor.id, autoId, ownershipId);
    const id = garageId(expenseId);
    if (request.method === 'PATCH') {
      const { unlockedAchievements } = await editExpense(scope, id, await readGarageBody(request, editExpenseSchema));
      return authJson({ success: true, unlockedAchievements });
    } else {
      const { version } = await readGarageBody(request, expenseVersionSchema);
      await removeExpense(scope, id, version);
    }
    return authJson({ success: true });
  });
}

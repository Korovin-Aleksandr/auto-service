import 'server-only';

import { and, eq, gte, lte, sum } from 'drizzle-orm';

import type { EventSnapshot } from '@/entities/auto-event';
import { getDb, type Transaction } from '@/server/db';
import { expense } from '@/server/db/schema';

type ExpenseContext = { autoId: string; ownershipId: string; userId: string };
type ExpenseSource = Pick<EventSnapshot, 'workCost' | 'categoryId' | 'title' | 'eventDate'>;

const expenseCategories = ['maintenance', 'repair', 'tuning', 'improvement', 'tires', 'detailing'] as const;

export async function syncEventExpense(
  tx: Transaction, scope: ExpenseContext, eventId: string, event: ExpenseSource,
) {
  if (event.workCost === null) {
    await tx.delete(expense).where(eq(expense.eventId, eventId));
    return;
  }

  const values = {
    amount: event.workCost,
    title: event.title,
    expenseDate: event.eventDate,
    categoryId: expenseCategories.find((category) => category === event.categoryId) ?? 'other',
  };
  await tx.insert(expense).values({
    ...values, eventId, autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId,
  }).onConflictDoUpdate({ target: expense.eventId, set: values });
}

export async function monthlyWorkExpenses(scope: ExpenseContext, today: string) {
  const firstDay = today.slice(0, 7) + '-01';
  const [result] = await getDb().select({ total: sum(expense.amount) }).from(expense).where(and(
    eq(expense.autoId, scope.autoId), eq(expense.ownershipId, scope.ownershipId), eq(expense.authorId, scope.userId),
    gte(expense.expenseDate, firstDay), lte(expense.expenseDate, today),
  ));
  return result.total === null ? null : BigInt(result.total);
}

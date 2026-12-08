import 'server-only';

import { eq } from 'drizzle-orm';

import type { EventSnapshot } from '@/entities/auto-event';
import type { ExpenseCategoryId } from '@/entities/expense';
import type { Transaction } from '@/server/db';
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

  const categoryId: ExpenseCategoryId = expenseCategories.find((category) => category === event.categoryId) ?? 'other';
  const values = {
    amount: event.workCost,
    title: event.title,
    expenseDate: event.eventDate,
    categoryId,
  };
  await tx.insert(expense).values({
    ...values, eventId, source: 'event', autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId,
  }).onConflictDoUpdate({ target: expense.eventId, set: values });
}

import 'server-only';

import { and, desc, eq, gte, lte, sum } from 'drizzle-orm';

import { eventUrl } from '@/entities/auto-event';
import type { CreateExpense, EditExpense, ExpenseDto, ExpenseFilters, ExpenseListDto } from '@/entities/expense';
import { fuelUrl } from '@/entities/fuel';
import { getRecordAttachmentKeys, removeStorageKeys } from '@/server/attachments/service';
import { getDb, type Transaction } from '@/server/db';
import { expense, fuelRecord, user } from '@/server/db/schema';
import { evaluateGamification, syncAutoCurrentSeasonScore } from '@/server/gamification';
import { GarageError, inaccessible } from '@/server/garage/access';
import {
  assertCanMutateRecord, assertHistoryDate, canMutateRecord, clampRangeToOwnership, lockHistoryPeriod, staleRecord,
  type MileageScope, type OwnershipDateBounds,
} from '@/server/garage/history-access';

const pageSize = 25;
const readSnapshot = { isolationLevel: 'repeatable read', accessMode: 'read only' } as const;
const expenseSelection = {
  id: expense.id,
  categoryId: expense.categoryId,
  title: expense.title,
  description: expense.description,
  amount: expense.amount,
  expenseDate: expense.expenseDate,
  source: expense.source,
  version: expense.version,
};

export function scopedExpenses(scope: MileageScope, expenseId?: string) {
  return and(
    eq(expense.ownershipId, scope.ownershipId),
    eq(expense.autoId, scope.autoId),
    expenseId ? eq(expense.id, expenseId) : undefined,
  );
}

function expenseSourceUrl(scope: MileageScope, eventId: string | null, fuelRecordId: string | null) {
  if (eventId) return eventUrl(scope.autoId, scope.ownershipId, '/' + eventId);
  if (fuelRecordId) return fuelUrl(scope.autoId, scope.ownershipId, { recordId: fuelRecordId });
  return null;
}

function expenseFilterMatch(scope: MileageScope, { category, source, from, to }: ExpenseFilters) {
  return and(
    scopedExpenses(scope),
    category ? eq(expense.categoryId, category) : undefined,
    source ? eq(expense.source, source) : undefined,
    from ? gte(expense.expenseDate, from) : undefined,
    to ? lte(expense.expenseDate, to) : undefined,
  );
}

export async function readExpensePage(db: Pick<Transaction, 'select'>, scope: MileageScope, filters: ExpenseFilters) {
  const rows = await db.select({
    ...expenseSelection,
    authorId: expense.authorId,
    authorName: user.name,
    eventId: expense.eventId,
    fuelRecordId: fuelRecord.id,
  })
    .from(expense)
    .innerJoin(user, eq(user.id, expense.authorId))
    .leftJoin(fuelRecord, and(eq(fuelRecord.expenseId, expense.id), eq(expense.source, 'fuel')))
    .where(expenseFilterMatch(scope, filters)).orderBy(desc(expense.expenseDate), desc(expense.createdAt), desc(expense.id))
    .limit(pageSize + 1).offset((filters.page - 1) * pageSize);

  const expenses: ExpenseDto[] = rows.slice(0, pageSize).map(({ eventId, fuelRecordId, authorId, ...row }) => ({
    ...row,
    sourceUrl: expenseSourceUrl(scope, eventId, fuelRecordId),
    canEdit: canMutateRecord(scope.accessRole, authorId, scope.userId),
  }));
  return { expenses, hasNext: rows.length > pageSize };
}

export function listExpenses(scope: MileageScope, filters: ExpenseFilters, bounds?: OwnershipDateBounds): Promise<ExpenseListDto> {
  const effective = bounds ? clampRangeToOwnership({ from: filters.from, to: filters.to }, bounds) : { from: filters.from, to: filters.to };
  if (!effective) return Promise.resolve({ expenses: [], hasNext: false, totalAmount: '0' });
  const scopedFilters = { ...filters, ...effective };
  return getDb().transaction(async (tx) => {
    const page = await readExpensePage(tx, scope, scopedFilters);
    const [total] = await tx.select({ amount: sum(expense.amount) }).from(expense).where(expenseFilterMatch(scope, scopedFilters));
    return { ...page, totalAmount: total.amount ?? '0' };
  }, readSnapshot);
}

export async function readManualExpense(scope: MileageScope, id: string): Promise<ExpenseDto> {
  const [record] = await getDb()
    .select({ ...expenseSelection, authorId: expense.authorId, authorName: user.name })
    .from(expense)
    .innerJoin(user, eq(user.id, expense.authorId))
    .where(and(scopedExpenses(scope, id), eq(expense.source, 'manual')));
  if (!record) throw inaccessible();
  const { authorId, ...rest } = record;
  return {
    ...rest,
    sourceUrl: null,
    canEdit: canMutateRecord(scope.accessRole, authorId, scope.userId),
  };
}

export function addExpense(scope: MileageScope, data: CreateExpense) {
  return getDb().transaction(async (tx) => {
    const period = await lockHistoryPeriod(tx, scope);
    const { requestId: id, ...values } = data;
    const [existing] = await tx.select({ id: expense.id }).from(expense)
      .where(and(scopedExpenses(scope, id), eq(expense.source, 'manual')));
    if (existing) return { ...existing, unlockedAchievements: [] };

    assertHistoryDate(values.expenseDate, 'expenseDate', period.startedAt);
    const [created] = await tx.insert(expense).values({
      ...values, id, source: 'manual', autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId,
    }).onConflictDoNothing({ target: expense.id }).returning({ id: expense.id });
    if (!created) throw staleRecord();
    const unlockedAchievements = await evaluateGamification(tx, { userId: scope.userId, autoId: scope.autoId });
    return { ...created, unlockedAchievements };
  });
}

async function manualExpenseForWrite(tx: Transaction, scope: MileageScope, id: string, version: number) {
  const period = await lockHistoryPeriod(tx, scope);
  const match = scopedExpenses(scope, id);
  const [existing] = await tx.select({
    source: expense.source, version: expense.version, authorId: expense.authorId,
  }).from(expense).where(match);
  if (!existing) throw inaccessible();
  assertCanMutateRecord(period.accessRole, existing.authorId, scope.userId);
  if (existing.source !== 'manual') {
    throw new GarageError(409, 'LINKED_EXPENSE', 'Измените или удалите расход через исходную запись.');
  }
  if (existing.version !== version) throw staleRecord();
  return { match: and(match, eq(expense.source, 'manual'), eq(expense.version, version)), startedAt: period.startedAt };
}

export function editExpense(scope: MileageScope, id: string, data: EditExpense) {
  return getDb().transaction(async (tx) => {
    const { version, ...values } = data;
    const { match, startedAt } = await manualExpenseForWrite(tx, scope, id, version);
    assertHistoryDate(values.expenseDate, 'expenseDate', startedAt);
    const [updated] = await tx.update(expense).set({ ...values, version: version + 1 })
      .where(match).returning({ id: expense.id });
    if (!updated) throw staleRecord();
    const unlockedAchievements = await evaluateGamification(tx, { userId: scope.userId, autoId: scope.autoId });
    return { unlockedAchievements };
  });
}

export async function removeExpense(scope: MileageScope, id: string, version: number) {
  const keys = await getDb().transaction(async (tx) => {
    const { match } = await manualExpenseForWrite(tx, scope, id, version);
    const attachmentKeys = await getRecordAttachmentKeys(tx, { expenseId: id });
    const [removed] = await tx.delete(expense).where(match).returning({ id: expense.id });
    if (!removed) throw staleRecord();
    await syncAutoCurrentSeasonScore(tx, scope.autoId);
    return attachmentKeys;
  });
  await removeStorageKeys(keys);
}

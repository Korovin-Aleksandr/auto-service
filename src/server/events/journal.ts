import 'server-only';

import { and, desc, eq, gte, ilike, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';

import { mainEventCategories, type EventCategoryId, type JournalEntry, type JournalFilters } from '@/entities/auto-event';
import { fuelTypeNames } from '@/entities/fuel';
import { getDb } from '@/server/db';
import { autoEvent, expense, fuelRecord } from '@/server/db/schema';
import { scopedExpenses } from '@/server/expenses/expenses';
import { fuelRange } from '@/server/fuel/history';
import { clampRangeToOwnership, type MileageScope, type OwnershipDateBounds } from '@/server/garage/history-access';

import { scopedEvents } from './events';

const pageSize = 25;
const fuelNames = sql.join(Object.entries(fuelTypeNames).map(([id, name]) =>
  sql`when ${id} then ${'Заправка (' + name + ')'}`), sql` `);

export async function listJournal(scope: MileageScope, dates: OwnershipDateBounds, filters: JournalFilters) {
  const { category, from, to, minMileage, maxMileage, q, page } = filters;
  const effectiveRange = clampRangeToOwnership({ from, to }, dates);
  if (!effectiveRange) return { entries: [], hasNext: false };

  const db = getDb();
  const events = db.select({
    id: autoEvent.id,
    kind: sql<JournalEntry['kind']>`'event'::text`.as('kind'),
    categoryId: sql<EventCategoryId | null>`${autoEvent.categoryId}`.as('category_id'),
    title: autoEvent.title,
    details: sql<string>`concat_ws(' ', ${autoEvent.description}, ${autoEvent.serviceCenterName})`.as('details'),
    date: sql<string>`to_char(${autoEvent.eventDate}, 'YYYY-MM-DD')`.as('entry_date'),
    mileage: sql<number | null>`${autoEvent.mileage}`.as('mileage'),
    amount: sql<number | null>`${expense.amount}`.mapWith((value: string | null) => value === null ? null : Number(value)).as('amount'),
    time: sql`${autoEvent.createdAt}`.as('entry_time'),
  }).from(autoEvent).leftJoin(expense, eq(expense.eventId, autoEvent.id)).where(and(
    scopedEvents(scope),
    gte(autoEvent.eventDate, effectiveRange.from),
    effectiveRange.to ? lte(autoEvent.eventDate, effectiveRange.to) : undefined,
  ));

  const refuelings = db.select({
    id: fuelRecord.id,
    kind: sql<JournalEntry['kind']>`'fuel'::text`,
    categoryId: sql<EventCategoryId | null>`null::text`,
    title: sql<string>`case ${fuelRecord.fuelType} ${fuelNames} else 'Заправка' end`,
    details: sql<string>`concat_ws(' ', ${fuelRecord.description}, ${fuelRecord.gasStation})`,
    date: sql<string>`to_char(${fuelRecord.refueledAt} at time zone 'Europe/Moscow', 'YYYY-MM-DD')`,
    mileage: sql<number | null>`${fuelRecord.odometer}`,
    amount: sql<number | null>`${expense.amount}`,
    time: sql`${fuelRecord.refueledAt}`,
  }).from(fuelRecord).innerJoin(expense, eq(expense.id, fuelRecord.expenseId))
    .where(fuelRange(scope, effectiveRange));

  const expenses = db.select({
    id: expense.id,
    kind: sql<JournalEntry['kind']>`'expense'::text`,
    categoryId: sql<EventCategoryId | null>`null::text`,
    title: expense.title,
    details: sql<string>`coalesce(${expense.description}, '')`,
    date: sql<string>`to_char(${expense.expenseDate}, 'YYYY-MM-DD')`,
    mileage: sql<number | null>`null::integer`,
    amount: sql<number | null>`${expense.amount}`,
    time: sql`${expense.createdAt}`,
  }).from(expense).where(and(
    scopedExpenses(scope),
    eq(expense.source, 'manual'),
    isNull(expense.eventId),
    gte(expense.expenseDate, effectiveRange.from),
    effectiveRange.to ? lte(expense.expenseDate, effectiveRange.to) : undefined,
  ));

  const entries = unionAll(events, refuelings, expenses).as('journal_entries');
  const categoryMatch = category === 'more' ? notInArray(entries.categoryId, [...mainEventCategories])
    : category === 'fuel' ? eq(entries.kind, 'fuel')
    : category === 'expenses' ? eq(entries.kind, 'expense')
    : category ? eq(entries.categoryId, category) : undefined;
  const pattern = q ? '%' + q.replace(/[\\%_]/g, '\\$&') + '%' : undefined;

  const rows = await db.select({
    id: entries.id, kind: entries.kind, categoryId: entries.categoryId, title: entries.title,
    date: entries.date, mileage: entries.mileage, amount: entries.amount,
  }).from(entries).where(and(
    categoryMatch,
    minMileage === undefined ? undefined : gte(entries.mileage, minMileage),
    maxMileage === undefined ? undefined : lte(entries.mileage, maxMileage),
    pattern ? or(ilike(entries.title, pattern), ilike(entries.details, pattern)) : undefined,
  )).orderBy(desc(entries.date), desc(entries.time), desc(entries.kind), desc(entries.id))
    .limit(pageSize + 1).offset((page - 1) * pageSize);

  const items: JournalEntry[] = rows.slice(0, pageSize).map((row) => ({
    ...row, historical: row.kind === 'event' && row.date < dates.startedAt,
  }));
  return { entries: items, hasNext: rows.length > pageSize };
}

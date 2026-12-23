import 'server-only';

import { and, desc, eq, gte, ilike, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';

import { mainEventCategories, type EventCategoryId, type JournalEntry, type JournalFilters } from '@/entities/auto-event';
import { fuelTypeNames } from '@/entities/fuel';
import { getDb } from '@/server/db';
import { autoEvent, expense, fuelRecord, user } from '@/server/db/schema';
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

  const hasMileageFilter = minMileage !== undefined || maxMileage !== undefined;
  const includeEvents = !category || (category !== 'fuel' && category !== 'expenses');
  const includeFuel = !category || category === 'fuel';
  const includeExpenses = (!category || category === 'expenses') && !hasMileageFilter;
  const eventCategoryFilter = category && category !== 'fuel' && category !== 'expenses' ? category : undefined;

  if (!includeEvents && !includeFuel && !includeExpenses) {
    return { entries: [], hasNext: false };
  }

  const db = getDb();
  const pattern = q ? '%' + q.replace(/[\\%_]/g, '\\$&') + '%' : undefined;
  const offset = (page - 1) * pageSize;
  const mapAmount = (value: string | number | null) => value === null ? null : Number(value);

  const buildEventsQuery = () => db.select({
    id: autoEvent.id,
    kind: sql<JournalEntry['kind']>`'event'::text`.as('kind'),
    categoryId: sql<EventCategoryId | null>`${autoEvent.categoryId}`.as('category_id'),
    title: autoEvent.title,
    date: sql<string>`to_char(${autoEvent.eventDate}, 'YYYY-MM-DD')`.as('entry_date'),
    mileage: sql<number | null>`${autoEvent.mileage}`.as('mileage'),
    amount: sql<number | null>`${expense.amount}`.mapWith(mapAmount).as('amount'),
    authorName: sql<string>`${user.name}`.as('author_name'),
    time: sql`${autoEvent.createdAt}`.as('entry_time'),
  }).from(autoEvent)
    .innerJoin(user, eq(user.id, autoEvent.authorId))
    .leftJoin(expense, eq(expense.eventId, autoEvent.id)).where(and(
    scopedEvents(scope),
    eventCategoryFilter === 'more' ? notInArray(autoEvent.categoryId, [...mainEventCategories])
      : eventCategoryFilter ? eq(autoEvent.categoryId, eventCategoryFilter) : undefined,
    gte(autoEvent.eventDate, effectiveRange.from),
    effectiveRange.to ? lte(autoEvent.eventDate, effectiveRange.to) : undefined,
    minMileage === undefined ? undefined : gte(autoEvent.mileage, minMileage),
    maxMileage === undefined ? undefined : lte(autoEvent.mileage, maxMileage),
    pattern
      ? or(
        ilike(autoEvent.title, pattern),
        ilike(sql`concat_ws(' ', ${autoEvent.description}, ${autoEvent.serviceCenterName})`, pattern),
      )
      : undefined,
  ));

  const fuelTitle = sql<string>`case ${fuelRecord.fuelType} ${fuelNames} else 'Заправка' end`;
  const buildFuelQuery = () => db.select({
    id: fuelRecord.id,
    kind: sql<JournalEntry['kind']>`'fuel'::text`.as('kind'),
    categoryId: sql<EventCategoryId | null>`null::text`.as('category_id'),
    title: fuelTitle.as('title'),
    date: sql<string>`to_char(${fuelRecord.refueledAt} at time zone 'Europe/Moscow', 'YYYY-MM-DD')`.as('entry_date'),
    mileage: sql<number | null>`${fuelRecord.odometer}`.as('mileage'),
    amount: sql<number | null>`${expense.amount}`.mapWith(mapAmount).as('amount'),
    authorName: sql<string>`${user.name}`.as('author_name'),
    time: sql`${fuelRecord.refueledAt}`.as('entry_time'),
  }).from(fuelRecord)
    .innerJoin(user, eq(user.id, fuelRecord.authorId))
    .innerJoin(expense, eq(expense.id, fuelRecord.expenseId)).where(and(
    fuelRange(scope, effectiveRange),
    minMileage === undefined ? undefined : gte(fuelRecord.odometer, minMileage),
    maxMileage === undefined ? undefined : lte(fuelRecord.odometer, maxMileage),
    pattern
      ? or(
        ilike(fuelTitle, pattern),
        ilike(sql`concat_ws(' ', ${fuelRecord.description}, ${fuelRecord.gasStation})`, pattern),
      )
      : undefined,
  ));

  const buildExpensesQuery = () => db.select({
    id: expense.id,
    kind: sql<JournalEntry['kind']>`'expense'::text`.as('kind'),
    categoryId: sql<EventCategoryId | null>`null::text`.as('category_id'),
    title: expense.title,
    date: sql<string>`to_char(${expense.expenseDate}, 'YYYY-MM-DD')`.as('entry_date'),
    mileage: sql<number | null>`null::integer`.as('mileage'),
    amount: sql<number | null>`${expense.amount}`.mapWith(mapAmount).as('amount'),
    authorName: sql<string>`${user.name}`.as('author_name'),
    time: sql`${expense.createdAt}`.as('entry_time'),
  }).from(expense)
    .innerJoin(user, eq(user.id, expense.authorId)).where(and(
    scopedExpenses(scope),
    eq(expense.source, 'manual'),
    isNull(expense.eventId),
    gte(expense.expenseDate, effectiveRange.from),
    effectiveRange.to ? lte(expense.expenseDate, effectiveRange.to) : undefined,
    pattern
      ? or(ilike(expense.title, pattern), ilike(sql`coalesce(${expense.description}, '')`, pattern))
      : undefined,
  ));

  type JournalRow = {
    id: string;
    kind: JournalEntry['kind'];
    categoryId: EventCategoryId | null;
    title: string;
    date: string;
    mileage: number | null;
    amount: number | null;
    authorName: string;
  };

  let rows: JournalRow[];
  if (includeEvents && !includeFuel && !includeExpenses) {
    rows = await buildEventsQuery()
      .orderBy(desc(autoEvent.eventDate), desc(autoEvent.createdAt), desc(autoEvent.id))
      .limit(pageSize + 1)
      .offset(offset);
  } else if (includeFuel && !includeEvents && !includeExpenses) {
    rows = await buildFuelQuery()
      .orderBy(desc(fuelRecord.refueledAt), desc(fuelRecord.id))
      .limit(pageSize + 1)
      .offset(offset);
  } else if (includeExpenses && !includeEvents && !includeFuel) {
    rows = await buildExpensesQuery()
      .orderBy(desc(expense.expenseDate), desc(expense.createdAt), desc(expense.id))
      .limit(pageSize + 1)
      .offset(offset);
  } else {
    const entries = (
      includeExpenses
        ? unionAll(buildEventsQuery(), buildFuelQuery(), buildExpensesQuery())
        : unionAll(buildEventsQuery(), buildFuelQuery())
    ).as('journal_entries');

    rows = await db.select({
      id: entries.id, kind: entries.kind, categoryId: entries.categoryId, title: entries.title,
      date: entries.date, mileage: entries.mileage, amount: entries.amount, authorName: entries.authorName,
    }).from(entries)
      .orderBy(desc(entries.date), desc(entries.time), desc(entries.kind), desc(entries.id))
      .limit(pageSize + 1)
      .offset(offset);
  }

  const items: JournalEntry[] = rows.slice(0, pageSize).map(({ id, kind, categoryId, title, date, mileage, amount, authorName }) => ({
    id, kind, categoryId, title, date, mileage, amount, authorName,
    historical: kind === 'event' && date < dates.startedAt,
  }));
  return { entries: items, hasNext: rows.length > pageSize };
}

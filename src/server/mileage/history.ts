import 'server-only';

import { and, eq, gte, lte, sql } from 'drizzle-orm';

import type { CreateMileage, EditMileage, MileageReading } from '@/entities/mileage';
import { getDb, type Transaction } from '@/server/db';
import { mileageRecord } from '@/server/db/schema';
import { inaccessible } from '@/server/garage/access';
import { assertHistoryDate, lockHistoryPeriod, staleRecord } from '@/server/garage/history-access';

import { assertMileageSequence, mileageAscending, mileageDescending, scopedMileage, type MileageScope } from './store';

const pageSize = 25;

type MileageHistoryQuery = { page: number; recordId?: string; from?: string; to?: string };

export function listMileage(scope: MileageScope, page: number, recordId?: string) {
  return readMileagePage(getDb(), scope, { page, recordId });
}

export async function readMileagePage(db: Pick<Transaction, 'select'>, scope: MileageScope, query: MileageHistoryQuery) {
  const { page, recordId, from, to } = query;
  const history = db.select({
    id: mileageRecord.id,
    eventId: mileageRecord.eventId,
    fuelRecordId: mileageRecord.fuelRecordId,
    mileage: mileageRecord.mileage,
    recordedAt: mileageRecord.recordedAt,
    createdAt: mileageRecord.createdAt,
    source: mileageRecord.source,
    note: mileageRecord.note,
    version: mileageRecord.version,
    ordering: sql<number>`row_number() over (order by ${sql.join(mileageDescending, sql`, `)})`.as('ordering'),
    lowerThanPrevious: sql<boolean>`coalesce(${mileageRecord.mileage} < lag(${mileageRecord.mileage})
      over (order by ${sql.join(mileageAscending, sql`, `)}), false)`.as('lower_than_previous'),
  }).from(mileageRecord).where(scopedMileage(scope)).as('history');

  const rows = await db.select().from(history).where(and(
    recordId ? eq(history.id, recordId) : undefined,
    from ? gte(history.recordedAt, from) : undefined,
    to ? lte(history.recordedAt, to) : undefined,
  ))
    .orderBy(history.ordering).limit(pageSize + 1).offset(recordId ? 0 : (page - 1) * pageSize);

  const readings: MileageReading[] = rows.slice(0, pageSize).map((row) => ({
    id: row.id,
    eventId: row.eventId,
    fuelRecordId: row.fuelRecordId,
    mileage: row.mileage,
    recordedAt: row.recordedAt,
    createdAt: row.createdAt.toISOString(),
    source: row.source,
    note: row.note,
    version: row.version,
    lowerThanPrevious: row.lowerThanPrevious,
  }));
  return { readings, hasNext: rows.length > pageSize };
}

export async function addMileage(scope: MileageScope, data: CreateMileage) {
  assertHistoryDate(data.recordedAt, 'recordedAt');
  return getDb().transaction(async (tx) => {
    await lockHistoryPeriod(tx, scope);
    const match = manualReading(scope, data.requestId);
    const [existing] = await tx.select({ id: mileageRecord.id }).from(mileageRecord).where(match);
    if (existing) return existing;

    const { requestId: id, confirmMileage, ...values } = data;
    const reading = { ...values, id, createdAt: new Date(), source: 'manual' as const };
    await assertMileageSequence(tx, scope, reading, confirmMileage);
    const [created] = await tx.insert(mileageRecord).values({
      ...reading, autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId,
    }).onConflictDoNothing({ target: mileageRecord.id }).returning({ id: mileageRecord.id });
    if (!created) throw staleRecord();
    return created;
  });
}

function manualReading(scope: MileageScope, id: string) {
  return and(scopedMileage(scope), eq(mileageRecord.id, id), eq(mileageRecord.source, 'manual'));
}

export async function editMileage(scope: MileageScope, id: string, data: EditMileage) {
  assertHistoryDate(data.recordedAt, 'recordedAt');
  await getDb().transaction(async (tx) => {
    await lockHistoryPeriod(tx, scope);
    const match = manualReading(scope, id);
    const [existing] = await tx.select().from(mileageRecord).where(match);
    if (!existing) throw inaccessible();
    const { version, confirmMileage, ...values } = data;
    if (existing.version !== version) throw staleRecord();
    if (existing.mileage !== values.mileage || existing.recordedAt !== values.recordedAt) {
      await assertMileageSequence(tx, scope, { ...values, id, createdAt: existing.createdAt }, confirmMileage);
    }
    await tx.update(mileageRecord).set({ ...values, version: version + 1 }).where(match);
  });
}

export async function removeMileage(scope: MileageScope, id: string, version: number) {
  await getDb().transaction(async (tx) => {
    await lockHistoryPeriod(tx, scope);
    const match = manualReading(scope, id);
    const [reading] = await tx.select({ version: mileageRecord.version }).from(mileageRecord).where(match);
    if (!reading) throw inaccessible();
    if (reading.version !== version) throw staleRecord();
    await tx.delete(mileageRecord).where(match);
  });
}

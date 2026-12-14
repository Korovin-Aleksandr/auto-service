import 'server-only';

import { and, eq, gte, lte, sql } from 'drizzle-orm';

import type { CreateMileage, EditMileage, MileageReading } from '@/entities/mileage';
import { getDb, type Transaction } from '@/server/db';
import { mileageRecord } from '@/server/db/schema';
import { evaluateGamification } from '@/server/gamification';
import { inaccessible } from '@/server/garage/access';
import {
  assertHistoryDate, clampRangeToOwnership, lockHistoryPeriod, staleRecord,
  type MileageScope, type OwnershipDateBounds,
} from '@/server/garage/history-access';

import { assertMileageSequence, mileageAscending, mileageDescending, scopedMileage } from './store';

const pageSize = 25;

type MileageHistoryQuery = { page: number; recordId?: string; from?: string; to?: string };

export function listMileage(scope: MileageScope, page: number, bounds?: OwnershipDateBounds) {
  if (!bounds) return readMileagePage(getDb(), scope, { page });
  const range = clampRangeToOwnership({}, bounds);
  if (!range) return Promise.resolve({ readings: [], hasNext: false });
  return readMileagePage(getDb(), scope, { page, ...range });
}

export async function readMileageRecord(scope: MileageScope, recordId: string): Promise<MileageReading | null> {
  const db = getDb();
  const [row] = await db.select().from(mileageRecord).where(and(scopedMileage(scope), eq(mileageRecord.id, recordId)));
  if (!row) return null;

  const sourceOrder = sql`case ${mileageRecord.source} when 'purchase' then 0 when 'sale' then 2 else 1 end`;
  const rowSourceOrder = row.source === 'purchase' ? 0 : row.source === 'sale' ? 2 : 1;
  const order = sql`(${mileageRecord.recordedAt}, ${sourceOrder}, ${mileageRecord.createdAt}, ${mileageRecord.id})`;
  const target = sql`(${row.recordedAt}::date, ${rowSourceOrder}, ${row.createdAt.toISOString()}::timestamptz, ${row.id}::uuid)`;
  const [previous] = await db.select({ mileage: mileageRecord.mileage }).from(mileageRecord)
    .where(and(scopedMileage(scope), sql`${order} < ${target}`))
    .orderBy(...mileageDescending).limit(1);

  return {
    id: row.id,
    eventId: row.eventId,
    fuelRecordId: row.fuelRecordId,
    mileage: row.mileage,
    recordedAt: row.recordedAt,
    createdAt: row.createdAt.toISOString(),
    source: row.source,
    note: row.note,
    version: row.version,
    lowerThanPrevious: previous !== undefined && row.mileage < previous.mileage,
  };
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
    const period = await lockHistoryPeriod(tx, scope);
    assertHistoryDate(data.recordedAt, 'recordedAt', period.startedAt);
    const match = manualReading(scope, data.requestId);
    const [existing] = await tx.select({ id: mileageRecord.id }).from(mileageRecord).where(match);
    if (existing) return { ...existing, unlockedAchievements: [] };

    const { requestId: id, confirmMileage, ...values } = data;
    const reading = { ...values, id, createdAt: new Date(), source: 'manual' as const };
    await assertMileageSequence(tx, scope, reading, confirmMileage);
    const [created] = await tx.insert(mileageRecord).values({
      ...reading, autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId,
    }).onConflictDoNothing({ target: mileageRecord.id }).returning({ id: mileageRecord.id });
    if (!created) throw staleRecord();
    const unlockedAchievements = await evaluateGamification(tx, { userId: scope.userId, autoId: scope.autoId });
    return { ...created, unlockedAchievements };
  });
}

function manualReading(scope: MileageScope, id: string) {
  return and(scopedMileage(scope), eq(mileageRecord.id, id), eq(mileageRecord.source, 'manual'));
}

export async function editMileage(scope: MileageScope, id: string, data: EditMileage) {
  assertHistoryDate(data.recordedAt, 'recordedAt');
  return getDb().transaction(async (tx) => {
    const period = await lockHistoryPeriod(tx, scope);
    assertHistoryDate(data.recordedAt, 'recordedAt', period.startedAt);
    const match = manualReading(scope, id);
    const [existing] = await tx.select().from(mileageRecord).where(match);
    if (!existing) throw inaccessible();
    const { version, confirmMileage, ...values } = data;
    if (existing.version !== version) throw staleRecord();
    if (existing.mileage !== values.mileage || existing.recordedAt !== values.recordedAt) {
      await assertMileageSequence(tx, scope, { ...values, id, createdAt: existing.createdAt }, confirmMileage);
    }
    await tx.update(mileageRecord).set({ ...values, version: version + 1 }).where(match);
    const unlockedAchievements = await evaluateGamification(tx, { userId: scope.userId, autoId: scope.autoId });
    return { unlockedAchievements };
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

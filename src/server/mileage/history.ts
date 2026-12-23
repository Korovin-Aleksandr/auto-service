import 'server-only';

import { and, eq, gte, lte, sql } from 'drizzle-orm';

import type { CreateMileage, EditMileage, MileageReading } from '@/entities/mileage';
import { getDb, type Transaction } from '@/server/db';
import { mileageRecord, user } from '@/server/db/schema';
import { evaluateGamification, syncAutoCurrentSeasonScore } from '@/server/gamification';
import { inaccessible } from '@/server/garage/access';
import {
  assertCanMutateRecord, assertHistoryDate, canMutateRecord, clampRangeToOwnership, lockHistoryPeriod, staleRecord,
  type MileageScope, type OwnershipDateBounds,
} from '@/server/garage/history-access';

import {
  assertMileageSequence, mileageDescending, mileageSourceOrder, mileageSourceRank, scopedMileage,
} from './store';

const pageSize = 25;

type MileageHistoryQuery = { page: number; recordId?: string; from?: string; to?: string };
type MileageRow = typeof mileageRecord.$inferSelect;

const readingSelection = {
  id: mileageRecord.id,
  eventId: mileageRecord.eventId,
  fuelRecordId: mileageRecord.fuelRecordId,
  mileage: mileageRecord.mileage,
  recordedAt: mileageRecord.recordedAt,
  createdAt: mileageRecord.createdAt,
  source: mileageRecord.source,
  note: mileageRecord.note,
  version: mileageRecord.version,
  authorId: mileageRecord.authorId,
  authorName: user.name,
};

type SelectedReading = Pick<
  MileageRow,
  'id' | 'eventId' | 'fuelRecordId' | 'mileage' | 'recordedAt' | 'createdAt' | 'source' | 'note' | 'version' | 'authorId'
> & { authorName: string };

function toMileageReading(
  row: SelectedReading,
  previousMileage: number | undefined,
  scope: MileageScope,
): MileageReading {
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
    lowerThanPrevious: previousMileage !== undefined && row.mileage < previousMileage,
    authorName: row.authorName,
    canEdit: canMutateRecord(scope.accessRole, row.authorId, scope.userId),
  };
}

async function readPreviousMileage(
  db: Pick<Transaction, 'select'>,
  scope: MileageScope,
  row: Pick<SelectedReading, 'id' | 'recordedAt' | 'createdAt' | 'source'>,
): Promise<number | undefined> {
  const order = sql`(${mileageRecord.recordedAt}, ${mileageSourceOrder}, ${mileageRecord.createdAt}, ${mileageRecord.id})`;
  const target = sql`(${row.recordedAt}::date, ${mileageSourceRank(row.source)}, ${row.createdAt.toISOString()}::timestamptz, ${row.id}::uuid)`;
  const [previous] = await db.select({ mileage: mileageRecord.mileage })
    .from(mileageRecord)
    .where(and(scopedMileage(scope), sql`${order} < ${target}`))
    .orderBy(...mileageDescending)
    .limit(1);
  return previous?.mileage;
}

export function listMileage(scope: MileageScope, page: number, bounds?: OwnershipDateBounds) {
  if (!bounds) return readMileagePage(getDb(), scope, { page });
  const range = clampRangeToOwnership({}, bounds);
  if (!range) return Promise.resolve({ readings: [], hasNext: false });
  return readMileagePage(getDb(), scope, { page, ...range });
}

export async function readMileageRecord(scope: MileageScope, recordId: string): Promise<MileageReading | null> {
  const db = getDb();
  const [row] = await db.select(readingSelection).from(mileageRecord)
    .innerJoin(user, eq(user.id, mileageRecord.authorId))
    .where(and(scopedMileage(scope), eq(mileageRecord.id, recordId)));
  if (!row) return null;
  const previousMileage = await readPreviousMileage(db, scope, row);
  return toMileageReading(row, previousMileage, scope);
}

export async function readMileagePage(db: Pick<Transaction, 'select'>, scope: MileageScope, query: MileageHistoryQuery) {
  const { page, recordId, from, to } = query;
  const rangeMatch = and(
    scopedMileage(scope),
    from ? gte(mileageRecord.recordedAt, from) : undefined,
    to ? lte(mileageRecord.recordedAt, to) : undefined,
  );

  if (recordId) {
    const [row] = await db.select(readingSelection).from(mileageRecord)
      .innerJoin(user, eq(user.id, mileageRecord.authorId))
      .where(and(rangeMatch, eq(mileageRecord.id, recordId)));
    if (!row) return { readings: [], hasNext: false };
    const previousMileage = await readPreviousMileage(db, scope, row);
    return { readings: [toMileageReading(row, previousMileage, scope)], hasNext: false };
  }

  const rows = await db.select(readingSelection).from(mileageRecord)
    .innerJoin(user, eq(user.id, mileageRecord.authorId))
    .where(rangeMatch)
    .orderBy(...mileageDescending)
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);

  const hasNext = rows.length > pageSize;
  const pageRows = rows.slice(0, pageSize);
  const oldestPredecessor = hasNext
    ? rows[pageSize].mileage
    : pageRows.length > 0 && from !== undefined
      ? await readPreviousMileage(db, scope, pageRows[pageRows.length - 1])
      : undefined;

  const readings: MileageReading[] = pageRows.map((row, index) => {
    const previousMileage = index + 1 < pageRows.length ? pageRows[index + 1].mileage : oldestPredecessor;
    return toMileageReading(row, previousMileage, scope);
  });
  return { readings, hasNext };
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
    assertCanMutateRecord(period.accessRole, existing.authorId, scope.userId);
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
    const period = await lockHistoryPeriod(tx, scope);
    const match = manualReading(scope, id);
    const [reading] = await tx.select({ version: mileageRecord.version, authorId: mileageRecord.authorId })
      .from(mileageRecord).where(match);
    if (!reading) throw inaccessible();
    assertCanMutateRecord(period.accessRole, reading.authorId, scope.userId);
    if (reading.version !== version) throw staleRecord();
    await tx.delete(mileageRecord).where(match);
    await syncAutoCurrentSeasonScore(tx, scope.autoId);
  });
}

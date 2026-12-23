import 'server-only';

import { and, desc, eq, lt, ne, sql } from 'drizzle-orm';

import {
  calculateRefueling, calculateRefuelingCost, emptyFuelSums, summarizeFuelSums,
  type FuelFilters, type FuelListDto, type FuelRecordDto, type FuelSumValues,
} from '@/entities/fuel';
import { getDb, type Transaction } from '@/server/db';
import { fuelRecord, user } from '@/server/db/schema';
import { inaccessible } from '@/server/garage/access';
import {
  canMutateRecord, clampRangeToOwnership, type MileageScope, type OwnershipDateBounds,
} from '@/server/garage/history-access';

export type FuelRow = typeof fuelRecord.$inferSelect;

const pageSize = 25;
const readSnapshot = { isolationLevel: 'repeatable read', accessMode: 'read only' } as const;
const calculationSelection = {
  id: fuelRecord.id, refueledAt: fuelRecord.refueledAt,
  liters: fuelRecord.liters, pricePerLiter: fuelRecord.pricePerLiter, distanceKm: fuelRecord.distanceKm,
};

export function scopedFuelRecords(scope: MileageScope, id?: string) {
  return and(
    eq(fuelRecord.ownershipId, scope.ownershipId), eq(fuelRecord.autoId, scope.autoId),
    id ? eq(fuelRecord.id, id) : undefined,
  );
}

export function fuelRange(scope: MileageScope, { from, to }: Pick<FuelFilters, 'from' | 'to'>) {
  return and(
    scopedFuelRecords(scope),
    from ? sql`${fuelRecord.refueledAt} >= (${from}::date::timestamp at time zone 'Europe/Moscow')` : undefined,
    to ? sql`${fuelRecord.refueledAt} < ((${to}::date + 1)::timestamp at time zone 'Europe/Moscow')` : undefined,
  );
}

export async function findFuelRecord(tx: Transaction, scope: MileageScope, id: string) {
  const [record] = await tx.select().from(fuelRecord).where(scopedFuelRecords(scope, id));
  return record;
}

export function fuelRecordDto(
  record: FuelRow,
  meta?: { authorName?: string; canEdit?: boolean },
): FuelRecordDto {
  return {
    id: record.id,
    expenseId: record.expenseId,
    fuelType: record.fuelType,
    liters: record.liters,
    pricePerLiter: Number(record.pricePerLiter),
    distanceKm: record.distanceKm,
    odometer: record.odometer,
    gasStation: record.gasStation,
    description: record.description,
    refueledAt: record.refueledAt.toISOString(),
    refuelingCost: Number(calculateRefuelingCost(record.liters, record.pricePerLiter)),
    calculation: calculateRefueling(record),
    version: record.version,
    ...(meta?.authorName !== undefined ? { authorName: meta.authorName } : {}),
    ...(meta?.canEdit !== undefined ? { canEdit: meta.canEdit } : {}),
  };
}

const recordCost = sql`round(${fuelRecord.liters} * ${fuelRecord.pricePerLiter})`;
const hasDistance = sql`${fuelRecord.distanceKm} is not null`;

// Per-record costs are rounded to kopecks the same way as calculateRefuelingCost,
// so the SQL sums match the iterative summarizeFuel accumulation exactly.
const sumSelection = {
  purchasedMilliliters: sql<string>`(coalesce(sum(${fuelRecord.liters}), 0) * 1000)::bigint::text`,
  paidKopecks: sql<string>`coalesce(sum(${recordCost}), 0)::bigint::text`,
  distanceTenths: sql<string>`(coalesce(sum(${fuelRecord.distanceKm}), 0) * 10)::bigint::text`,
  millilitersWithDistance: sql<string>`(coalesce(sum(${fuelRecord.liters}) filter (where ${hasDistance}), 0) * 1000)::bigint::text`,
  costWithDistance: sql<string>`coalesce(sum(${recordCost}) filter (where ${hasDistance}), 0)::bigint::text`,
  intervalCount: sql<number>`count(*) filter (where ${hasDistance})::int`,
  recordCount: sql<number>`count(*)::int`,
};

type SumRow = { [K in keyof typeof sumSelection]: string | number };

function toFuelSums(row: SumRow): FuelSumValues & { recordCount: number } {
  return {
    purchasedMilliliters: BigInt(row.purchasedMilliliters),
    paidKopecks: BigInt(row.paidKopecks),
    distanceTenths: BigInt(row.distanceTenths),
    millilitersWithDistance: BigInt(row.millilitersWithDistance),
    costWithDistance: BigInt(row.costWithDistance),
    intervalCount: Number(row.intervalCount),
    recordCount: Number(row.recordCount),
  };
}

type FuelSums = ReturnType<typeof toFuelSums>;

export async function readFuelSums(
  tx: Pick<Transaction, 'select'>, scope: MileageScope, range: Pick<FuelFilters, 'from' | 'to'>,
): Promise<FuelSums> {
  const [row] = await tx.select(sumSelection).from(fuelRecord).where(fuelRange(scope, range));
  return toFuelSums(row);
}

const fuelMonth = sql<string>`to_char(${fuelRecord.refueledAt} at time zone 'Europe/Moscow', 'YYYY-MM')`;

export async function readFuelMonthSums(
  tx: Pick<Transaction, 'select'>, scope: MileageScope, range: Pick<FuelFilters, 'from' | 'to'>,
) {
  const rows = await tx.select({ month: fuelMonth, ...sumSelection }).from(fuelRecord)
    .where(fuelRange(scope, range)).groupBy(fuelMonth).orderBy(fuelMonth);
  return rows.map(({ month, ...sums }) => ({ month, sums: toFuelSums(sums) }));
}

export async function readFuelHistoryPage(
  tx: Pick<Transaction, 'select'>, scope: MileageScope, range: Pick<FuelFilters, 'from' | 'to'>, page: number,
) {
  const rows = await tx.select({ ...calculationSelection, authorName: user.name })
    .from(fuelRecord)
    .innerJoin(user, eq(user.id, fuelRecord.authorId))
    .where(fuelRange(scope, range))
    .orderBy(desc(fuelRecord.refueledAt)).limit(pageSize + 1).offset((page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
}

export function listFuelRecords(scope: MileageScope, filters: FuelFilters, bounds?: OwnershipDateBounds): Promise<FuelListDto> {
  const effective = bounds ? clampRangeToOwnership({ from: filters.from, to: filters.to }, bounds) : { from: filters.from, to: filters.to };
  if (!effective) {
    return Promise.resolve({
      records: [], summary: summarizeFuelSums(emptyFuelSums), months: [], hasNext: false,
    });
  }
  const scopedFilters = { ...filters, ...effective };
  return getDb().transaction(async (tx) => {
    const page = await tx.select({ record: fuelRecord, authorName: user.name })
      .from(fuelRecord)
      .innerJoin(user, eq(user.id, fuelRecord.authorId))
      .where(fuelRange(scope, scopedFilters))
      .orderBy(desc(fuelRecord.refueledAt)).limit(pageSize + 1).offset((filters.page - 1) * pageSize);
    const sums = await readFuelSums(tx, scope, scopedFilters);
    const months = await readFuelMonthSums(tx, scope, scopedFilters);
    return {
      records: page.slice(0, pageSize).map(({ record, authorName }) =>
        fuelRecordDto(record, { authorName, canEdit: canMutateRecord(scope.accessRole, record.authorId, scope.userId) })),
      summary: summarizeFuelSums(sums),
      months: months.map(({ month, sums: monthSums }) => ({ month, summary: summarizeFuelSums(monthSums) })),
      hasNext: page.length > pageSize,
    };
  }, readSnapshot);
}

export async function readPreviousFuelOdometer(scope: MileageScope, before: string, omitId?: string) {
  const [record] = await getDb().select({ odometer: fuelRecord.odometer }).from(fuelRecord).where(and(
    scopedFuelRecords(scope), lt(fuelRecord.refueledAt, new Date(before)), omitId ? ne(fuelRecord.id, omitId) : undefined,
  )).orderBy(desc(fuelRecord.refueledAt)).limit(1);
  return record?.odometer ?? null;
}

export function readFuelRecord(scope: MileageScope, id: string) {
  return getDb().transaction(async (tx) => {
    const [row] = await tx.select({ record: fuelRecord, authorName: user.name })
      .from(fuelRecord)
      .innerJoin(user, eq(user.id, fuelRecord.authorId))
      .where(scopedFuelRecords(scope, id));
    if (!row) throw inaccessible();
    return fuelRecordDto(row.record, {
      authorName: row.authorName,
      canEdit: canMutateRecord(scope.accessRole, row.record.authorId, scope.userId),
    });
  }, readSnapshot);
}

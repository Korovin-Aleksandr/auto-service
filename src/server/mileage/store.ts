import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, gte, ne, sql } from 'drizzle-orm';

import type { Transaction } from '@/server/db';
import { mileageRecord } from '@/server/db/schema';
import { GarageError } from '@/server/garage/access';
import type { MileageScope } from '@/server/garage/history-access';

type ReadingOrder = {
  id: string;
  recordedAt: string;
  createdAt: Date;
};

export const mileageSourceOrder = sql`(case ${mileageRecord.source} when 'purchase' then 0 when 'sale' then 2 else 1 end)`;

export function mileageSourceRank(source: typeof mileageRecord.$inferSelect.source): number {
  return source === 'purchase' ? 0 : source === 'sale' ? 2 : 1;
}

export const mileageAscending = [
  asc(mileageRecord.recordedAt), asc(mileageSourceOrder), asc(mileageRecord.createdAt), asc(mileageRecord.id),
];
export const mileageDescending = [
  desc(mileageRecord.recordedAt), desc(mileageSourceOrder), desc(mileageRecord.createdAt), desc(mileageRecord.id),
];

export function scopedMileage({ autoId, ownershipId, userId }: MileageScope) {
  return and(
    eq(mileageRecord.autoId, autoId), eq(mileageRecord.ownershipId, ownershipId), eq(mileageRecord.authorId, userId),
  );
}

export async function assertMileageSequence(
  tx: Transaction, scope: MileageScope, reading: ReadingOrder & { mileage: number }, confirmed?: boolean,
  field: 'mileage' | 'odometer' = 'mileage',
) {
  if (confirmed) return;

  const order = sql`(${mileageRecord.recordedAt}, ${mileageSourceOrder}, ${mileageRecord.createdAt}, ${mileageRecord.id})`;
  const target = sql`(${reading.recordedAt}::date, 1, ${reading.createdAt.toISOString()}::timestamptz, ${reading.id}::uuid)`;
  const { rows: [neighbors] } = await tx.execute<{ previous: number | null; next: number | null }>(sql`
    select
      (select ${mileageRecord.mileage} from ${mileageRecord}
        where ${scopedMileage(scope)} and ${mileageRecord.id} <> ${reading.id} and ${order} < ${target}
        order by ${sql.join(mileageDescending, sql`, `)} limit 1) as previous,
      (select ${mileageRecord.mileage} from ${mileageRecord}
        where ${scopedMileage(scope)} and ${mileageRecord.id} <> ${reading.id} and ${order} > ${target}
        order by ${sql.join(mileageAscending, sql`, `)} limit 1) as next
  `);

  if (neighbors.previous !== null && reading.mileage < neighbors.previous
    || neighbors.next !== null && reading.mileage > neighbors.next) {
    throw new GarageError(409, 'MILEAGE_CONFIRMATION_REQUIRED', 'Показание расходится с соседними записями.', {
      [field]: ['Проверьте дату и пробег или подтвердите значение. При необходимости добавьте пояснение.'],
    });
  }
}

type LinkedMileage = { source: 'event'; eventId: string } | { source: 'fuel'; fuelRecordId: string };

async function syncLinkedMileage(
  tx: Transaction, scope: MileageScope, link: LinkedMileage,
  snapshot: { recordedAt: string; mileage: number | null }, confirmed?: boolean,
) {
  const sourceMatch = link.source === 'event'
    ? eq(mileageRecord.eventId, link.eventId) : eq(mileageRecord.fuelRecordId, link.fuelRecordId);
  const match = and(scopedMileage(scope), sourceMatch);
  const [existing] = await tx.select().from(mileageRecord).where(match);
  if (snapshot.mileage === null) {
    if (existing) await tx.delete(mileageRecord).where(match);
    return;
  }
  if (existing?.mileage === snapshot.mileage && existing.recordedAt === snapshot.recordedAt) return;

  const reading = {
    id: existing?.id ?? randomUUID(),
    recordedAt: snapshot.recordedAt,
    mileage: snapshot.mileage,
    createdAt: existing?.createdAt ?? new Date(),
  };
  await assertMileageSequence(tx, scope, reading, confirmed, link.source === 'fuel' ? 'odometer' : 'mileage');
  if (existing) {
    await tx.update(mileageRecord).set({ mileage: reading.mileage, recordedAt: reading.recordedAt }).where(match);
  } else {
    await tx.insert(mileageRecord).values({
      ...reading, ...link, autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId,
    });
  }
}

export function syncEventMileage(
  tx: Transaction, scope: MileageScope, eventId: string,
  { eventDate, mileage }: { eventDate: string; mileage: number | null }, confirmed?: boolean,
) {
  return syncLinkedMileage(tx, scope, { source: 'event', eventId }, { recordedAt: eventDate, mileage }, confirmed);
}

export function syncFuelMileage(
  tx: Transaction, scope: MileageScope, fuelRecordId: string,
  snapshot: { recordedAt: string; mileage: number | null }, confirmed?: boolean,
) {
  return syncLinkedMileage(tx, scope, { source: 'fuel', fuelRecordId }, snapshot, confirmed);
}

export async function assertPurchaseSequence(
  tx: Transaction, scope: MileageScope, startedAt: string, mileage: number | null, confirmed?: number | null,
) {
  if (mileage === null || confirmed === mileage) return;

  const [next] = await tx.select({ mileage: mileageRecord.mileage }).from(mileageRecord).where(and(
    scopedMileage(scope), ne(mileageRecord.source, 'purchase'), gte(mileageRecord.recordedAt, startedAt),
  )).orderBy(...mileageAscending).limit(1);
  if (next && mileage > next.mileage) {
    throw new GarageError(400, 'HIGHER_MILEAGE_CONFIRMATION_REQUIRED', 'Подтвердите показание одометра.', {
      purchaseMileage: ['Пробег при покупке больше следующего показания. Проверьте или подтвердите значение.'],
    });
  }
}

export async function syncOwnershipMileage(
  tx: Transaction, scope: MileageScope, source: 'purchase' | 'sale', recordedAt: string, mileage: number | null,
) {
  if (mileage === null) {
    await tx.delete(mileageRecord).where(and(scopedMileage(scope), eq(mileageRecord.source, source)));
    return;
  }
  await tx.insert(mileageRecord).values({
    autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId, source, recordedAt, mileage,
  }).onConflictDoUpdate({
    target: [mileageRecord.ownershipId, mileageRecord.source],
    targetWhere: sql`${mileageRecord.source} in ('purchase', 'sale')`,
    set: { mileage, recordedAt },
  });
}

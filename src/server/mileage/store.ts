import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, gte, ne, sql } from 'drizzle-orm';

import type { Transaction } from '@/server/db';
import { mileageRecord } from '@/server/db/schema';
import { GarageError } from '@/server/garage/access';

export type MileageScope = { autoId: string; ownershipId: string; userId: string };

type ReadingOrder = {
  id: string;
  recordedAt: string;
  createdAt: Date;
};

const sourceOrder = sql`case ${mileageRecord.source} when 'purchase' then 0 when 'sale' then 2 else 1 end`;

export const mileageAscending = [
  asc(mileageRecord.recordedAt), asc(sourceOrder), asc(mileageRecord.createdAt), asc(mileageRecord.id),
];
export const mileageDescending = [
  desc(mileageRecord.recordedAt), desc(sourceOrder), desc(mileageRecord.createdAt), desc(mileageRecord.id),
];

export function scopedMileage({ autoId, ownershipId, userId }: MileageScope) {
  return and(
    eq(mileageRecord.autoId, autoId), eq(mileageRecord.ownershipId, ownershipId), eq(mileageRecord.authorId, userId),
  );
}

export async function assertMileageSequence(
  tx: Transaction, scope: MileageScope, reading: ReadingOrder & { mileage: number }, confirmed?: boolean,
) {
  if (confirmed) return;

  const order = sql`(${mileageRecord.recordedAt}, ${sourceOrder}, ${mileageRecord.createdAt}, ${mileageRecord.id})`;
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
      mileage: ['Проверьте дату и пробег или подтвердите значение. При необходимости добавьте пояснение.'],
    });
  }
}

export async function syncEventMileage(
  tx: Transaction, scope: MileageScope, eventId: string,
  snapshot: { eventDate: string; mileage: number | null }, confirmed?: boolean,
) {
  const match = and(scopedMileage(scope), eq(mileageRecord.eventId, eventId));
  const [existing] = await tx.select().from(mileageRecord).where(match);
  if (snapshot.mileage === null) {
    if (existing) await tx.delete(mileageRecord).where(match);
    return;
  }
  if (existing?.mileage === snapshot.mileage && existing.recordedAt === snapshot.eventDate) return;

  const reading = {
    id: existing?.id ?? randomUUID(),
    recordedAt: snapshot.eventDate,
    mileage: snapshot.mileage,
    createdAt: existing?.createdAt ?? new Date(),
    source: 'event' as const,
  };
  await assertMileageSequence(tx, scope, reading, confirmed);
  if (existing) {
    await tx.update(mileageRecord).set({ mileage: reading.mileage, recordedAt: reading.recordedAt }).where(match);
  } else {
    await tx.insert(mileageRecord).values({
      ...reading, eventId, autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId,
    });
  }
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

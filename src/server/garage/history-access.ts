import 'server-only';

import { and, eq } from 'drizzle-orm';

import { autoIdSchema } from '@/entities/auto';
import type { Transaction } from '@/server/db';
import { autoOwnership } from '@/server/db/schema';

import { GarageError, inaccessible } from './access';
import { garageDate, garageToday, listOwnerships } from './autos';

export type MileageScope = { autoId: string; ownershipId: string; userId: string };
export type OwnershipDateBounds = { startedAt: string; endedAt: string | null };

export async function getHistoryAuto(userId: string, autoId: unknown, ownershipId?: unknown) {
  const parsedAuto = autoIdSchema.safeParse(autoId);
  const parsedPeriod = autoIdSchema.optional().safeParse(ownershipId);
  if (!parsedAuto.success || !parsedPeriod.success) throw inaccessible();
  const periods = await listOwnerships(userId, parsedAuto.data);
  const item = parsedPeriod.data
    ? periods.find((period) => period.ownershipId === parsedPeriod.data)
    : periods.find((period) => period.status === 'active') ?? periods[0];
  if (!item) throw inaccessible();
  return { item, periods, scope: { userId, autoId: item.id, ownershipId: item.ownershipId } };
}

export async function lockHistoryPeriod(tx: Transaction, scope: MileageScope) {
  const [period] = await tx.select({ status: autoOwnership.status, startedAt: autoOwnership.startedAt })
    .from(autoOwnership).where(and(
      eq(autoOwnership.id, scope.ownershipId), eq(autoOwnership.autoId, scope.autoId), eq(autoOwnership.userId, scope.userId),
    )).for('update');
  if (!period) throw inaccessible();
  if (period.status === 'ended') {
    throw new GarageError(403, 'OWNERSHIP_ENDED', 'В завершённом периоде доступен просмотр истории.');
  }
  return { startedAt: period.startedAt };
}

export function assertHistoryDate(
  value: string,
  field: 'eventDate' | 'recordedAt' | 'expenseDate',
  startedAt?: string,
) {
  if (value > garageToday()) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте дату.', {
      [field]: ['Укажите дату не позднее сегодняшней.'],
    });
  }
  if (startedAt && value < startedAt) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте дату.', {
      [field]: ['Дата не может быть раньше начала владения.'],
    });
  }
}

export function assertFuelDate(refueledAt: Date, startedAt: string) {
  if (garageDate(refueledAt) < startedAt) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте дату заправки.', {
      refueledAt: ['Дата заправки не может быть раньше начала владения.'],
    });
  }
}

export function clampRangeToOwnership(
  range: { from?: string; to?: string },
  bounds: OwnershipDateBounds,
): { from: string; to?: string } | null {
  const from = !range.from || range.from < bounds.startedAt ? bounds.startedAt : range.from;
  const to = bounds.endedAt && (!range.to || range.to > bounds.endedAt) ? bounds.endedAt : range.to;
  if (to !== undefined && from > to) return null;
  return { from, to };
}

export function staleRecord() {
  return new GarageError(409, 'STALE_RECORD', 'Запись уже изменилась. Откройте её заново.');
}

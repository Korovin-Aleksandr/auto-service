import 'server-only';

import { and, eq } from 'drizzle-orm';

import { autoIdSchema } from '@/entities/auto';
import type { Transaction } from '@/server/db';
import { autoOwnership } from '@/server/db/schema';
import type { MileageScope } from '@/server/mileage/store';

import { GarageError, inaccessible } from './access';
import { garageToday, listOwnerships } from './autos';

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
  const [period] = await tx.select({ status: autoOwnership.status }).from(autoOwnership).where(and(
    eq(autoOwnership.id, scope.ownershipId), eq(autoOwnership.autoId, scope.autoId), eq(autoOwnership.userId, scope.userId),
  )).for('update');
  if (!period) throw inaccessible();
  if (period.status === 'ended') {
    throw new GarageError(403, 'OWNERSHIP_ENDED', 'В завершённом периоде доступен просмотр истории.');
  }
}

export function assertHistoryDate(value: string, field: 'eventDate' | 'recordedAt' | 'expenseDate') {
  if (value > garageToday()) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте дату.', {
      [field]: ['Укажите дату не позднее сегодняшней.'],
    });
  }
}

export function staleRecord() {
  return new GarageError(409, 'STALE_RECORD', 'Запись уже изменилась. Откройте её заново.');
}

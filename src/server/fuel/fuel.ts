import 'server-only';

import { and, eq, sql } from 'drizzle-orm';

import { calculateRefuelingCost, fuelTypeNames, profileFuelType, type AutoFuelType, type CreateFuel, type DeleteFuel, type EditFuel, type FuelType } from '@/entities/fuel';
import { getRecordAttachmentKeys, removeStorageKeys } from '@/server/attachments/service';
import { getDb, type Transaction } from '@/server/db';
import { auto, expense, fuelRecord } from '@/server/db/schema';
import { evaluateGamification, syncAutoCurrentSeasonScore } from '@/server/gamification';
import { GarageError, inaccessible } from '@/server/garage/access';
import { garageDate } from '@/server/garage/autos';
import {
  assertCanMutateRecord, assertFuelDate, lockHistoryPeriod, staleRecord, type MileageScope,
} from '@/server/garage/history-access';
import { syncFuelMileage } from '@/server/mileage/store';

import { findFuelRecord, fuelRecordDto, scopedFuelRecords, type FuelRow } from './history';

async function assertUniqueRefuelingTime(tx: Transaction, scope: MileageScope, refueledAt: Date, id: string) {
  const [sameTime] = await tx.select({ id: fuelRecord.id }).from(fuelRecord)
    .where(and(scopedFuelRecords(scope), eq(fuelRecord.refueledAt, refueledAt)));
  if (sameTime && sameTime.id !== id) {
    throw refuelingTimeConflict();
  }
}

function refuelingTimeConflict() {
  return new GarageError(409, 'FUEL_TIME_CONFLICT', 'На это время уже записана заправка.', {
    refueledAt: ['Укажите другое время заправки.'],
  });
}

// Covers the race between the pre-check above and the unique index in a concurrent transaction.
function isRefuelingTimeConflict(error: unknown) {
  const candidate = typeof error === 'object' && error !== null && 'cause' in error && error.cause
    ? error.cause : error;
  return typeof candidate === 'object' && candidate !== null
    && (candidate as { code?: unknown }).code === '23505'
    && (candidate as { constraint?: unknown }).constraint === 'fuel_record_ownership_time_key';
}

async function withRefuelingTimeConflict<T>(action: Promise<T>): Promise<T> {
  try {
    return await action;
  } catch (error) {
    if (isRefuelingTimeConflict(error)) throw refuelingTimeConflict();
    throw error;
  }
}

async function fuelRecordForWrite(tx: Transaction, scope: MileageScope, id: string, version: number) {
  const period = await lockHistoryPeriod(tx, scope);
  const record = await findFuelRecord(tx, scope, id);
  if (!record) throw inaccessible();
  assertCanMutateRecord(period.accessRole, record.authorId, scope.userId);
  if (record.version !== version) throw staleRecord();
  return { record, startedAt: period.startedAt };
}

function fuelForWrite(scope: MileageScope, id: string, version: number) {
  return and(scopedFuelRecords(scope, id), eq(fuelRecord.version, version));
}

function fuelExpenseFields(record: Pick<FuelRow, 'fuelType' | 'description' | 'liters' | 'pricePerLiter'>, expenseDate: string) {
  return {
    title: `Заправка (${fuelTypeNames[record.fuelType]})`,
    description: record.description,
    amount: Number(calculateRefuelingCost(record.liters, record.pricePerLiter)),
    expenseDate,
  };
}

function linkedFuelExpense(scope: MileageScope, id: string) {
  return and(
    eq(expense.id, id), eq(expense.source, 'fuel'),
    eq(expense.ownershipId, scope.ownershipId), eq(expense.autoId, scope.autoId),
  );
}

function refuelingFuelType(profileType: AutoFuelType, selected?: FuelType): FuelType {
  if (profileType === 'diesel' && (selected === undefined || selected === 'diesel')) return 'diesel';
  if (profileType === 'gasoline' && selected && selected !== 'diesel') return selected;

  const message = profileType === 'gasoline' ? 'Выберите марку бензина.' : 'Для этого автомобиля используется дизельное топливо.';
  throw new GarageError(400, 'VALIDATION_ERROR', message, { fuelType: [message] });
}

export function addFuelRecord(scope: MileageScope, data: CreateFuel) {
  return withRefuelingTimeConflict(getDb().transaction(async (tx) => {
    const period = await lockHistoryPeriod(tx, scope);
    const {
      requestId: id, refueledAt, pricePerLiter, confirmMileage,
      fuelType: selectedFuel, gasStation, description, liters, distanceKm, odometer
    } = data;
    const existing = await findFuelRecord(tx, scope, id);
    if (existing) return { record: fuelRecordDto(existing), unlockedAchievements: [] };

    const [profile] = await tx.select({ fuelType: auto.fuelType }).from(auto).where(eq(auto.id, scope.autoId));
    const profileType = profileFuelType(profile?.fuelType);
    if (!profileType) {
      throw new GarageError(409, 'AUTO_FUEL_TYPE_REQUIRED', 'Укажите топливо в характеристиках автомобиля.');
    }
    const values = {
      liters, distanceKm, odometer, fuelType: refuelingFuelType(profileType, selectedFuel), gasStation: gasStation ?? null, description: description ?? null,
      refueledAt: new Date(refueledAt), pricePerLiter: BigInt(pricePerLiter),
    };
    assertFuelDate(values.refueledAt, period.startedAt);
    const ownership = { autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId };
    await assertUniqueRefuelingTime(tx, scope, values.refueledAt, id);
    const date = garageDate(values.refueledAt);
    const [payment] = await tx.insert(expense).values({
      ...ownership, ...fuelExpenseFields(values, date), categoryId: 'fuel', source: 'fuel',
    }).returning({ id: expense.id });
    const [created] = await tx.insert(fuelRecord).values({ ...ownership, ...values, id, expenseId: payment.id })
      .onConflictDoNothing({ target: fuelRecord.id }).returning();
    if (!created) throw staleRecord();

    if (created.odometer !== null) {
      await syncFuelMileage(tx, scope, id, { recordedAt: date, mileage: created.odometer }, confirmMileage);
    }
    const unlockedAchievements = await evaluateGamification(tx, { userId: scope.userId, autoId: scope.autoId });
    return { record: fuelRecordDto(created), unlockedAchievements };
  }));
}

export function editFuelRecord(scope: MileageScope, id: string, data: EditFuel) {
  return withRefuelingTimeConflict(getDb().transaction(async (tx) => {
    const {
      version, refueledAt, pricePerLiter, confirmMileage,
      fuelType: selectedFuel, gasStation, description, liters, distanceKm, odometer
    } = data;
    const { record: existing, startedAt } = await fuelRecordForWrite(tx, scope, id, version);
    const [profile] = await tx.select({ fuelType: auto.fuelType }).from(auto).where(eq(auto.id, scope.autoId));
    const profileType = profileFuelType(profile?.fuelType) ?? (existing.fuelType === 'diesel' ? 'diesel' : 'gasoline');
    const values = {
      liters, distanceKm, fuelType: refuelingFuelType(profileType, selectedFuel ?? existing.fuelType),
      odometer: odometer === undefined ? existing.odometer : odometer,
      refueledAt: new Date(refueledAt), pricePerLiter: BigInt(pricePerLiter),
      gasStation: gasStation === undefined ? existing.gasStation : gasStation,
      description: description === undefined ? existing.description : description,
    };
    assertFuelDate(values.refueledAt, startedAt);
    if (existing.refueledAt.getTime() !== values.refueledAt.getTime()) {
      await assertUniqueRefuelingTime(tx, scope, values.refueledAt, id);
    }

    const [updated] = await tx.update(fuelRecord).set({ ...values, version: version + 1 })
      .where(fuelForWrite(scope, id, version)).returning();
    if (!updated) throw staleRecord();
    const date = garageDate(updated.refueledAt);
    const [payment] = await tx.update(expense).set({
      ...fuelExpenseFields(updated, date), version: sql`${expense.version} + 1`,
    }).where(linkedFuelExpense(scope, updated.expenseId)).returning({ id: expense.id });
    if (!payment) throw new Error('Missing fuel expense');

    await syncFuelMileage(tx, scope, id, { recordedAt: date, mileage: updated.odometer }, confirmMileage);
    const unlockedAchievements = await evaluateGamification(tx, { userId: scope.userId, autoId: scope.autoId });
    return { record: fuelRecordDto(updated), unlockedAchievements };
  }));
}

export async function removeFuelRecord(scope: MileageScope, id: string, { version }: DeleteFuel) {
  const keys = await getDb().transaction(async (tx) => {
    await fuelRecordForWrite(tx, scope, id, version);

    const attachmentKeys = await getRecordAttachmentKeys(tx, { fuelRecordId: id });
    const [removed] = await tx.delete(fuelRecord).where(fuelForWrite(scope, id, version))
      .returning({ expenseId: fuelRecord.expenseId });
    if (!removed) throw staleRecord();
    const [payment] = await tx.delete(expense).where(linkedFuelExpense(scope, removed.expenseId))
      .returning({ id: expense.id });
    if (!payment) throw new Error('Missing fuel expense');
    await syncAutoCurrentSeasonScore(tx, scope.autoId);
    return attachmentKeys;
  });
  await removeStorageKeys(keys);
}

import 'server-only';

import { and, desc, eq, gte, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { SelectedFields } from 'drizzle-orm/pg-core';
import { cache } from 'react';

import type {
  ActiveAutoTarget, AutoAccessRole, CreateAuto, EditAuto, FinishOwnership, GarageAuto, OwnedAuto,
} from '@/entities/auto';
import { getDb, type Transaction } from '@/server/db';
import {
  auto, autoAccessInvite, autoAccessMember, autoBrand, autoEvent, autoLicensePlateHistory,
  autoModel, autoOwnership, expense, fuelRecord, mileageRecord, user,
} from '@/server/db/schema';
import { evaluateGamification, syncAutoCurrentSeasonScore } from '@/server/gamification';
import { assertPurchaseSequence, mileageDescending, syncOwnershipMileage } from '@/server/mileage/store';
import { moscowTimeZone } from '@/shared/lib/calendar-date';

import { GarageError, inaccessible } from './access';

const ownedAutoBaseSelection = {
  id: auto.id,
  vin: auto.vin,
  brandId: auto.brandId,
  brand: autoBrand.name,
  modelId: auto.modelId,
  model: autoModel.name,
  generation: auto.generation,
  productionYear: auto.productionYear,
  engineCode: auto.engineCode,
  engineVolume: auto.engineVolume,
  horsepower: auto.horsepower,
  fuelType: auto.fuelType,
  transmission: auto.transmission,
  driveType: auto.driveType,
  bodyType: auto.bodyType,
  color: auto.color,
  ownershipId: autoOwnership.id,
  licensePlate: autoOwnership.licensePlate,
  startedAt: autoOwnership.startedAt,
  endedAt: autoOwnership.endedAt,
  status: autoOwnership.status,
  source: autoOwnership.source,
  verificationStatus: autoOwnership.verificationStatus,
  nickname: autoOwnership.nickname,
  description: autoOwnership.description,
  purchaseMileage: autoOwnership.purchaseMileage,
  saleMileage: autoOwnership.saleMileage,
  purchasePrice: autoOwnership.purchasePrice,
  salePrice: autoOwnership.salePrice,
  ratingEnabled: autoOwnership.ratingEnabled,
  coverImageId: autoOwnership.coverImageId,
  ownerName: user.name,
};

function effectivePrimarySql(userId: string) {
  return sql<boolean>`(case when ${autoOwnership.userId} = ${userId} then ${autoOwnership.isPrimary} else coalesce(${autoAccessMember.isPrimary}, false) end)`;
}

function accessRoleSql(userId: string) {
  return sql<AutoAccessRole>`(case when ${autoOwnership.userId} = ${userId} then 'owner' else 'editor' end)`;
}

function hasCoauthorsSql() {
  return sql<boolean>`(
    exists(
      select 1 from ${autoAccessMember} m
      where m.ownership_id = ${autoOwnership.id} and m.status = 'active'
    )
    or exists(
      select 1 from ${autoEvent} ev
      where ev.ownership_id = ${autoOwnership.id} and ev.author_id <> ${autoOwnership.userId}
    )
    or exists(
      select 1 from ${fuelRecord} fr
      where fr.ownership_id = ${autoOwnership.id} and fr.author_id <> ${autoOwnership.userId}
    )
    or exists(
      select 1 from ${expense} ex
      where ex.ownership_id = ${autoOwnership.id} and ex.author_id <> ${autoOwnership.userId}
    )
    or exists(
      select 1 from ${mileageRecord} mr
      where mr.ownership_id = ${autoOwnership.id} and mr.author_id <> ${autoOwnership.userId}
    )
  )`;
}

function accessibleOwnershipWhere(userId: string) {
  return or(
    eq(autoOwnership.userId, userId),
    and(eq(autoOwnership.status, 'active'), isNotNull(autoAccessMember.id)),
  );
}

function ownedAutos<Fields extends SelectedFields>(userId: string, fields: Fields) {
  const db = getDb();
  const reading = db.select({
    mileage: mileageRecord.mileage, source: mileageRecord.source, recordedAt: mileageRecord.recordedAt,
  }).from(mileageRecord).where(and(
    eq(mileageRecord.ownershipId, autoOwnership.id),
    gte(mileageRecord.recordedAt, autoOwnership.startedAt),
    sql`(${autoOwnership.endedAt} is null or ${mileageRecord.recordedAt} <= ${autoOwnership.endedAt})`,
  ))
    .orderBy(...mileageDescending).limit(1).as('latest_mileage');
  return db.select({
    ...fields,
    ...ownedAutoBaseSelection,
    isPrimary: effectivePrimarySql(userId),
    accessRole: accessRoleSql(userId),
    hasCoauthors: hasCoauthorsSql(),
    currentMileage: { mileage: reading.mileage, source: reading.source, recordedAt: reading.recordedAt },
  })
    .from(autoOwnership)
    .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
    .innerJoin(user, eq(user.id, autoOwnership.userId))
    .leftJoin(
      autoAccessMember,
      and(
        eq(autoAccessMember.ownershipId, autoOwnership.id),
        eq(autoAccessMember.userId, userId),
        eq(autoAccessMember.status, 'active'),
      ),
    )
    .leftJoinLateral(reading, sql`true`);
}

// A lateral left join may yield an object with null fields instead of null; normalize it at the boundary.
function normalizeOwnedAuto<Row extends { currentMileage: OwnedAuto['currentMileage'] }>(row: Row): Row {
  return row.currentMileage?.mileage == null ? { ...row, currentMileage: null } : row;
}

export async function listAutos(userId: string) {
  const primary = effectivePrimarySql(userId);
  const autos = await ownedAutos(userId, {}).where(accessibleOwnershipWhere(userId))
    .orderBy(desc(primary), desc(autoOwnership.startedAt), desc(autoOwnership.createdAt));
  return autos.map(normalizeOwnedAuto);
}

export async function listGarageAutos(userId: string): Promise<GarageAuto[]> {
  const primary = effectivePrimarySql(userId);
  const items = await ownedAutos(userId, {
    eventCount: sql<number>`(select count(*) from ${autoEvent}
      where ${autoEvent.ownershipId} = ${autoOwnership.id}
        and ${autoEvent.eventDate} >= ${autoOwnership.startedAt}
        and (${autoOwnership.endedAt} is null or ${autoEvent.eventDate} <= ${autoOwnership.endedAt}))`.mapWith(Number),
    totalExpenses: sql<string>`(select coalesce(sum(${expense.amount}), 0)::text from ${expense}
      where ${expense.ownershipId} = ${autoOwnership.id}
        and ${expense.expenseDate} >= ${autoOwnership.startedAt}
        and (${autoOwnership.endedAt} is null or ${expense.expenseDate} <= ${autoOwnership.endedAt}))`,
  }).where(accessibleOwnershipWhere(userId))
    .orderBy(desc(primary), desc(autoOwnership.startedAt), desc(autoOwnership.createdAt));
  return items.map(normalizeOwnedAuto);
}

export const listActiveAutoTargets = cache(async (userId: string): Promise<ActiveAutoTarget[]> => {
  const primary = effectivePrimarySql(userId);
  const rows = await getDb().select({
    id: autoOwnership.autoId,
    ownershipId: autoOwnership.id,
    isPrimary: primary,
    accessRole: accessRoleSql(userId),
    nickname: autoOwnership.nickname,
    licensePlate: autoOwnership.licensePlate,
    brand: autoBrand.name,
    model: autoModel.name,
  })
    .from(autoOwnership)
    .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
    .leftJoin(
      autoAccessMember,
      and(
        eq(autoAccessMember.ownershipId, autoOwnership.id),
        eq(autoAccessMember.userId, userId),
        eq(autoAccessMember.status, 'active'),
      ),
    )
    .where(and(eq(autoOwnership.status, 'active'), accessibleOwnershipWhere(userId)))
    .orderBy(desc(primary), desc(autoOwnership.startedAt), desc(autoOwnership.createdAt));

  return rows.map(({ nickname, brand, model, ...rest }) => ({
    ...rest,
    label: nickname || `${brand} ${model}`,
  }));
});

export const listOwnerships = cache(async (userId: string, autoId: string): Promise<OwnedAuto[]> => {
  const periods = (await ownedAutos(userId, {})
    .where(and(eq(autoOwnership.autoId, autoId), accessibleOwnershipWhere(userId)))
    .orderBy(desc(autoOwnership.startedAt), desc(autoOwnership.createdAt))).map(normalizeOwnedAuto);
  if (!periods.length) throw inaccessible();
  return periods;
});

const moscowDate = new Intl.DateTimeFormat('sv-SE', { timeZone: moscowTimeZone });

export function garageDate(date: Date) {
  return moscowDate.format(date).padStart(10, '0');
}

export function garageToday() {
  return garageDate(new Date());
}

function validateDate(value: string, field: 'startedAt' | 'endedAt', earliest = '0001-01-01') {
  if (value < earliest || value > garageToday()) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте даты владения.', {
      [field]: [value < earliest ? 'Дата раньше начала владения.' : 'Укажите дату не позднее сегодняшней.'],
    });
  }
}

async function validateModel(tx: Transaction, brandId: string, modelId: string) {
  const [item] = await tx.select({ id: autoModel.id }).from(autoModel)
    .where(and(eq(autoModel.id, modelId), eq(autoModel.brandId, brandId)));
  if (!item) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте выбранную модель.', {
      modelId: ['Выберите модель этой марки.'],
    });
  }
}

function licensePlateConflict() {
  return new GarageError(409, 'LICENSE_PLATE_UNAVAILABLE', 'Этот гос. номер уже закреплён за другим активным автомобилем.', {
    licensePlate: ['Этот гос. номер уже используется другим активным автомобилем.'],
  });
}

function isLicensePlateConflict(error: unknown) {
  const candidate = typeof error === 'object' && error !== null && 'cause' in error && error.cause
    ? error.cause : error;
  return typeof candidate === 'object' && candidate !== null
    && (candidate as { code?: unknown }).code === '23505'
    && (candidate as { constraint?: unknown }).constraint === 'auto_ownership_active_license_plate_key';
}

async function withLicensePlateConflict<T>(action: Promise<T>): Promise<T> {
  try {
    return await action;
  } catch (error) {
    if (isLicensePlateConflict(error)) throw licensePlateConflict();
    throw error;
  }
}

function splitCreateAuto({
  licensePlate, nickname, description, startedAt, purchaseMileage, purchasePrice, ...characteristics
}: Omit<CreateAuto, 'vin'>) {
  return { characteristics, period: { licensePlate, nickname, description, startedAt, purchaseMileage, purchasePrice } };
}

function splitEditAuto({
  licensePlate, nickname, description, purchaseMileage, purchasePrice, ...characteristics
}: Omit<EditAuto, 'confirmedPurchaseMileage'>) {
  return { characteristics, period: { licensePlate, nickname, description, purchaseMileage, purchasePrice } };
}

async function latestOwnershipRecordDate(tx: Transaction, ownershipId: string) {
  const [eventRow] = await tx.select({ date: sql<string | null>`max(${autoEvent.eventDate})::text` })
    .from(autoEvent).where(eq(autoEvent.ownershipId, ownershipId));
  const [expenseRow] = await tx.select({ date: sql<string | null>`max(${expense.expenseDate})::text` })
    .from(expense).where(eq(expense.ownershipId, ownershipId));
  const [fuelRow] = await tx.select({
    date: sql<string | null>`max(to_char(${fuelRecord.refueledAt} at time zone 'Europe/Moscow', 'YYYY-MM-DD'))`,
  }).from(fuelRecord).where(eq(fuelRecord.ownershipId, ownershipId));
  const [mileageRow] = await tx.select({ date: sql<string | null>`max(${mileageRecord.recordedAt})::text` })
    .from(mileageRecord).where(and(eq(mileageRecord.ownershipId, ownershipId), ne(mileageRecord.source, 'sale')));
  const dates = [eventRow?.date, expenseRow?.date, fuelRow?.date, mileageRow?.date].filter((d): d is string => Boolean(d));
  return dates.length ? dates.sort().at(-1)! : null;
}

export async function lockActiveOwnerPeriod(tx: Transaction, userId: string, autoId: string, ownershipId?: string) {
  const [period] = await tx.select().from(autoOwnership)
    .where(and(
      eq(autoOwnership.userId, userId), eq(autoOwnership.autoId, autoId), eq(autoOwnership.status, 'active'),
      ownershipId ? eq(autoOwnership.id, ownershipId) : undefined,
    )).for('update');
  if (!period) throw inaccessible();
  return period;
}

export async function createAuto(userId: string, { vin, ...data }: CreateAuto) {
  validateDate(data.startedAt, 'startedAt');
  const { characteristics, period } = splitCreateAuto(data);
  return getDb().transaction(async (tx) => {
    await validateModel(tx, characteristics.brandId, characteristics.modelId);
    const [created] = await tx.insert(auto).values({ ...characteristics, vin })
      .onConflictDoNothing({ target: auto.vin }).returning({ id: auto.id });
    if (!created) throw new GarageError(409, 'VIN_UNAVAILABLE', 'Этот VIN нельзя добавить в гараж. Обратитесь в поддержку, если считаете это ошибкой.');
    const [ownership] = await withLicensePlateConflict(tx.insert(autoOwnership).values({
      ...period, autoId: created.id, userId,
    }).returning({ id: autoOwnership.id }));
    await tx.insert(autoLicensePlateHistory).values({
      autoId: created.id,
      ownershipId: ownership.id,
      changedByUserId: userId,
      licensePlate: period.licensePlate,
    });
    await syncOwnershipMileage(tx, { userId, autoId: created.id, ownershipId: ownership.id },
      'purchase', data.startedAt, data.purchaseMileage);
    const unlockedAchievements = await evaluateGamification(tx, { userId, autoId: created.id });
    return { ...created, unlockedAchievements };
  });
}

export async function editAuto(userId: string, autoId: string, data: EditAuto) {
  const { confirmedPurchaseMileage, ...input } = data;
  const { characteristics, period } = splitEditAuto(input);
  return getDb().transaction(async (tx) => {
    const active = await lockActiveOwnerPeriod(tx, userId, autoId);
    if (characteristics.brandId !== undefined || characteristics.modelId !== undefined) {
      const [current] = await tx.select({ brandId: auto.brandId, modelId: auto.modelId })
        .from(auto).where(eq(auto.id, active.autoId));
      await validateModel(tx, characteristics.brandId ?? current.brandId, characteristics.modelId ?? current.modelId);
    }
    if (Object.keys(characteristics).length) {
      await tx.update(auto).set(characteristics).where(eq(auto.id, active.autoId));
    }
    if (Object.values(period).some((value) => value !== undefined)) {
      await withLicensePlateConflict(tx.update(autoOwnership).set(period).where(eq(autoOwnership.id, active.id)));
      if (period.licensePlate !== undefined && period.licensePlate !== active.licensePlate) {
        const changedAt = new Date();
        await tx.update(autoLicensePlateHistory)
          .set({ effectiveTo: changedAt })
          .where(and(eq(autoLicensePlateHistory.ownershipId, active.id), isNull(autoLicensePlateHistory.effectiveTo)));
        await tx.insert(autoLicensePlateHistory).values({
          autoId: active.autoId,
          ownershipId: active.id,
          changedByUserId: userId,
          licensePlate: period.licensePlate,
          effectiveFrom: changedAt,
        });
      }
      if (period.purchaseMileage !== undefined) {
        const scope = { userId, autoId, ownershipId: active.id, accessRole: 'owner' as const };
        await assertPurchaseSequence(tx, scope, active.startedAt, period.purchaseMileage, confirmedPurchaseMileage);
        await syncOwnershipMileage(tx, scope, 'purchase', active.startedAt, period.purchaseMileage);
      }
    }
    const unlockedAchievements = await evaluateGamification(tx, { userId, autoId: active.autoId });
    return { unlockedAchievements };
  });
}

export async function finishOwnership(userId: string, autoId: string, ownershipId: string, data: FinishOwnership) {
  return getDb().transaction(async (tx) => {
    const period = await lockActiveOwnerPeriod(tx, userId, autoId, ownershipId);
    validateDate(data.endedAt, 'endedAt', period.startedAt);
    const latestRecordDate = await latestOwnershipRecordDate(tx, period.id);
    if (latestRecordDate && data.endedAt < latestRecordDate) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте дату завершения владения.', {
        endedAt: ['Дата завершения не может быть раньше последней записи этого периода.'],
      });
    }
    if (data.saleMileage !== null && data.confirmedSaleMileage !== data.saleMileage) {
      const [previous] = await tx.select({ mileage: mileageRecord.mileage }).from(mileageRecord).where(and(
        eq(mileageRecord.ownershipId, period.id), lte(mileageRecord.recordedAt, data.endedAt),
      )).orderBy(...mileageDescending).limit(1);
      const reference = Math.max(previous?.mileage ?? 0, period.purchaseMileage ?? 0);
      if (data.saleMileage < reference) {
        throw new GarageError(400, 'LOWER_MILEAGE_CONFIRMATION_REQUIRED', 'Подтвердите показание одометра.', {
          saleMileage: ['Пробег при завершении меньше предыдущего показания или пробега при покупке. Проверьте или подтвердите значение.'],
        });
      }
    }
    const now = new Date();
    await tx.update(autoOwnership).set({
      endedAt: data.endedAt, saleMileage: data.saleMileage, salePrice: data.salePrice,
      status: 'ended', isPrimary: false, ratingEnabled: false,
    }).where(eq(autoOwnership.id, period.id));
    await tx.update(autoAccessMember)
      .set({ status: 'revoked', isPrimary: false, endedAt: now })
      .where(and(eq(autoAccessMember.ownershipId, period.id), eq(autoAccessMember.status, 'active')));
    await tx.update(autoAccessInvite)
      .set({ revokedAt: now })
      .where(and(
        eq(autoAccessInvite.ownershipId, period.id),
        isNull(autoAccessInvite.usedAt),
        isNull(autoAccessInvite.revokedAt),
      ));
    await tx.update(autoLicensePlateHistory)
      .set({ effectiveTo: now })
      .where(and(eq(autoLicensePlateHistory.ownershipId, period.id), isNull(autoLicensePlateHistory.effectiveTo)));
    await syncOwnershipMileage(tx, { userId, autoId, ownershipId }, 'sale', data.endedAt, data.saleMileage);
    await syncAutoCurrentSeasonScore(tx, autoId);
  });
}

export async function setAutoRatingVisibility(userId: string, autoId: string, ratingEnabled: boolean) {
  return getDb().transaction(async (tx) => {
    const period = await lockActiveOwnerPeriod(tx, userId, autoId);
    if (period.ratingEnabled !== ratingEnabled) {
      await tx.update(autoOwnership).set({ ratingEnabled }).where(eq(autoOwnership.id, period.id));
    }
    await syncAutoCurrentSeasonScore(tx, period.autoId);
    return { ratingEnabled };
  });
}

export async function selectPrimaryAuto(userId: string, autoId: string) {
  return getDb().transaction(async (tx) => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for('no key update');

    const [owned] = await tx.select({ id: autoOwnership.id, isPrimary: autoOwnership.isPrimary })
      .from(autoOwnership)
      .where(and(
        eq(autoOwnership.userId, userId),
        eq(autoOwnership.autoId, autoId),
        eq(autoOwnership.status, 'active'),
      ))
      .for('update');

    if (owned) {
      if (owned.isPrimary) return;
      await tx.update(autoOwnership).set({ isPrimary: false })
        .where(and(eq(autoOwnership.userId, userId), eq(autoOwnership.isPrimary, true)));
      await tx.update(autoAccessMember).set({ isPrimary: false })
        .where(and(eq(autoAccessMember.userId, userId), eq(autoAccessMember.isPrimary, true)));
      await tx.update(autoOwnership).set({ isPrimary: true }).where(eq(autoOwnership.id, owned.id));
      return;
    }

    const [membership] = await tx.select({ id: autoAccessMember.id, isPrimary: autoAccessMember.isPrimary })
      .from(autoAccessMember)
      .innerJoin(autoOwnership, eq(autoOwnership.id, autoAccessMember.ownershipId))
      .where(and(
        eq(autoAccessMember.userId, userId),
        eq(autoAccessMember.autoId, autoId),
        eq(autoAccessMember.status, 'active'),
        eq(autoOwnership.status, 'active'),
      ))
      .for('update');

    if (!membership) throw inaccessible();
    if (membership.isPrimary) return;

    await tx.update(autoOwnership).set({ isPrimary: false })
      .where(and(eq(autoOwnership.userId, userId), eq(autoOwnership.isPrimary, true)));
    await tx.update(autoAccessMember).set({ isPrimary: false })
      .where(and(eq(autoAccessMember.userId, userId), eq(autoAccessMember.isPrimary, true)));
    await tx.update(autoAccessMember).set({ isPrimary: true }).where(eq(autoAccessMember.id, membership.id));
  });
}

import 'server-only';

import { and, desc, eq } from 'drizzle-orm';

import type { CreateAuto, EditAuto, FinishOwnership } from '@/entities/auto';
import { getDb } from '@/server/db';
import { auto, autoBrand, autoModel, autoOwnership, user } from '@/server/db/schema';

import { GarageError, inaccessible } from './access';

const ownedAutoSelection = {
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
  isPrimary: autoOwnership.isPrimary,
};

function ownedAutos() {
  return getDb().select(ownedAutoSelection)
    .from(autoOwnership)
    .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId));
}

export function listAutos(userId: string) {
  return ownedAutos().where(eq(autoOwnership.userId, userId))
    .orderBy(desc(autoOwnership.isPrimary), desc(autoOwnership.startedAt), desc(autoOwnership.createdAt));
}

export async function listOwnerships(userId: string, autoId: string) {
  const periods = await ownedAutos()
    .where(and(eq(autoOwnership.userId, userId), eq(autoOwnership.autoId, autoId)))
    .orderBy(desc(autoOwnership.startedAt), desc(autoOwnership.createdAt));
  if (!periods.length) throw inaccessible();
  return periods;
}

export type OwnedAuto = Awaited<ReturnType<typeof listAutos>>[number];

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

export function garageToday() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(new Date());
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

function splitAuto<T extends EditAuto>({
  nickname, description, startedAt, purchaseMileage, purchasePrice, ...characteristics
}: T) {
  return { characteristics, period: { nickname, description, startedAt, purchaseMileage, purchasePrice } };
}

async function lockActivePeriod(tx: Transaction, userId: string, autoId: string, ownershipId?: string) {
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
  const { characteristics, period } = splitAuto(data);
  return getDb().transaction(async (tx) => {
    await validateModel(tx, characteristics.brandId, characteristics.modelId);
    const [created] = await tx.insert(auto).values({ ...characteristics, vin })
      .onConflictDoNothing({ target: auto.vin }).returning({ id: auto.id });
    if (!created) throw new GarageError(409, 'VIN_UNAVAILABLE', 'Этот VIN нельзя добавить в гараж. Обратитесь в поддержку, если считаете это ошибкой.');
    await tx.insert(autoOwnership).values({ ...period, startedAt: data.startedAt, autoId: created.id, userId });
    return created;
  });
}

export async function editAuto(userId: string, autoId: string, data: EditAuto) {
  if (data.startedAt !== undefined) validateDate(data.startedAt, 'startedAt');
  const { characteristics, period } = splitAuto(data);
  return getDb().transaction(async (tx) => {
    const active = await lockActivePeriod(tx, userId, autoId);
    if (characteristics.brandId !== undefined || characteristics.modelId !== undefined) {
      const [current] = await tx.select({ brandId: auto.brandId, modelId: auto.modelId })
        .from(auto).where(eq(auto.id, active.autoId));
      await validateModel(tx, characteristics.brandId ?? current.brandId, characteristics.modelId ?? current.modelId);
    }
    if (Object.keys(characteristics).length) {
      await tx.update(auto).set(characteristics).where(eq(auto.id, active.autoId));
    }
    if (Object.values(period).some((value) => value !== undefined)) {
      await tx.update(autoOwnership).set(period).where(eq(autoOwnership.id, active.id));
    }
  });
}

export async function finishOwnership(userId: string, autoId: string, ownershipId: string, data: FinishOwnership) {
  return getDb().transaction(async (tx) => {
    const period = await lockActivePeriod(tx, userId, autoId, ownershipId);
    validateDate(data.endedAt, 'endedAt', period.startedAt);
    if (data.saleMileage !== null && period.purchaseMileage !== null
      && data.saleMileage < period.purchaseMileage && data.confirmedSaleMileage !== data.saleMileage) {
      throw new GarageError(400, 'LOWER_MILEAGE_CONFIRMATION_REQUIRED', 'Подтвердите показание одометра.', {
        saleMileage: ['Пробег при завершении меньше показания при покупке. Проверьте или подтвердите значение.'],
      });
    }
    await tx.update(autoOwnership).set({
      endedAt: data.endedAt, saleMileage: data.saleMileage, salePrice: data.salePrice,
      status: 'ended', isPrimary: false,
    }).where(eq(autoOwnership.id, period.id));
  });
}

export async function selectPrimaryAuto(userId: string, autoId: string) {
  return getDb().transaction(async (tx) => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for('no key update');
    const period = await lockActivePeriod(tx, userId, autoId);
    if (period.isPrimary) return;
    await tx.update(autoOwnership).set({ isPrimary: false })
      .where(and(eq(autoOwnership.userId, userId), eq(autoOwnership.isPrimary, true)));
    await tx.update(autoOwnership).set({ isPrimary: true }).where(eq(autoOwnership.id, period.id));
  });
}

import 'server-only';

import { and, desc, eq, ilike, isNull, notInArray, or, sql } from 'drizzle-orm';

import type {
  AdminAutoDetailDto, AdminAutoListItemDto, AdminAutoListResponse, AdminCreateAuto,
  AdminDeleteResultDto, AdminEditAuto, AdminOwnership, AdminOwnershipDto,
} from '@/entities/admin';
import { normalizeLicensePlate } from '@/entities/auto';
import { getDb, type Transaction } from '@/server/db';
import {
  attachment, auto, autoAccessInvite, autoAccessMember, autoBrand, autoEvent,
  autoLicensePlateHistory, autoModel, autoOwnership, autoReport, expense, fuelRecord,
  mileageRecord, user,
} from '@/server/db/schema';
import { syncAutoCurrentSeasonScore } from '@/server/gamification';
import { GarageError, inaccessible, type GarageActor } from '@/server/garage/access';
import { garageToday } from '@/server/garage/autos';
import { syncOwnershipMileage } from '@/server/mileage/store';

import { recordAdminAudit } from './audit';
import { cleanupS3KeysBestEffort, deleteAutosInTx, deleteOwnershipInTx } from './cascade';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pgError(error: unknown): { code?: string; constraint?: string } {
  const cause = typeof error === 'object' && error !== null && 'cause' in error && error.cause ? error.cause : error;
  if (typeof cause !== 'object' || cause === null) return {};
  return {
    code: typeof (cause as { code?: unknown }).code === 'string' ? (cause as { code: string }).code : undefined,
    constraint: typeof (cause as { constraint?: unknown }).constraint === 'string'
      ? (cause as { constraint: string }).constraint
      : undefined,
  };
}

function mapOwnershipConflict(error: unknown): never {
  const pg = pgError(error);
  if (pg.code === '23505') {
    if (pg.constraint === 'auto_ownership_active_license_plate_key') {
      throw new GarageError(409, 'LICENSE_PLATE_UNAVAILABLE', 'Этот гос. номер уже используется другим активным автомобилем.', {
        licensePlate: ['Этот гос. номер уже закреплён за другим активным автомобилем.'],
      });
    }
    if (pg.constraint === 'auto_ownership_active_auto_key') {
      throw new GarageError(409, 'ACTIVE_OWNERSHIP_EXISTS', 'У автомобиля уже есть активный период владения.', {
        status: ['У автомобиля может быть только один активный период владения. Сначала завершите текущий.'],
      });
    }
  }
  throw error;
}

async function assertBrandModel(tx: Transaction, brandId: string, modelId: string) {
  const [model] = await tx
    .select({ id: autoModel.id })
    .from(autoModel)
    .where(and(eq(autoModel.id, modelId), eq(autoModel.brandId, brandId)));
  if (!model) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте выбранную модель.', {
      modelId: ['Выберите модель указанной марки.'],
    });
  }
}

async function assertUserExists(tx: Transaction, userId: string) {
  const [found] = await tx
    .select({ id: user.id, email: user.email, name: user.name })
    .from(user)
    .where(eq(user.id, userId));
  if (!found) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Пользователь не найден.', {
      userId: ['Выберите существующего пользователя.'],
    });
  }
  return found;
}

async function clearUserPrimaryAuto(tx: Transaction, userId: string) {
  await tx.update(autoOwnership).set({ isPrimary: false })
    .where(and(eq(autoOwnership.userId, userId), eq(autoOwnership.isPrimary, true)));
  await tx.update(autoAccessMember).set({ isPrimary: false })
    .where(and(eq(autoAccessMember.userId, userId), eq(autoAccessMember.isPrimary, true)));
}

function assertNotFutureDate(value: string, field: 'startedAt' | 'endedAt') {
  if (value > garageToday()) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте даты владения.', {
      [field]: ['Укажите дату не позднее сегодняшней.'],
    });
  }
}

async function ownershipRecordDateRange(tx: Transaction, ownershipId: string) {
  const [eventRow] = await tx.select({
    min: sql<string | null>`min(${autoEvent.eventDate})::text`,
    max: sql<string | null>`max(${autoEvent.eventDate})::text`,
  }).from(autoEvent).where(eq(autoEvent.ownershipId, ownershipId));

  const [expenseRow] = await tx.select({
    min: sql<string | null>`min(${expense.expenseDate})::text`,
    max: sql<string | null>`max(${expense.expenseDate})::text`,
  }).from(expense).where(eq(expense.ownershipId, ownershipId));

  const [fuelRow] = await tx.select({
    min: sql<string | null>`min(to_char(${fuelRecord.refueledAt} at time zone 'Europe/Moscow', 'YYYY-MM-DD'))`,
    max: sql<string | null>`max(to_char(${fuelRecord.refueledAt} at time zone 'Europe/Moscow', 'YYYY-MM-DD'))`,
  }).from(fuelRecord).where(eq(fuelRecord.ownershipId, ownershipId));

  const [mileageRow] = await tx.select({
    min: sql<string | null>`min(${mileageRecord.recordedAt})::text`,
    max: sql<string | null>`max(${mileageRecord.recordedAt})::text`,
  }).from(mileageRecord).where(and(
    eq(mileageRecord.ownershipId, ownershipId),
    notInArray(mileageRecord.source, ['purchase', 'sale']),
  ));

  const mins = [eventRow?.min, expenseRow?.min, fuelRow?.min, mileageRow?.min].filter((d): d is string => Boolean(d)).sort();
  const maxs = [eventRow?.max, expenseRow?.max, fuelRow?.max, mileageRow?.max].filter((d): d is string => Boolean(d)).sort();
  return {
    earliest: mins[0] ?? null,
    latest: maxs.at(-1) ?? null,
  };
}

export async function listAdminAutos(options?: {
  search?: string;
  brandId?: string;
  page?: number;
  pageSize?: number;
}): Promise<AdminAutoListResponse> {
  const pageSize = Math.min(Math.max(options?.pageSize ?? 25, 1), 100);
  const page = Math.max(options?.page ?? 1, 1);
  const offset = (page - 1) * pageSize;
  const search = options?.search?.trim();

  const conditions = [];
  if (options?.brandId) {
    conditions.push(eq(auto.brandId, options.brandId));
  }
  if (search) {
    const escaped = search.replace(/[%_\\]/g, '\\$&');
    const pattern = `%${escaped}%`;
    const plateNormalized = normalizeLicensePlate(search);
    const platePattern = plateNormalized ? `%${plateNormalized.replace(/[%_\\]/g, '\\$&')}%` : pattern;
    const searchClauses = [
      ilike(auto.vin, pattern),
      ilike(autoBrand.name, pattern),
      ilike(autoModel.name, pattern),
      sql`exists (
        select 1 from ${autoOwnership} o
        inner join ${user} u on u.id = o.user_id
        where o.auto_id = ${auto.id}
          and (
            o.license_plate ilike ${platePattern}
            or u.email ilike ${pattern}
            or u.name ilike ${pattern}
            or coalesce(o.nickname, '') ilike ${pattern}
          )
      )`,
    ];
    if (uuidPattern.test(search)) {
      searchClauses.push(eq(auto.id, search.toLowerCase()));
    }
    conditions.push(or(...searchClauses));
  }

  const where = conditions.length ? and(...conditions) : undefined;
  const db = getDb();

  const [[countRow], rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` })
      .from(auto)
      .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
      .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
      .where(where),
    db.select({
      id: auto.id,
      vin: auto.vin,
      brandId: auto.brandId,
      brand: autoBrand.name,
      modelId: auto.modelId,
      model: autoModel.name,
      generation: auto.generation,
      productionYear: auto.productionYear,
      fuelType: auto.fuelType,
      color: auto.color,
      createdAt: auto.createdAt,
      activeOwnershipId: autoOwnership.id,
      activeUserId: autoOwnership.userId,
      activeOwnerName: user.name,
      activeOwnerEmail: user.email,
      activeLicensePlate: autoOwnership.licensePlate,
      activeStartedAt: autoOwnership.startedAt,
      activeNickname: autoOwnership.nickname,
      activeRatingEnabled: autoOwnership.ratingEnabled,
      ownershipsCount: sql<number>`(select count(*)::int from ${autoOwnership} o where o.auto_id = ${auto.id})`.mapWith(Number),
      eventsCount: sql<number>`(select count(*)::int from ${autoEvent} e where e.auto_id = ${auto.id})`.mapWith(Number),
      fuelRecordsCount: sql<number>`(select count(*)::int from ${fuelRecord} f where f.auto_id = ${auto.id})`.mapWith(Number),
      expensesCount: sql<number>`(select count(*)::int from ${expense} ex where ex.auto_id = ${auto.id})`.mapWith(Number),
      reportsCount: sql<number>`(select count(*)::int from ${autoReport} r where r.auto_id = ${auto.id})`.mapWith(Number),
    })
      .from(auto)
      .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
      .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
      .leftJoin(autoOwnership, and(eq(autoOwnership.autoId, auto.id), eq(autoOwnership.status, 'active')))
      .leftJoin(user, eq(user.id, autoOwnership.userId))
      .where(where)
      .orderBy(desc(auto.createdAt), desc(auto.id))
      .limit(pageSize)
      .offset(offset),
  ]);

  const autos: AdminAutoListItemDto[] = rows.map((row) => ({
    id: row.id,
    vin: row.vin,
    brandId: row.brandId,
    brand: row.brand,
    modelId: row.modelId,
    model: row.model,
    generation: row.generation,
    productionYear: row.productionYear,
    fuelType: row.fuelType,
    color: row.color,
    createdAt: row.createdAt.toISOString(),
    activeOwnership: row.activeOwnershipId && row.activeUserId && row.activeLicensePlate && row.activeStartedAt
      ? {
          id: row.activeOwnershipId,
          userId: row.activeUserId,
          ownerName: row.activeOwnerName ?? '',
          ownerEmail: row.activeOwnerEmail ?? '',
          licensePlate: row.activeLicensePlate,
          startedAt: row.activeStartedAt,
          nickname: row.activeNickname,
          ratingEnabled: Boolean(row.activeRatingEnabled),
        }
      : null,
    ownershipsCount: row.ownershipsCount,
    eventsCount: row.eventsCount,
    fuelRecordsCount: row.fuelRecordsCount,
    expensesCount: row.expensesCount,
    reportsCount: row.reportsCount,
  }));

  return {
    autos,
    total: countRow?.total ?? 0,
    page,
    pageSize,
  };
}

export async function getAdminAutoDetail(autoId: string): Promise<AdminAutoDetailDto> {
  const db = getDb();
  const [autoRow] = await db
    .select({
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
      createdAt: auto.createdAt,
      updatedAt: auto.updatedAt,
      reportsCount: sql<number>`(select count(*)::int from ${autoReport} r where r.auto_id = ${auto.id})`.mapWith(Number),
    })
    .from(auto)
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
    .where(eq(auto.id, autoId));

  if (!autoRow) throw inaccessible();

  const ownershipRows = await db
    .select({
      id: autoOwnership.id,
      autoId: autoOwnership.autoId,
      userId: autoOwnership.userId,
      ownerName: user.name,
      ownerEmail: user.email,
      licensePlate: autoOwnership.licensePlate,
      status: autoOwnership.status,
      startedAt: autoOwnership.startedAt,
      endedAt: autoOwnership.endedAt,
      purchaseMileage: autoOwnership.purchaseMileage,
      saleMileage: autoOwnership.saleMileage,
      purchasePrice: autoOwnership.purchasePrice,
      salePrice: autoOwnership.salePrice,
      nickname: autoOwnership.nickname,
      description: autoOwnership.description,
      isPrimary: autoOwnership.isPrimary,
      ratingEnabled: autoOwnership.ratingEnabled,
      createdAt: autoOwnership.createdAt,
      eventsCount: sql<number>`(select count(*)::int from ${autoEvent} e where e.ownership_id = ${autoOwnership.id})`.mapWith(Number),
      fuelRecordsCount: sql<number>`(select count(*)::int from ${fuelRecord} f where f.ownership_id = ${autoOwnership.id})`.mapWith(Number),
      expensesCount: sql<number>`(select count(*)::int from ${expense} ex where ex.ownership_id = ${autoOwnership.id})`.mapWith(Number),
      mileageRecordsCount: sql<number>`(select count(*)::int from ${mileageRecord} m where m.ownership_id = ${autoOwnership.id})`.mapWith(Number),
      attachmentsCount: sql<number>`(select count(*)::int from ${attachment} a where a.ownership_id = ${autoOwnership.id})`.mapWith(Number),
      coauthorsCount: sql<number>`(
        select count(*)::int from ${autoAccessMember} am
        where am.ownership_id = ${autoOwnership.id} and am.status = 'active'
      )`.mapWith(Number),
    })
    .from(autoOwnership)
    .innerJoin(user, eq(user.id, autoOwnership.userId))
    .where(eq(autoOwnership.autoId, autoId))
    .orderBy(desc(autoOwnership.status), desc(autoOwnership.startedAt), desc(autoOwnership.createdAt));

  const ownerships: AdminOwnershipDto[] = ownershipRows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));

  return {
    ...autoRow,
    createdAt: autoRow.createdAt.toISOString(),
    updatedAt: autoRow.updatedAt.toISOString(),
    ownerships,
  };
}

export async function createAdminAuto(actor: GarageActor, input: AdminCreateAuto): Promise<AdminAutoDetailDto> {
  assertNotFutureDate(input.startedAt, 'startedAt');
  const {
    userId, licensePlate, startedAt, purchaseMileage, purchasePrice, nickname, description, ratingEnabled,
    ...autoFields
  } = input;

  const createdAutoId = await getDb().transaction(async (tx) => {
    const owner = await assertUserExists(tx, userId);
    await assertBrandModel(tx, autoFields.brandId, autoFields.modelId);

    const [created] = await tx
      .insert(auto)
      .values(autoFields)
      .onConflictDoNothing({ target: auto.vin })
      .returning({ id: auto.id });
    if (!created) {
      throw new GarageError(409, 'VIN_UNAVAILABLE', 'Автомобиль с таким VIN уже существует.', {
        vin: ['Этот VIN уже зарегистрирован в базе.'],
      });
    }

    let ownershipId: string;
    try {
      const [ownership] = await tx.insert(autoOwnership).values({
        autoId: created.id,
        userId,
        licensePlate,
        startedAt,
        purchaseMileage,
        purchasePrice,
        nickname,
        description,
        ratingEnabled,
      }).returning({ id: autoOwnership.id });
      ownershipId = ownership.id;
    } catch (error) {
      mapOwnershipConflict(error);
    }

    await tx.insert(autoLicensePlateHistory).values({
      autoId: created.id,
      ownershipId,
      changedByUserId: userId,
      licensePlate,
    });

    await syncOwnershipMileage(
      tx,
      { userId, autoId: created.id, ownershipId },
      'purchase',
      startedAt,
      purchaseMileage,
    );

    await syncAutoCurrentSeasonScore(tx, created.id);

    await recordAdminAudit(tx, actor, {
      action: 'auto.create',
      targetType: 'auto',
      targetId: created.id,
      summary: `Добавлен автомобиль ${autoFields.vin} (${licensePlate}) для ${owner.email}`,
      details: { vin: autoFields.vin, licensePlate, ownerUserId: userId, ownerEmail: owner.email },
    });

    return created.id;
  });

  return getAdminAutoDetail(createdAutoId);
}

export async function updateAdminAuto(
  actor: GarageActor,
  autoId: string,
  input: AdminEditAuto,
): Promise<AdminAutoDetailDto> {
  await getDb().transaction(async (tx) => {
    const [existing] = await tx.select().from(auto).where(eq(auto.id, autoId)).for('update');
    if (!existing) throw inaccessible();

    await assertBrandModel(tx, input.brandId, input.modelId);

    try {
      await tx.update(auto).set(input).where(eq(auto.id, autoId));
    } catch (error) {
      const pg = pgError(error);
      if (pg.code === '23505') {
        throw new GarageError(409, 'VIN_UNAVAILABLE', 'Автомобиль с таким VIN уже существует.', {
          vin: ['Этот VIN уже используется другим автомобилем.'],
        });
      }
      throw error;
    }

    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'auto.update',
      targetType: 'auto',
      targetId: autoId,
      summary: `Обновлены данные автомобиля ${input.vin}`,
      details: { previousVin: existing.vin, vin: input.vin, brandId: input.brandId, modelId: input.modelId },
    });
  });

  return getAdminAutoDetail(autoId);
}

export async function createAdminOwnership(
  actor: GarageActor,
  autoId: string,
  input: AdminOwnership,
): Promise<AdminAutoDetailDto> {
  assertNotFutureDate(input.startedAt, 'startedAt');
  if (input.status === 'ended' && input.endedAt) {
    assertNotFutureDate(input.endedAt, 'endedAt');
  }
  await getDb().transaction(async (tx) => {
    const [existingAuto] = await tx.select({ id: auto.id, vin: auto.vin }).from(auto).where(eq(auto.id, autoId)).for('update');
    if (!existingAuto) throw inaccessible();

    const owner = await assertUserExists(tx, input.userId);

    if (input.status === 'active' && input.isPrimary) {
      await clearUserPrimaryAuto(tx, input.userId);
    }

    let ownershipId: string;
    try {
      const [created] = await tx.insert(autoOwnership).values({
        autoId,
        userId: input.userId,
        licensePlate: input.licensePlate,
        status: input.status,
        startedAt: input.startedAt,
        endedAt: input.status === 'ended' ? input.endedAt : null,
        purchaseMileage: input.purchaseMileage,
        saleMileage: input.status === 'ended' ? input.saleMileage : null,
        purchasePrice: input.purchasePrice,
        salePrice: input.status === 'ended' ? input.salePrice : null,
        nickname: input.nickname,
        description: input.description,
        isPrimary: input.status === 'active' ? input.isPrimary : false,
        ratingEnabled: input.status === 'active' ? input.ratingEnabled : false,
      }).returning({ id: autoOwnership.id });
      ownershipId = created.id;
    } catch (error) {
      mapOwnershipConflict(error);
    }

    const now = new Date();
    await tx.insert(autoLicensePlateHistory).values({
      autoId,
      ownershipId,
      changedByUserId: input.userId,
      licensePlate: input.licensePlate,
      effectiveFrom: now,
      effectiveTo: input.status === 'ended' ? now : null,
    });

    await syncOwnershipMileage(
      tx,
      { userId: input.userId, autoId, ownershipId },
      'purchase',
      input.startedAt,
      input.purchaseMileage,
    );
    if (input.status === 'ended' && input.endedAt) {
      await syncOwnershipMileage(
        tx,
        { userId: input.userId, autoId, ownershipId },
        'sale',
        input.endedAt,
        input.saleMileage,
      );
    }

    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'ownership.create',
      targetType: 'ownership',
      targetId: ownershipId,
      summary: `Добавлен период владения (${input.status}) для ${existingAuto.vin} — ${owner.email}`,
      details: { autoId, vin: existingAuto.vin, ownerEmail: owner.email, status: input.status, licensePlate: input.licensePlate },
    });
  });

  return getAdminAutoDetail(autoId);
}

export async function updateAdminOwnership(
  actor: GarageActor,
  autoId: string,
  ownershipId: string,
  input: AdminOwnership,
): Promise<AdminAutoDetailDto> {
  assertNotFutureDate(input.startedAt, 'startedAt');
  if (input.status === 'ended' && input.endedAt) {
    assertNotFutureDate(input.endedAt, 'endedAt');
  }
  await getDb().transaction(async (tx) => {
    const [existingAuto] = await tx.select({ id: auto.id, vin: auto.vin }).from(auto).where(eq(auto.id, autoId));
    if (!existingAuto) throw inaccessible();

    const [existing] = await tx
      .select()
      .from(autoOwnership)
      .where(and(eq(autoOwnership.id, ownershipId), eq(autoOwnership.autoId, autoId)))
      .for('update');
    if (!existing) throw inaccessible();

    const range = await ownershipRecordDateRange(tx, ownershipId);
    if (range.earliest && input.startedAt > range.earliest) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте дату начала владения.', {
        startedAt: [`Дата начала не может быть позже самой ранней записи периода (${range.earliest}).`],
      });
    }
    if (input.status === 'ended' && input.endedAt && range.latest && input.endedAt < range.latest) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте дату окончания владения.', {
        endedAt: [`Дата окончания не может быть раньше самой поздней записи периода (${range.latest}).`],
      });
    }

    const owner = await assertUserExists(tx, input.userId);

    const effectivePrimary = input.status === 'active' ? input.isPrimary : false;
    const effectiveRating = input.status === 'active' ? input.ratingEnabled : false;

    if (effectivePrimary && (!existing.isPrimary || existing.userId !== input.userId)) {
      await clearUserPrimaryAuto(tx, input.userId);
    }

    const userChanged = existing.userId !== input.userId;
    const savedPlateHistory = userChanged
      ? await tx.select().from(autoLicensePlateHistory).where(eq(autoLicensePlateHistory.ownershipId, ownershipId))
      : [];

    if (userChanged && savedPlateHistory.length) {
      await tx.delete(autoLicensePlateHistory).where(eq(autoLicensePlateHistory.ownershipId, ownershipId));
    }

    try {
      await tx.update(autoOwnership).set({
        userId: input.userId,
        licensePlate: input.licensePlate,
        status: input.status,
        startedAt: input.startedAt,
        endedAt: input.status === 'ended' ? input.endedAt : null,
        purchaseMileage: input.purchaseMileage,
        saleMileage: input.status === 'ended' ? input.saleMileage : null,
        purchasePrice: input.purchasePrice,
        salePrice: input.status === 'ended' ? input.salePrice : null,
        nickname: input.nickname,
        description: input.description,
        isPrimary: effectivePrimary,
        ratingEnabled: effectiveRating,
      }).where(eq(autoOwnership.id, ownershipId));
    } catch (error) {
      mapOwnershipConflict(error);
    }

    if (userChanged && savedPlateHistory.length) {
      await tx.insert(autoLicensePlateHistory).values(
        savedPlateHistory.map((row) => ({
          id: row.id,
          autoId: row.autoId,
          ownershipId: row.ownershipId,
          changedByUserId: input.userId,
          licensePlate: row.licensePlate,
          effectiveFrom: row.effectiveFrom,
          effectiveTo: row.effectiveTo,
          createdAt: row.createdAt,
        })),
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();

    if (input.status === 'ended') {
      await tx.update(autoLicensePlateHistory)
        .set({ effectiveTo: sql`greatest(${autoLicensePlateHistory.effectiveFrom}, ${nowIso}::timestamptz)` })
        .where(and(eq(autoLicensePlateHistory.ownershipId, ownershipId), isNull(autoLicensePlateHistory.effectiveTo)));

      await tx.update(autoAccessMember)
        .set({ status: 'revoked', isPrimary: false, endedAt: now })
        .where(and(eq(autoAccessMember.ownershipId, ownershipId), eq(autoAccessMember.status, 'active')));

      await tx.update(autoAccessInvite)
        .set({ revokedAt: now })
        .where(and(
          eq(autoAccessInvite.ownershipId, ownershipId),
          isNull(autoAccessInvite.usedAt),
          isNull(autoAccessInvite.revokedAt),
        ));
    } else if (existing.status === 'ended' || existing.licensePlate !== input.licensePlate) {
      await tx.update(autoLicensePlateHistory)
        .set({ effectiveTo: sql`greatest(${autoLicensePlateHistory.effectiveFrom}, ${nowIso}::timestamptz)` })
        .where(and(eq(autoLicensePlateHistory.ownershipId, ownershipId), isNull(autoLicensePlateHistory.effectiveTo)));

      await tx.insert(autoLicensePlateHistory).values({
        autoId,
        ownershipId,
        changedByUserId: input.userId,
        licensePlate: input.licensePlate,
        effectiveFrom: now,
        effectiveTo: null,
      });
    }

    await syncOwnershipMileage(
      tx,
      { userId: input.userId, autoId, ownershipId },
      'purchase',
      input.startedAt,
      input.purchaseMileage,
    );

    if (input.status === 'ended' && input.endedAt) {
      await syncOwnershipMileage(
        tx,
        { userId: input.userId, autoId, ownershipId },
        'sale',
        input.endedAt,
        input.saleMileage,
      );
    } else {
      await syncOwnershipMileage(
        tx,
        { userId: input.userId, autoId, ownershipId },
        'sale',
        input.startedAt,
        null,
      );
    }

    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'ownership.update',
      targetType: 'ownership',
      targetId: ownershipId,
      summary: `Обновлено владение ${existingAuto.vin} (${input.licensePlate}, ${input.status}) — ${owner.email}`,
      details: {
        autoId,
        vin: existingAuto.vin,
        ownerEmail: owner.email,
        userChanged,
        status: input.status,
        licensePlate: input.licensePlate,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
      },
    });
  });

  return getAdminAutoDetail(autoId);
}

export async function deleteAdminOwnershipCascade(
  actor: GarageActor,
  autoId: string,
  ownershipId: string,
): Promise<AdminDeleteResultDto> {
  const s3Keys = await getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: autoOwnership.id,
        licensePlate: autoOwnership.licensePlate,
        vin: auto.vin,
        ownerEmail: user.email,
      })
      .from(autoOwnership)
      .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
      .innerJoin(user, eq(user.id, autoOwnership.userId))
      .where(and(eq(autoOwnership.id, ownershipId), eq(autoOwnership.autoId, autoId)))
      .for('update');

    if (!existing) throw inaccessible();

    const keys = await deleteOwnershipInTx(tx, ownershipId);
    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'ownership.delete',
      targetType: 'ownership',
      targetId: ownershipId,
      summary: `Удалён период владения ${existing.vin} (${existing.licensePlate}, ${existing.ownerEmail})`,
      details: { autoId, vin: existing.vin, licensePlate: existing.licensePlate, ownerEmail: existing.ownerEmail },
    });

    return keys;
  });

  const cleanup = await cleanupS3KeysBestEffort(s3Keys);
  return {
    success: true,
    deletedS3Objects: cleanup.deletedCount,
    ...(cleanup.warning ? { s3CleanupWarning: cleanup.warning } : {}),
  };
}

export async function deleteAdminAutoCascade(actor: GarageActor, autoId: string): Promise<AdminDeleteResultDto> {
  const s3Keys = await getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: auto.id, vin: auto.vin })
      .from(auto)
      .where(eq(auto.id, autoId))
      .for('update');
    if (!existing) throw inaccessible();

    const keys = await deleteAutosInTx(tx, [autoId]);

    await recordAdminAudit(tx, actor, {
      action: 'auto.delete',
      targetType: 'auto',
      targetId: autoId,
      summary: `Каскадно удалён автомобиль ${existing.vin}`,
      details: { vin: existing.vin },
    });

    return keys;
  });

  const cleanup = await cleanupS3KeysBestEffort(s3Keys);
  return {
    success: true,
    deletedAutos: 1,
    deletedS3Objects: cleanup.deletedCount,
    ...(cleanup.warning ? { s3CleanupWarning: cleanup.warning } : {}),
  };
}

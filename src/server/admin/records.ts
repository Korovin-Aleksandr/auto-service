import 'server-only';

import { isDeepStrictEqual } from 'node:util';

import { and, asc, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';

import type {
  AdminAttachmentDto, AdminAutoRecordsResponse, AdminDeleteResultDto, AdminEvent, AdminEventDto,
  AdminEventItemDto, AdminExpense, AdminExpenseDto, AdminFuel, AdminFuelRecordDto, AdminMileage,
  AdminMileageRecordDto,
} from '@/entities/admin';
import type { EventItem, EventSnapshot } from '@/entities/auto-event';
import { calculateRefueling, calculateRefuelingCost, fuelTypeNames, profileFuelType, type FuelType } from '@/entities/fuel';
import type { ReadableAttachment } from '@/server/attachments/service';
import { getDb, type Transaction } from '@/server/db';
import {
  attachment, auto, autoEvent, autoOwnership, eventItem, eventRevision, expense, fuelRecord,
  mileageRecord, user,
} from '@/server/db/schema';
import { syncEventExpense } from '@/server/expenses/event-expense';
import { syncAutoCurrentSeasonScore } from '@/server/gamification';
import { GarageError, inaccessible, type GarageActor } from '@/server/garage/access';
import { garageDate, garageToday } from '@/server/garage/autos';
import { mileageDescending, syncEventMileage, syncFuelMileage } from '@/server/mileage/store';

import { recordAdminAudit } from './audit';
import { cleanupS3KeysBestEffort, collectAttachmentKeys } from './cascade';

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

async function assertOwnershipForAuto(tx: Transaction, autoId: string, ownershipId: string) {
  const [row] = await tx
    .select({
      id: autoOwnership.id,
      autoId: autoOwnership.autoId,
      userId: autoOwnership.userId,
      licensePlate: autoOwnership.licensePlate,
      vin: auto.vin,
      autoFuelType: auto.fuelType,
    })
    .from(autoOwnership)
    .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
    .where(and(eq(autoOwnership.id, ownershipId), eq(autoOwnership.autoId, autoId)));

  if (!row) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Выбранный период владения не относится к этому автомобилю.', {
      ownershipId: ['Выберите период владения этого автомобиля.'],
    });
  }
  return row;
}

function assertNotFutureCalendarDate(value: string, field: 'eventDate' | 'expenseDate' | 'recordedAt') {
  if (value > garageToday()) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Укажите дату не позднее сегодняшней.', {
      [field]: ['Будущие даты не допускаются.'],
    });
  }
}

function assertNotFutureDateTime(value: Date) {
  if (value.getTime() > Date.now()) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Укажите дату и время не позднее текущих.', {
      refueledAt: ['Будущее время заправки не допускается.'],
    });
  }
}

function assertFuelMatchesAuto(autoFuelType: string, selectedFuel: FuelType) {
  const profile = profileFuelType(autoFuelType);
  if (profile === 'diesel' && selectedFuel !== 'diesel') {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Для дизельного автомобиля выберите дизельное топливо.', {
      fuelType: ['Для этого автомобиля используется дизельное топливо.'],
    });
  }
  if (profile === 'gasoline' && selectedFuel === 'diesel') {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Для бензинового автомобиля выберите марку бензина.', {
      fuelType: ['Для этого автомобиля выберите марку бензина.'],
    });
  }
}

const eventItemSelect = {
  itemId: eventItem.id,
  type: eventItem.type,
  name: eventItem.name,
  manufacturer: eventItem.manufacturer,
  partNumber: eventItem.partNumber,
  quantity: eventItem.quantity,
  description: eventItem.description,
};

async function saveEventItems(tx: Transaction, eventId: string, items: AdminEvent['items']): Promise<EventItem[]> {
  const existing = await tx.select({ id: eventItem.id }).from(eventItem).where(eq(eventItem.eventId, eventId));
  const existingIds = new Set(existing.map((row) => row.id));
  const keptIds: string[] = [];
  const saved: EventItem[] = [];

  for (const [position, { itemId, ...values }] of items.entries()) {
    if (itemId && existingIds.has(itemId)) {
      await tx.update(eventItem).set({ ...values, position })
        .where(and(eq(eventItem.id, itemId), eq(eventItem.eventId, eventId)));
      keptIds.push(itemId);
      saved.push({ itemId, ...values });
    } else {
      const [created] = await tx.insert(eventItem)
        .values({ ...values, eventId, position })
        .returning(eventItemSelect);
      keptIds.push(created.itemId);
      saved.push(created);
    }
  }

  if (keptIds.length) {
    await tx.delete(eventItem).where(and(eq(eventItem.eventId, eventId), notInArray(eventItem.id, keptIds)));
  } else {
    await tx.delete(eventItem).where(eq(eventItem.eventId, eventId));
  }

  return saved;
}

export async function getAdminAutoRecords(
  autoId: string,
  ownershipId?: string,
): Promise<AdminAutoRecordsResponse> {
  const db = getDb();
  const [exists] = await db.select({ id: auto.id }).from(auto).where(eq(auto.id, autoId));
  if (!exists) throw inaccessible();

  const eventWhere = ownershipId
    ? and(eq(autoEvent.autoId, autoId), eq(autoEvent.ownershipId, ownershipId))
    : eq(autoEvent.autoId, autoId);
  const fuelWhere = ownershipId
    ? and(eq(fuelRecord.autoId, autoId), eq(fuelRecord.ownershipId, ownershipId))
    : eq(fuelRecord.autoId, autoId);
  const expenseWhere = ownershipId
    ? and(eq(expense.autoId, autoId), eq(expense.ownershipId, ownershipId))
    : eq(expense.autoId, autoId);
  const mileageWhere = ownershipId
    ? and(eq(mileageRecord.autoId, autoId), eq(mileageRecord.ownershipId, ownershipId))
    : eq(mileageRecord.autoId, autoId);
  const attachmentWhere = ownershipId
    ? and(eq(attachment.autoId, autoId), eq(attachment.ownershipId, ownershipId))
    : eq(attachment.autoId, autoId);

  const [eventRows, fuelRows, expenseRows, mileageRows, attachmentRows] = await Promise.all([
    db.select({
      id: autoEvent.id,
      ownershipId: autoEvent.ownershipId,
      authorId: autoEvent.authorId,
      authorName: user.name,
      categoryId: autoEvent.categoryId,
      title: autoEvent.title,
      description: autoEvent.description,
      eventDate: autoEvent.eventDate,
      mileage: autoEvent.mileage,
      workCost: expense.amount,
      executionType: autoEvent.executionType,
      serviceCenterName: autoEvent.serviceCenterName,
      version: autoEvent.version,
      createdAt: autoEvent.createdAt,
      attachmentsCount: sql<number>`(
        select count(*)::int from ${attachment} att where att.event_id = "auto_events"."id"
      )`.mapWith(Number),
    })
      .from(autoEvent)
      .innerJoin(user, eq(user.id, autoEvent.authorId))
      .leftJoin(expense, eq(expense.eventId, autoEvent.id))
      .where(eventWhere)
      .orderBy(desc(autoEvent.eventDate), desc(autoEvent.createdAt), desc(autoEvent.id))
      .limit(300),

    db.select({
      id: fuelRecord.id,
      ownershipId: fuelRecord.ownershipId,
      expenseId: fuelRecord.expenseId,
      authorId: fuelRecord.authorId,
      authorName: user.name,
      fuelType: fuelRecord.fuelType,
      liters: fuelRecord.liters,
      pricePerLiter: fuelRecord.pricePerLiter,
      totalAmount: expense.amount,
      distanceKm: fuelRecord.distanceKm,
      odometer: fuelRecord.odometer,
      gasStation: fuelRecord.gasStation,
      description: fuelRecord.description,
      refueledAt: fuelRecord.refueledAt,
      version: fuelRecord.version,
      createdAt: fuelRecord.createdAt,
      attachmentsCount: sql<number>`(
        select count(*)::int from ${attachment} att where att.fuel_record_id = "fuel_records"."id"
      )`.mapWith(Number),
    })
      .from(fuelRecord)
      .innerJoin(user, eq(user.id, fuelRecord.authorId))
      .innerJoin(expense, eq(expense.id, fuelRecord.expenseId))
      .where(fuelWhere)
      .orderBy(desc(fuelRecord.refueledAt), desc(fuelRecord.createdAt))
      .limit(300),

    db.select({
      id: expense.id,
      ownershipId: expense.ownershipId,
      eventId: expense.eventId,
      authorId: expense.authorId,
      authorName: user.name,
      source: expense.source,
      categoryId: expense.categoryId,
      title: expense.title,
      description: expense.description,
      amount: expense.amount,
      expenseDate: expense.expenseDate,
      version: expense.version,
      createdAt: expense.createdAt,
      attachmentsCount: sql<number>`(
        select count(*)::int from ${attachment} att where att.expense_id = "expenses"."id"
      )`.mapWith(Number),
    })
      .from(expense)
      .innerJoin(user, eq(user.id, expense.authorId))
      .where(expenseWhere)
      .orderBy(desc(expense.expenseDate), desc(expense.createdAt), desc(expense.id))
      .limit(300),

    db.select({
      id: mileageRecord.id,
      ownershipId: mileageRecord.ownershipId,
      eventId: mileageRecord.eventId,
      fuelRecordId: mileageRecord.fuelRecordId,
      authorId: mileageRecord.authorId,
      authorName: user.name,
      mileage: mileageRecord.mileage,
      recordedAt: mileageRecord.recordedAt,
      source: mileageRecord.source,
      note: mileageRecord.note,
      version: mileageRecord.version,
      createdAt: mileageRecord.createdAt,
    })
      .from(mileageRecord)
      .innerJoin(user, eq(user.id, mileageRecord.authorId))
      .where(mileageWhere)
      .orderBy(...mileageDescending)
      .limit(300),

    db.select({
      id: attachment.id,
      ownershipId: attachment.ownershipId,
      eventId: attachment.eventId,
      fuelRecordId: attachment.fuelRecordId,
      expenseId: attachment.expenseId,
      uploadedBy: attachment.uploadedBy,
      uploaderName: user.name,
      type: attachment.type,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      size: attachment.size,
      thumbnailKey: attachment.thumbnailKey,
      createdAt: attachment.createdAt,
    })
      .from(attachment)
      .innerJoin(user, eq(user.id, attachment.uploadedBy))
      .where(attachmentWhere)
      .orderBy(desc(attachment.createdAt))
      .limit(300),
  ]);

  const eventIds = eventRows.map((row) => row.id);
  const itemRows = eventIds.length
    ? await db
        .select({ eventId: eventItem.eventId, ...eventItemSelect })
        .from(eventItem)
        .where(inArray(eventItem.eventId, eventIds))
        .orderBy(asc(eventItem.position))
    : [];

  const itemsByEvent = new Map<string, AdminEventItemDto[]>();
  for (const { eventId, ...item } of itemRows) {
    const list = itemsByEvent.get(eventId) ?? [];
    list.push(item);
    itemsByEvent.set(eventId, list);
  }

  const events: AdminEventDto[] = eventRows.map((row) => ({
    ...row,
    workCost: row.workCost ?? null,
    items: itemsByEvent.get(row.id) ?? [],
    createdAt: row.createdAt.toISOString(),
  }));

  const fuelRecords: AdminFuelRecordDto[] = fuelRows.map((row) => {
    const calc = calculateRefueling({
      liters: row.liters,
      pricePerLiter: Number(row.pricePerLiter),
      distanceKm: row.distanceKm,
    });
    return {
      id: row.id,
      ownershipId: row.ownershipId,
      expenseId: row.expenseId,
      authorId: row.authorId,
      authorName: row.authorName,
      fuelType: row.fuelType,
      liters: row.liters,
      pricePerLiter: Number(row.pricePerLiter),
      totalAmount: row.totalAmount,
      distanceKm: row.distanceKm,
      consumptionPer100Km: calc?.estimatedConsumptionPer100Km ?? null,
      odometer: row.odometer,
      gasStation: row.gasStation,
      description: row.description,
      refueledAt: row.refueledAt.toISOString(),
      version: row.version,
      attachmentsCount: row.attachmentsCount,
      createdAt: row.createdAt.toISOString(),
    };
  });

  const expenses: AdminExpenseDto[] = expenseRows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));

  const mileageRecords: AdminMileageRecordDto[] = mileageRows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));

  const attachments: AdminAttachmentDto[] = attachmentRows.map(({ thumbnailKey, createdAt, ...rest }) => ({
    ...rest,
    hasThumbnail: Boolean(thumbnailKey),
    createdAt: createdAt.toISOString(),
  }));

  return { events, fuelRecords, expenses, mileageRecords, attachments };
}

export async function createAdminEvent(actor: GarageActor, autoId: string, input: AdminEvent) {
  assertNotFutureCalendarDate(input.eventDate, 'eventDate');
  return getDb().transaction(async (tx) => {
    const ownerPeriod = await assertOwnershipForAuto(tx, autoId, input.ownershipId);
    const [created] = await tx.insert(autoEvent).values({
      autoId,
      ownershipId: ownerPeriod.id,
      authorId: ownerPeriod.userId,
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      eventDate: input.eventDate,
      mileage: input.mileage,
      executionType: input.executionType,
      serviceCenterName: input.serviceCenterName,
    }).returning({ id: autoEvent.id });

    await saveEventItems(tx, created.id, input.items);

    const scope = { autoId, ownershipId: ownerPeriod.id, userId: ownerPeriod.userId };
    await syncEventExpense(tx, scope, created.id, {
      workCost: input.workCost,
      categoryId: input.categoryId,
      title: input.title,
      eventDate: input.eventDate,
    });
    await syncEventMileage(tx, scope, created.id, { eventDate: input.eventDate, mileage: input.mileage }, true);
    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'event.create',
      targetType: 'auto',
      targetId: autoId,
      summary: `Добавлено событие «${input.title}» (${input.eventDate}) для ${ownerPeriod.vin}`,
      details: { autoId, ownershipId: ownerPeriod.id, eventId: created.id, title: input.title },
    });

    return { id: created.id };
  });
}

export async function updateAdminEvent(
  actor: GarageActor,
  autoId: string,
  eventId: string,
  input: AdminEvent,
) {
  assertNotFutureCalendarDate(input.eventDate, 'eventDate');
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: autoEvent.id,
        ownershipId: autoEvent.ownershipId,
        authorId: autoEvent.authorId,
        categoryId: autoEvent.categoryId,
        title: autoEvent.title,
        description: autoEvent.description,
        eventDate: autoEvent.eventDate,
        mileage: autoEvent.mileage,
        executionType: autoEvent.executionType,
        serviceCenterName: autoEvent.serviceCenterName,
        version: autoEvent.version,
        workCost: expense.amount,
        vin: auto.vin,
      })
      .from(autoEvent)
      .innerJoin(auto, eq(auto.id, autoEvent.autoId))
      .leftJoin(expense, eq(expense.eventId, autoEvent.id))
      .where(and(eq(autoEvent.id, eventId), eq(autoEvent.autoId, autoId)))
      .for('update', { of: autoEvent });

    if (!existing) throw inaccessible();

    const prevItems = await tx.select(eventItemSelect)
      .from(eventItem)
      .where(eq(eventItem.eventId, eventId))
      .orderBy(asc(eventItem.position));

    const previousData: EventSnapshot = {
      categoryId: existing.categoryId,
      title: existing.title,
      description: existing.description,
      eventDate: existing.eventDate,
      mileage: existing.mileage,
      workCost: existing.workCost ?? null,
      executionType: existing.executionType,
      serviceCenterName: existing.serviceCenterName,
      items: prevItems,
    };

    const nextItems = await saveEventItems(tx, eventId, input.items);

    const newData: EventSnapshot = {
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      eventDate: input.eventDate,
      mileage: input.mileage,
      workCost: input.workCost,
      executionType: input.executionType,
      serviceCenterName: input.serviceCenterName,
      items: nextItems,
    };

    if (isDeepStrictEqual(previousData, newData)) {
      return { id: eventId };
    }

    const nextVersion = existing.version + 1;
    await tx.update(autoEvent).set({
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      eventDate: input.eventDate,
      mileage: input.mileage,
      executionType: input.executionType,
      serviceCenterName: input.serviceCenterName,
      version: nextVersion,
    }).where(eq(autoEvent.id, eventId));

    await tx.insert(eventRevision).values({
      eventId,
      revisionAuthorId: actor.id,
      previousData,
      newData,
      version: nextVersion,
    });

    const scope = { autoId, ownershipId: existing.ownershipId, userId: existing.authorId };
    await syncEventExpense(tx, scope, eventId, {
      workCost: input.workCost,
      categoryId: input.categoryId,
      title: input.title,
      eventDate: input.eventDate,
    });
    await syncEventMileage(tx, scope, eventId, { eventDate: input.eventDate, mileage: input.mileage }, true);
    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'event.update',
      targetType: 'auto',
      targetId: autoId,
      summary: `Отредактировано событие «${input.title}» (${input.eventDate}) для ${existing.vin}`,
      details: { autoId, ownershipId: existing.ownershipId, eventId, previousTitle: existing.title, title: input.title },
    });

    return { id: eventId };
  });
}

export async function deleteAdminEvent(
  actor: GarageActor,
  autoId: string,
  eventId: string,
): Promise<AdminDeleteResultDto> {
  const s3Keys = await getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: autoEvent.id, title: autoEvent.title, ownershipId: autoEvent.ownershipId, vin: auto.vin })
      .from(autoEvent)
      .innerJoin(auto, eq(auto.id, autoEvent.autoId))
      .where(and(eq(autoEvent.id, eventId), eq(autoEvent.autoId, autoId)))
      .for('update', { of: autoEvent });

    if (!existing) throw inaccessible();

    const files = await tx
      .select({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey })
      .from(attachment)
      .where(eq(attachment.eventId, eventId));
    const keys = collectAttachmentKeys(files);

    await tx.delete(autoEvent).where(eq(autoEvent.id, eventId));
    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'event.delete',
      targetType: 'auto',
      targetId: autoId,
      summary: `Удалено событие «${existing.title}» для ${existing.vin}`,
      details: { autoId, ownershipId: existing.ownershipId, eventId, title: existing.title },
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

export async function createAdminFuel(actor: GarageActor, autoId: string, input: AdminFuel) {
  const refueledAt = new Date(input.refueledAt);
  assertNotFutureDateTime(refueledAt);
  try {
    return await getDb().transaction(async (tx) => {
      const ownerPeriod = await assertOwnershipForAuto(tx, autoId, input.ownershipId);
      assertFuelMatchesAuto(ownerPeriod.autoFuelType, input.fuelType);
      const expenseDate = garageDate(refueledAt);
      const totalAmount = Number(calculateRefuelingCost(input.liters, input.pricePerLiter));

      const [payment] = await tx.insert(expense).values({
        autoId,
        ownershipId: ownerPeriod.id,
        authorId: ownerPeriod.userId,
        source: 'fuel',
        categoryId: 'fuel',
        title: `Заправка (${fuelTypeNames[input.fuelType]})`,
        description: input.description,
        amount: totalAmount,
        expenseDate,
      }).returning({ id: expense.id });

      const [created] = await tx.insert(fuelRecord).values({
        autoId,
        ownershipId: ownerPeriod.id,
        authorId: ownerPeriod.userId,
        expenseId: payment.id,
        fuelType: input.fuelType,
        liters: input.liters,
        pricePerLiter: BigInt(input.pricePerLiter),
        distanceKm: input.distanceKm,
        odometer: input.odometer,
        gasStation: input.gasStation,
        description: input.description,
        refueledAt,
      }).returning({ id: fuelRecord.id });

      if (input.odometer !== null) {
        await syncFuelMileage(
          tx,
          { autoId, ownershipId: ownerPeriod.id, userId: ownerPeriod.userId },
          created.id,
          { recordedAt: expenseDate, mileage: input.odometer },
          true,
        );
      }

      await syncAutoCurrentSeasonScore(tx, autoId);

      await recordAdminAudit(tx, actor, {
        action: 'fuel.create',
        targetType: 'auto',
        targetId: autoId,
        summary: `Добавлена заправка ${input.liters} л (${fuelTypeNames[input.fuelType]}) для ${ownerPeriod.vin}`,
        details: { autoId, ownershipId: ownerPeriod.id, fuelRecordId: created.id, liters: input.liters, totalAmount },
      });

      return { id: created.id };
    });
  } catch (error) {
    const pg = pgError(error);
    if (pg.code === '23505' && pg.constraint === 'fuel_record_ownership_time_key') {
      throw new GarageError(409, 'FUEL_TIME_CONFLICT', 'На это время уже записана заправка.', {
        refueledAt: ['Укажите другое время заправки.'],
      });
    }
    throw error;
  }
}

export async function updateAdminFuel(
  actor: GarageActor,
  autoId: string,
  fuelRecordId: string,
  input: AdminFuel,
) {
  const refueledAt = new Date(input.refueledAt);
  assertNotFutureDateTime(refueledAt);
  try {
    return await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: fuelRecord.id,
          ownershipId: fuelRecord.ownershipId,
          authorId: fuelRecord.authorId,
          expenseId: fuelRecord.expenseId,
          version: fuelRecord.version,
          vin: auto.vin,
          autoFuelType: auto.fuelType,
        })
        .from(fuelRecord)
        .innerJoin(auto, eq(auto.id, fuelRecord.autoId))
        .where(and(eq(fuelRecord.id, fuelRecordId), eq(fuelRecord.autoId, autoId)))
        .for('update', { of: fuelRecord });

      if (!existing) throw inaccessible();
      assertFuelMatchesAuto(existing.autoFuelType, input.fuelType);

      const expenseDate = garageDate(refueledAt);
      const totalAmount = Number(calculateRefuelingCost(input.liters, input.pricePerLiter));

      await tx.update(fuelRecord).set({
        fuelType: input.fuelType,
        liters: input.liters,
        pricePerLiter: BigInt(input.pricePerLiter),
        distanceKm: input.distanceKm,
        odometer: input.odometer,
        gasStation: input.gasStation,
        description: input.description,
        refueledAt,
        version: existing.version + 1,
      }).where(eq(fuelRecord.id, fuelRecordId));

      await tx.update(expense).set({
        title: `Заправка (${fuelTypeNames[input.fuelType]})`,
        description: input.description,
        amount: totalAmount,
        expenseDate,
        version: sql`${expense.version} + 1`,
      }).where(eq(expense.id, existing.expenseId));

      await syncFuelMileage(
        tx,
        { autoId, ownershipId: existing.ownershipId, userId: existing.authorId },
        fuelRecordId,
        { recordedAt: expenseDate, mileage: input.odometer },
        true,
      );

      await syncAutoCurrentSeasonScore(tx, autoId);

      await recordAdminAudit(tx, actor, {
        action: 'fuel.update',
        targetType: 'auto',
        targetId: autoId,
        summary: `Отредактирована заправка ${input.liters} л (${fuelTypeNames[input.fuelType]}) для ${existing.vin}`,
        details: { autoId, ownershipId: existing.ownershipId, fuelRecordId, liters: input.liters, totalAmount },
      });

      return { id: fuelRecordId };
    });
  } catch (error) {
    const pg = pgError(error);
    if (pg.code === '23505' && pg.constraint === 'fuel_record_ownership_time_key') {
      throw new GarageError(409, 'FUEL_TIME_CONFLICT', 'На это время уже записана заправка.', {
        refueledAt: ['Укажите другое время заправки.'],
      });
    }
    throw error;
  }
}

export async function deleteAdminFuel(
  actor: GarageActor,
  autoId: string,
  fuelRecordId: string,
): Promise<AdminDeleteResultDto> {
  const s3Keys = await getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: fuelRecord.id,
        ownershipId: fuelRecord.ownershipId,
        expenseId: fuelRecord.expenseId,
        liters: fuelRecord.liters,
        vin: auto.vin,
      })
      .from(fuelRecord)
      .innerJoin(auto, eq(auto.id, fuelRecord.autoId))
      .where(and(eq(fuelRecord.id, fuelRecordId), eq(fuelRecord.autoId, autoId)))
      .for('update', { of: fuelRecord });

    if (!existing) throw inaccessible();

    const files = await tx
      .select({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey })
      .from(attachment)
      .where(eq(attachment.fuelRecordId, fuelRecordId));
    const keys = collectAttachmentKeys(files);

    await tx.delete(fuelRecord).where(eq(fuelRecord.id, fuelRecordId));
    await tx.delete(expense).where(eq(expense.id, existing.expenseId));
    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'fuel.delete',
      targetType: 'auto',
      targetId: autoId,
      summary: `Удалена заправка ${existing.liters} л для ${existing.vin}`,
      details: { autoId, ownershipId: existing.ownershipId, fuelRecordId },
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

export async function createAdminExpense(actor: GarageActor, autoId: string, input: AdminExpense) {
  assertNotFutureCalendarDate(input.expenseDate, 'expenseDate');
  return getDb().transaction(async (tx) => {
    const ownerPeriod = await assertOwnershipForAuto(tx, autoId, input.ownershipId);
    const [created] = await tx.insert(expense).values({
      autoId,
      ownershipId: ownerPeriod.id,
      authorId: ownerPeriod.userId,
      source: 'manual',
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      amount: input.amount,
      expenseDate: input.expenseDate,
    }).returning({ id: expense.id });

    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'expense.create',
      targetType: 'auto',
      targetId: autoId,
      summary: `Добавлен расход «${input.title}» (${input.expenseDate}) для ${ownerPeriod.vin}`,
      details: { autoId, ownershipId: ownerPeriod.id, expenseId: created.id, amount: input.amount },
    });

    return { id: created.id };
  });
}

export async function updateAdminExpense(
  actor: GarageActor,
  autoId: string,
  expenseId: string,
  input: AdminExpense,
) {
  assertNotFutureCalendarDate(input.expenseDate, 'expenseDate');
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: expense.id,
        ownershipId: expense.ownershipId,
        source: expense.source,
        version: expense.version,
        vin: auto.vin,
      })
      .from(expense)
      .innerJoin(auto, eq(auto.id, expense.autoId))
      .where(and(eq(expense.id, expenseId), eq(expense.autoId, autoId)))
      .for('update', { of: expense });

    if (!existing) throw inaccessible();
    if (existing.source !== 'manual') {
      throw new GarageError(
        400,
        'LINKED_RECORD_READONLY',
        'Этот расход связан с событием или заправкой. Отредактируйте исходную запись.',
      );
    }

    await tx.update(expense).set({
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      amount: input.amount,
      expenseDate: input.expenseDate,
      version: existing.version + 1,
    }).where(eq(expense.id, expenseId));

    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'expense.update',
      targetType: 'auto',
      targetId: autoId,
      summary: `Отредактирован расход «${input.title}» (${input.expenseDate}) для ${existing.vin}`,
      details: { autoId, ownershipId: existing.ownershipId, expenseId, amount: input.amount },
    });

    return { id: expenseId };
  });
}

export async function deleteAdminExpense(
  actor: GarageActor,
  autoId: string,
  expenseId: string,
): Promise<AdminDeleteResultDto> {
  const s3Keys = await getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: expense.id,
        ownershipId: expense.ownershipId,
        source: expense.source,
        title: expense.title,
        vin: auto.vin,
      })
      .from(expense)
      .innerJoin(auto, eq(auto.id, expense.autoId))
      .where(and(eq(expense.id, expenseId), eq(expense.autoId, autoId)))
      .for('update', { of: expense });

    if (!existing) throw inaccessible();
    if (existing.source !== 'manual') {
      throw new GarageError(
        400,
        'LINKED_RECORD_READONLY',
        'Этот расход связан с событием или заправкой. Удалите исходную запись.',
      );
    }

    const files = await tx
      .select({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey })
      .from(attachment)
      .where(eq(attachment.expenseId, expenseId));
    const keys = collectAttachmentKeys(files);

    await tx.delete(expense).where(eq(expense.id, expenseId));
    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'expense.delete',
      targetType: 'auto',
      targetId: autoId,
      summary: `Удалён расход «${existing.title}» для ${existing.vin}`,
      details: { autoId, ownershipId: existing.ownershipId, expenseId },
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

export async function createAdminMileage(actor: GarageActor, autoId: string, input: AdminMileage) {
  assertNotFutureCalendarDate(input.recordedAt, 'recordedAt');
  return getDb().transaction(async (tx) => {
    const ownerPeriod = await assertOwnershipForAuto(tx, autoId, input.ownershipId);
    const [created] = await tx.insert(mileageRecord).values({
      autoId,
      ownershipId: ownerPeriod.id,
      authorId: ownerPeriod.userId,
      source: 'manual',
      recordedAt: input.recordedAt,
      mileage: input.mileage,
      note: input.note,
    }).returning({ id: mileageRecord.id });

    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'mileage.create',
      targetType: 'auto',
      targetId: autoId,
      summary: `Добавлен пробег ${input.mileage} км (${input.recordedAt}) для ${ownerPeriod.vin}`,
      details: { autoId, ownershipId: ownerPeriod.id, mileageRecordId: created.id, mileage: input.mileage },
    });

    return { id: created.id };
  });
}

export async function updateAdminMileage(
  actor: GarageActor,
  autoId: string,
  recordId: string,
  input: AdminMileage,
) {
  assertNotFutureCalendarDate(input.recordedAt, 'recordedAt');
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: mileageRecord.id,
        ownershipId: mileageRecord.ownershipId,
        source: mileageRecord.source,
        version: mileageRecord.version,
        vin: auto.vin,
      })
      .from(mileageRecord)
      .innerJoin(auto, eq(auto.id, mileageRecord.autoId))
      .where(and(eq(mileageRecord.id, recordId), eq(mileageRecord.autoId, autoId)))
      .for('update', { of: mileageRecord });

    if (!existing) throw inaccessible();
    if (existing.source !== 'manual') {
      throw new GarageError(
        400,
        'LINKED_RECORD_READONLY',
        'Показание пробега связано с событием, заправкой или границей владения. Отредактируйте исходную запись.',
      );
    }

    await tx.update(mileageRecord).set({
      recordedAt: input.recordedAt,
      mileage: input.mileage,
      note: input.note,
      version: existing.version + 1,
    }).where(eq(mileageRecord.id, recordId));

    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'mileage.update',
      targetType: 'auto',
      targetId: autoId,
      summary: `Изменён пробег на ${input.mileage} км (${input.recordedAt}) для ${existing.vin}`,
      details: { autoId, ownershipId: existing.ownershipId, mileageRecordId: recordId, mileage: input.mileage },
    });

    return { id: recordId };
  });
}

export async function deleteAdminMileage(actor: GarageActor, autoId: string, recordId: string) {
  await getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: mileageRecord.id,
        ownershipId: mileageRecord.ownershipId,
        source: mileageRecord.source,
        mileage: mileageRecord.mileage,
        recordedAt: mileageRecord.recordedAt,
        vin: auto.vin,
      })
      .from(mileageRecord)
      .innerJoin(auto, eq(auto.id, mileageRecord.autoId))
      .where(and(eq(mileageRecord.id, recordId), eq(mileageRecord.autoId, autoId)))
      .for('update', { of: mileageRecord });

    if (!existing) throw inaccessible();
    if (existing.source !== 'manual') {
      throw new GarageError(
        400,
        'LINKED_RECORD_READONLY',
        'Показание пробега связано с событием, заправкой или границей владения. Удалите исходную запись.',
      );
    }

    await tx.delete(mileageRecord).where(eq(mileageRecord.id, recordId));
    await syncAutoCurrentSeasonScore(tx, autoId);

    await recordAdminAudit(tx, actor, {
      action: 'mileage.delete',
      targetType: 'auto',
      targetId: autoId,
      summary: `Удалено показание пробега ${existing.mileage} км (${existing.recordedAt}) для ${existing.vin}`,
      details: { autoId, ownershipId: existing.ownershipId, mileageRecordId: recordId },
    });
  });

  return { success: true as const };
}

export async function getAdminAttachmentReadable(
  attachmentId: string,
  variant: 'full' | 'thumbnail',
): Promise<ReadableAttachment> {
  const [row] = await getDb()
    .select({
      id: attachment.id,
      storageKey: attachment.storageKey,
      thumbnailKey: attachment.thumbnailKey,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
    })
    .from(attachment)
    .where(eq(attachment.id, attachmentId));

  if (!row) throw inaccessible();

  if (variant === 'thumbnail' && row.thumbnailKey) {
    return {
      id: row.id,
      variant: 'thumbnail',
      storageKey: row.thumbnailKey,
      mimeType: 'image/webp',
      fileName: row.fileName,
    };
  }

  return {
    id: row.id,
    variant: 'full',
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    fileName: row.fileName,
  };
}

export async function deleteAdminAttachment(
  actor: GarageActor,
  attachmentId: string,
): Promise<AdminDeleteResultDto> {
  const s3Keys = await getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: attachment.id,
        autoId: attachment.autoId,
        ownershipId: attachment.ownershipId,
        fileName: attachment.fileName,
        type: attachment.type,
        storageKey: attachment.storageKey,
        thumbnailKey: attachment.thumbnailKey,
      })
      .from(attachment)
      .where(eq(attachment.id, attachmentId))
      .for('update');

    if (!existing) throw inaccessible();

    const keys = collectAttachmentKeys([existing]);
    await tx.delete(attachment).where(eq(attachment.id, attachmentId));

    if (existing.autoId) {
      await syncAutoCurrentSeasonScore(tx, existing.autoId);
    }

    await recordAdminAudit(tx, actor, {
      action: 'attachment.delete',
      targetType: existing.autoId ? 'auto' : 'user',
      targetId: existing.autoId ?? existing.id,
      summary: `Удалён файл «${existing.fileName}» (${existing.type})`,
      details: {
        attachmentId: existing.id,
        autoId: existing.autoId,
        ownershipId: existing.ownershipId,
        type: existing.type,
      },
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

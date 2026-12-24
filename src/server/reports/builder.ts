import 'server-only';

import { randomBytes } from 'node:crypto';

import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, like, or, sql } from 'drizzle-orm';

import { autoIdSchema, licensePlateSchema } from '@/entities/auto';
import { summarizeFuel } from '@/entities/fuel';
import {
  maskVin,
  publicReportAttachmentTypes,
  reportCodeSchema,
  type AutoReportPageDto,
  type CreatePublicReportResponseDto,
  type FullAutoReportSnapshot,
  type PublicReportAttachmentType,
  type PublicSearchPreviewDto,
  type PublicSearchResponseDto,
  type ReportAttachmentDto,
  type ReportEventDto,
  type ReportEventItemDto,
  type ReportFuelSummaryDto,
  type ReportMileagePointDto,
  type ReportOwnerPeriodDto,
  type ReportPlateHistoryDto,
} from '@/entities/report';
import type { ReadableAttachment } from '@/server/attachments/service';
import { getDb, type Transaction } from '@/server/db';
import {
  attachment,
  auto,
  autoBrand,
  autoEvent,
  autoLicensePlateHistory,
  autoModel,
  autoOwnership,
  autoReport,
  eventItem,
  eventRevision,
  fuelRecord,
  mileageRecord,
} from '@/server/db/schema';
import { GarageError, inaccessible } from '@/server/garage/access';

import { createPublicCoverToken, verifyPublicCoverToken } from './cover-token';
import {
  isReportExpired,
  isReportsBillingEnabled,
  PUBLIC_REPORT_TTL_MS,
  resolveReportEntitlement,
} from './entitlements';

const CURRENT_SCHEMA_VERSION = 2;
const REPORT_DEDUP_WINDOW_MS = 60 * 1000;
const MAX_CODE_INSERT_ATTEMPTS = 3;

const moscowDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Moscow',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

type DbExecutor = ReturnType<typeof getDb> | Transaction;

function toMoscowDateString(date: Date): string {
  return moscowDateFormatter.format(date);
}

function isBackdatedEntry(eventDate: string, createdAt: Date): boolean {
  const createdDay = toMoscowDateString(createdAt);
  const eventMs = Date.parse(`${eventDate}T00:00:00Z`);
  const createdMs = Date.parse(`${createdDay}T00:00:00Z`);
  if (!Number.isFinite(eventMs) || !Number.isFinite(createdMs)) return false;
  return createdMs - eventMs >= 2 * 86_400_000;
}

function generateReportCode(): string {
  return `RPT-${randomBytes(6).toString('hex').toUpperCase()}`;
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  if ('code' in error && error.code === '23505') return true;
  if ('cause' in error) return isUniqueViolation(error.cause);
  return false;
}

function parsePlateOrThrow(rawPlate: string): string {
  const parsed = licensePlateSchema.safeParse(rawPlate);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Проверьте формат государственного номера.';
    throw new GarageError(400, 'VALIDATION_ERROR', message, { licensePlate: [message] });
  }
  return parsed.data;
}

/**
 * Находит автомобиль по гос. номеру (сначала активное владение, затем история номеров, затем завершённые периоды).
 * Флаг участия в рейтинге (`ratingEnabled`) на поиск и отчёты не влияет.
 */
async function findAutoIdByPlate(db: DbExecutor, normalizedPlate: string): Promise<string | null> {
  const [activeMatch] = await db
    .select({ autoId: autoOwnership.autoId })
    .from(autoOwnership)
    .where(and(
      eq(autoOwnership.licensePlate, normalizedPlate),
      eq(autoOwnership.status, 'active'),
    ))
    .limit(1);

  if (activeMatch) return activeMatch.autoId;

  const [historyMatch] = await db
    .select({ autoId: autoLicensePlateHistory.autoId })
    .from(autoLicensePlateHistory)
    .where(eq(autoLicensePlateHistory.licensePlate, normalizedPlate))
    .orderBy(desc(autoLicensePlateHistory.effectiveFrom))
    .limit(1);

  if (historyMatch) return historyMatch.autoId;

  const [endedMatch] = await db
    .select({ autoId: autoOwnership.autoId })
    .from(autoOwnership)
    .where(eq(autoOwnership.licensePlate, normalizedPlate))
    .orderBy(desc(autoOwnership.startedAt), desc(autoOwnership.createdAt))
    .limit(1);

  return endedMatch?.autoId ?? null;
}

async function loadAutoPassportRow(db: DbExecutor, autoId: string) {
  const [car] = await db
    .select({
      autoId: auto.id,
      vin: auto.vin,
      brand: autoBrand.name,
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
    })
    .from(auto)
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
    .where(eq(auto.id, autoId))
    .limit(1);

  if (!car) return null;

  const ownerships = await db
    .select({
      id: autoOwnership.id,
      licensePlate: autoOwnership.licensePlate,
      startedAt: autoOwnership.startedAt,
      endedAt: autoOwnership.endedAt,
      status: autoOwnership.status,
      coverImageId: autoOwnership.coverImageId,
      createdAt: autoOwnership.createdAt,
    })
    .from(autoOwnership)
    .where(eq(autoOwnership.autoId, autoId))
    .orderBy(asc(autoOwnership.startedAt), asc(autoOwnership.createdAt));

  if (ownerships.length === 0) return null;

  const primaryOwnership =
    ownerships.find((period) => period.status === 'active') ??
    ownerships[ownerships.length - 1];

  return {
    car,
    ownerships,
    primaryOwnership,
    ownershipPeriodsCount: ownerships.length,
  };
}

async function buildPreviewStats(db: DbExecutor, autoId: string) {
  const res = await db.execute<{
    events_count: number;
    fuel_count: number;
    manual_expenses_count: number;
    manual_mileage_count: number;
    photos_count: number;
    earliest_date: string | null;
  }>(sql`
    SELECT
      (SELECT count(*)::int FROM auto_events WHERE auto_id = ${autoId}) AS events_count,
      (SELECT count(*)::int FROM fuel_records WHERE auto_id = ${autoId}) AS fuel_count,
      (SELECT count(*)::int FROM expenses WHERE auto_id = ${autoId} AND source = 'manual') AS manual_expenses_count,
      (SELECT count(*)::int FROM mileage_records WHERE auto_id = ${autoId} AND source = 'manual') AS manual_mileage_count,
      (
        SELECT count(*)::int
        FROM attachments
        WHERE auto_id = ${autoId}
          AND event_id IS NOT NULL
          AND type IN ('work_photo', 'part_photo')
          AND mime_type LIKE 'image/%'
      ) AS photos_count,
      (
        SELECT min(d)::text
        FROM (
          SELECT min(started_at) AS d FROM auto_ownerships WHERE auto_id = ${autoId}
          UNION ALL
          SELECT min(event_date) AS d FROM auto_events WHERE auto_id = ${autoId}
          UNION ALL
          SELECT min((refueled_at AT TIME ZONE 'Europe/Moscow')::date) AS d FROM fuel_records WHERE auto_id = ${autoId}
          UNION ALL
          SELECT min(expense_date) AS d FROM expenses WHERE auto_id = ${autoId}
          UNION ALL
          SELECT min(recorded_at) AS d FROM mileage_records WHERE auto_id = ${autoId}
        ) dates
        WHERE d IS NOT NULL
      ) AS earliest_date
  `);

  const row = res.rows[0];
  const eventsCount = Number(row?.events_count ?? 0);
  const fuelCount = Number(row?.fuel_count ?? 0);
  const manualExpensesCount = Number(row?.manual_expenses_count ?? 0);
  const manualMileageCount = Number(row?.manual_mileage_count ?? 0);
  const photosCount = Number(row?.photos_count ?? 0);

  return {
    eventsCount,
    fuelCount,
    totalRecordsCount: eventsCount + fuelCount + manualExpensesCount + manualMileageCount,
    photosCount,
    earliestDate: row?.earliest_date ?? null,
  };
}

/**
 * Поверхностный предпросмотр автомобиля при поиске по гос. номеру на главной странице.
 * Не содержит `autoId`, деталей событий, сумм, пробегов, имён владельцев, чеков или полного VIN.
 */
export async function searchAutoPreviewByPlate(rawPlate: string): Promise<PublicSearchResponseDto> {
  const normalizedPlate = parsePlateOrThrow(rawPlate);
  const db = getDb();
  const autoId = await findAutoIdByPlate(db, normalizedPlate);
  if (!autoId) {
    return { found: false, normalizedPlate };
  }

  const [passportData, stats] = await Promise.all([
    loadAutoPassportRow(db, autoId),
    buildPreviewStats(db, autoId),
  ]);

  if (!passportData) {
    return { found: false, normalizedPlate };
  }

  const { car, primaryOwnership, ownershipPeriodsCount } = passportData;
  const coverToken = primaryOwnership.coverImageId
    ? createPublicCoverToken(primaryOwnership.coverImageId)
    : null;

  const preview: PublicSearchPreviewDto = {
    brand: car.brand,
    model: car.model,
    generation: car.generation,
    productionYear: car.productionYear,
    licensePlate: primaryOwnership.licensePlate,
    maskedVin: maskVin(car.vin),
    hasCover: Boolean(primaryOwnership.coverImageId),
    coverToken,
    totalRecordsCount: stats.totalRecordsCount,
    journalStartedAt: stats.earliestDate ?? primaryOwnership.startedAt ?? null,
    ownershipPeriodsCount,
    hasPhotos: stats.photosCount > 0,
    photosCount: stats.photosCount,
  };

  return { found: true, normalizedPlate, preview };
}

/**
 * Формирует неизменяемый снимок отчёта (`schemaVersion = 2`) по гос. номеру в рамках транзакции.
 * Всегда создаётся в режиме `preview_only` (вариант А: открытие происходит явно на странице отчёта).
 * Группирует события по обезличенным периодам владения (Владелец 1, Владелец 2, ...).
 * Строго исключает полный VIN, имена/ID авторов и соавторов, суммы покупок/продаж,
 * расходы в рублях, чеки, заказ-наряды и любые документы.
 */
export async function createPublicReport(
  rawPlate: string,
  requestedByUserId?: string | null,
): Promise<CreatePublicReportResponseDto> {
  const normalizedPlate = parsePlateOrThrow(rawPlate);
  const now = new Date();

  return getDb().transaction(async (tx) => {
    const autoId = await findAutoIdByPlate(tx, normalizedPlate);
    if (!autoId) {
      throw new GarageError(404, 'NOT_FOUND', 'По этому гос. номеру цифровой журнал пока не найден.');
    }

    // Короткая дедупликация, чтобы двойные клики и повторные запросы не плодили дубликаты снимков.
    const dedupSince = new Date(now.getTime() - REPORT_DEDUP_WINDOW_MS);
    const [existingRecent] = await tx
      .select({
        publicCode: autoReport.publicCode,
        accessMode: autoReport.accessMode,
      })
      .from(autoReport)
      .where(and(
        eq(autoReport.autoId, autoId),
        eq(autoReport.licensePlateQueried, normalizedPlate),
        eq(autoReport.schemaVersion, CURRENT_SCHEMA_VERSION),
        eq(autoReport.accessMode, 'preview_only'),
        eq(autoReport.status, 'ready'),
        gte(autoReport.generatedAt, dedupSince),
        or(isNull(autoReport.expiresAt), gt(autoReport.expiresAt, now)),
      ))
      .orderBy(desc(autoReport.generatedAt))
      .limit(1);

    if (existingRecent) {
      return {
        code: existingRecent.publicCode,
        url: `/reports/${existingRecent.publicCode}`,
        accessMode: existingRecent.accessMode,
      };
    }

    const [passportData, stats, mileageRows, plateRows, eventRows, fuelRows, attachmentRows] = await Promise.all([
      loadAutoPassportRow(tx, autoId),
      buildPreviewStats(tx, autoId),
      tx
        .select({
          id: mileageRecord.id,
          mileage: mileageRecord.mileage,
          recordedAt: mileageRecord.recordedAt,
          source: mileageRecord.source,
          createdAt: mileageRecord.createdAt,
        })
        .from(mileageRecord)
        .where(eq(mileageRecord.autoId, autoId))
        .orderBy(
          asc(mileageRecord.recordedAt),
          sql`(case ${mileageRecord.source} when 'purchase' then 0 when 'sale' then 2 else 1 end)`,
          asc(mileageRecord.createdAt),
          asc(mileageRecord.id),
        ),
      tx
        .select({
          licensePlate: autoLicensePlateHistory.licensePlate,
          effectiveFrom: autoLicensePlateHistory.effectiveFrom,
          effectiveTo: autoLicensePlateHistory.effectiveTo,
        })
        .from(autoLicensePlateHistory)
        .where(eq(autoLicensePlateHistory.autoId, autoId))
        .orderBy(desc(autoLicensePlateHistory.effectiveFrom)),
      tx
        .select({
          id: autoEvent.id,
          ownershipId: autoEvent.ownershipId,
          categoryId: autoEvent.categoryId,
          title: autoEvent.title,
          description: autoEvent.description,
          eventDate: autoEvent.eventDate,
          mileage: autoEvent.mileage,
          executionType: autoEvent.executionType,
          serviceCenterName: autoEvent.serviceCenterName,
          createdAt: autoEvent.createdAt,
        })
        .from(autoEvent)
        .where(eq(autoEvent.autoId, autoId))
        .orderBy(desc(autoEvent.eventDate), desc(autoEvent.createdAt), desc(autoEvent.id)),
      tx
        .select({
          liters: fuelRecord.liters,
          pricePerLiter: fuelRecord.pricePerLiter,
          distanceKm: fuelRecord.distanceKm,
        })
        .from(fuelRecord)
        .where(eq(fuelRecord.autoId, autoId)),
      tx
        .select({
          id: attachment.id,
          eventId: attachment.eventId,
          type: attachment.type,
          mimeType: attachment.mimeType,
          fileName: attachment.fileName,
          thumbnailKey: attachment.thumbnailKey,
          createdAt: attachment.createdAt,
        })
        .from(attachment)
        .where(and(
          eq(attachment.autoId, autoId),
          isNotNull(attachment.eventId),
          inArray(attachment.type, publicReportAttachmentTypes),
          like(attachment.mimeType, 'image/%'),
        ))
        .orderBy(desc(attachment.createdAt)),
    ]);

    if (!passportData) {
      throw new GarageError(404, 'NOT_FOUND', 'По этому гос. номеру цифровой журнал пока не найден.');
    }

    const eventIds = eventRows.map((row) => row.id);
    const [itemRows, revisionCountRows] = eventIds.length > 0
      ? await Promise.all([
          tx
            .select({
              eventId: eventItem.eventId,
              type: eventItem.type,
              name: eventItem.name,
              manufacturer: eventItem.manufacturer,
              partNumber: eventItem.partNumber,
              quantity: eventItem.quantity,
              description: eventItem.description,
            })
            .from(eventItem)
            .where(inArray(eventItem.eventId, eventIds))
            .orderBy(asc(eventItem.position)),
          tx
            .select({
              eventId: eventRevision.eventId,
              count: sql<number>`count(*)::int`,
            })
            .from(eventRevision)
            .where(inArray(eventRevision.eventId, eventIds))
            .groupBy(eventRevision.eventId),
        ])
      : [[], []];

    const itemsByEvent = new Map<string, ReportEventItemDto[]>();
    for (const item of itemRows) {
      const list = itemsByEvent.get(item.eventId) ?? [];
      list.push({
        type: item.type,
        name: item.name,
        manufacturer: item.manufacturer,
        partNumber: item.partNumber,
        quantity: item.quantity,
        description: item.description,
      });
      itemsByEvent.set(item.eventId, list);
    }

    const revisionCountByEvent = new Map<string, number>();
    for (const row of revisionCountRows) {
      revisionCountByEvent.set(row.eventId, Number(row.count ?? 0));
    }

    const attachmentsByEvent = new Map<string, ReportAttachmentDto[]>();
    const allAttachments: ReportAttachmentDto[] = [];
    for (const row of attachmentRows) {
      if (row.type !== 'work_photo' && row.type !== 'part_photo') continue;
      const dto: ReportAttachmentDto = {
        id: row.id,
        type: row.type satisfies PublicReportAttachmentType,
        mimeType: row.mimeType,
        fileName: row.fileName,
        hasThumbnail: Boolean(row.thumbnailKey),
        createdAt: row.createdAt.toISOString(),
      };
      allAttachments.push(dto);
      if (row.eventId) {
        const list = attachmentsByEvent.get(row.eventId) ?? [];
        list.push(dto);
        attachmentsByEvent.set(row.eventId, list);
      }
    }

    let maxMileageSoFar = -1;
    let hasMileageAnomaly = false;
    const mileageHistory: ReportMileagePointDto[] = mileageRows.map((row) => {
      const lowerThanPrevious = maxMileageSoFar >= 0 && row.mileage < maxMileageSoFar;
      if (lowerThanPrevious) hasMileageAnomaly = true;
      if (row.mileage > maxMileageSoFar) maxMileageSoFar = row.mileage;
      return {
        id: row.id,
        mileage: row.mileage,
        recordedAt: row.recordedAt,
        source: row.source,
        lowerThanPrevious,
      };
    });

    const latestMileagePoint = mileageHistory.length > 0 ? mileageHistory[mileageHistory.length - 1] : null;

    const plateHistory: ReportPlateHistoryDto[] = plateRows.map((row) => ({
      licensePlate: row.licensePlate,
      effectiveFrom: toMoscowDateString(row.effectiveFrom),
      effectiveTo: row.effectiveTo ? toMoscowDateString(row.effectiveTo) : null,
    }));

    const eventsByOwnership = new Map<string, ReportEventDto[]>();
    for (const row of eventRows) {
      const list = eventsByOwnership.get(row.ownershipId) ?? [];
      list.push({
        id: row.id,
        categoryId: row.categoryId,
        title: row.title,
        description: row.description,
        eventDate: row.eventDate,
        mileage: row.mileage,
        executionType: row.executionType,
        serviceCenterName: row.serviceCenterName,
        revisionCount: revisionCountByEvent.get(row.id) ?? 0,
        backdated: isBackdatedEntry(row.eventDate, row.createdAt),
        createdAt: row.createdAt.toISOString(),
        items: itemsByEvent.get(row.id) ?? [],
        attachments: attachmentsByEvent.get(row.id) ?? [],
      });
      eventsByOwnership.set(row.ownershipId, list);
    }

    const ownerPeriods: ReportOwnerPeriodDto[] = passportData.ownerships.map((period, idx) => {
      const periodEvents = eventsByOwnership.get(period.id) ?? [];
      return {
        ownerNumber: idx + 1,
        startedAt: period.startedAt,
        endedAt: period.endedAt,
        status: period.status,
        eventsCount: periodEvents.length,
        events: periodEvents,
      };
    });

    let fuelSummary: ReportFuelSummaryDto | null = null;
    if (fuelRows.length > 0) {
      const fuelAgg = summarizeFuel(fuelRows);
      fuelSummary = {
        refuelingsCount: fuelRows.length,
        calculatedCount: fuelAgg.calculatedIntervalCount,
        totalLiters: fuelAgg.totalLiters,
        totalDistanceKm: fuelAgg.totalDistanceKm,
        averageConsumption: fuelAgg.estimatedConsumptionPer100Km,
      };
    }

    const generatedAtIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + PUBLIC_REPORT_TTL_MS);
    const { car, primaryOwnership, ownershipPeriodsCount } = passportData;
    const maskedVin = maskVin(car.vin);
    const journalStartedAt = stats.earliestDate ?? primaryOwnership.startedAt ?? null;

    const preview: PublicSearchPreviewDto = {
      brand: car.brand,
      model: car.model,
      generation: car.generation,
      productionYear: car.productionYear,
      licensePlate: primaryOwnership.licensePlate,
      maskedVin,
      hasCover: Boolean(primaryOwnership.coverImageId),
      totalRecordsCount: stats.totalRecordsCount,
      journalStartedAt,
      ownershipPeriodsCount,
      hasPhotos: allAttachments.length > 0,
      photosCount: allAttachments.length,
    };

    const snapshot: FullAutoReportSnapshot = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      generatedAt: generatedAtIso,
      passport: {
        brand: car.brand,
        model: car.model,
        generation: car.generation,
        productionYear: car.productionYear,
        engineCode: car.engineCode,
        engineVolume: car.engineVolume,
        horsepower: car.horsepower,
        fuelType: car.fuelType,
        transmission: car.transmission,
        driveType: car.driveType,
        bodyType: car.bodyType,
        color: car.color,
        licensePlate: primaryOwnership.licensePlate,
        maskedVin,
        hasCover: Boolean(primaryOwnership.coverImageId),
      },
      summary: {
        latestMileage: latestMileagePoint?.mileage ?? null,
        latestMileageDate: latestMileagePoint?.recordedAt ?? null,
        hasMileageAnomaly,
        totalRecordsCount: stats.totalRecordsCount,
        eventsCount: stats.eventsCount,
        fuelCount: stats.fuelCount,
        photosCount: allAttachments.length,
        journalStartedAt,
        ownershipPeriodsCount,
      },
      mileageHistory,
      plateHistory,
      ownerPeriods,
      fuelSummary,
      attachments: allAttachments,
    };

    for (let attempt = 0; attempt < MAX_CODE_INSERT_ATTEMPTS; attempt += 1) {
      const publicCode = generateReportCode();
      try {
        await tx.insert(autoReport).values({
          publicCode,
          autoId: car.autoId,
          licensePlateQueried: normalizedPlate,
          requestedByUserId: requestedByUserId ?? null,
          coverAttachmentId: primaryOwnership.coverImageId ?? null,
          schemaVersion: CURRENT_SCHEMA_VERSION,
          previewJson: preview,
          snapshotJson: snapshot,
          allowedAttachmentIds: allAttachments.map((item) => item.id),
          accessMode: 'preview_only',
          unlockedAt: null,
          status: 'ready',
          generatedAt: now,
          expiresAt,
        });

        return {
          code: publicCode,
          url: `/reports/${publicCode}`,
          accessMode: 'preview_only',
        };
      } catch (error) {
        if (isUniqueViolation(error) && attempt < MAX_CODE_INSERT_ATTEMPTS - 1) {
          continue;
        }
        throw error;
      }
    }

    throw new GarageError(500, 'INTERNAL_ERROR', 'Не удалось сформировать код отчёта. Попробуйте ещё раз.');
  });
}

export async function getPublicReportPage(rawCode: string): Promise<AutoReportPageDto | null> {
  const parsed = reportCodeSchema.safeParse(rawCode);
  if (!parsed.success) return null;

  const [row] = await getDb()
    .select({
      publicCode: autoReport.publicCode,
      schemaVersion: autoReport.schemaVersion,
      status: autoReport.status,
      accessMode: autoReport.accessMode,
      generatedAt: autoReport.generatedAt,
      unlockedAt: autoReport.unlockedAt,
      expiresAt: autoReport.expiresAt,
      previewJson: autoReport.previewJson,
      snapshotJson: autoReport.snapshotJson,
    })
    .from(autoReport)
    .where(eq(autoReport.publicCode, parsed.data))
    .limit(1);

  if (!row || row.schemaVersion !== CURRENT_SCHEMA_VERSION) return null;

  const now = new Date();
  const expired = isReportExpired({ status: row.status, expiresAt: row.expiresAt }, now);
  const effectiveStatus = expired ? 'expired' : row.status;
  const entitlement = resolveReportEntitlement(
    {
      accessMode: row.accessMode,
      status: effectiveStatus,
      expiresAt: row.expiresAt,
    },
    now,
  );

  return {
    code: row.publicCode,
    status: effectiveStatus,
    generatedAt: row.generatedAt.toISOString(),
    unlockedAt: row.unlockedAt ? row.unlockedAt.toISOString() : null,
    preview: row.previewJson,
    entitlement,
    snapshot: entitlement.unlocked ? row.snapshotJson : null,
  };
}

export async function unlockPublicReportForTest(rawCode: string): Promise<{ code: string; unlocked: boolean }> {
  const parsed = reportCodeSchema.safeParse(rawCode);
  if (!parsed.success) throw inaccessible();

  if (isReportsBillingEnabled()) {
    throw new GarageError(402, 'PAYMENT_REQUIRED', 'Подробный отчёт доступен после оплаты.');
  }

  const now = new Date();
  const [updated] = await getDb()
    .update(autoReport)
    .set({
      accessMode: 'test_free',
      unlockedAt: sql`coalesce(${autoReport.unlockedAt}, ${now.toISOString()}::timestamptz)`,
    })
    .where(and(
      eq(autoReport.publicCode, parsed.data),
      eq(autoReport.schemaVersion, CURRENT_SCHEMA_VERSION),
      eq(autoReport.status, 'ready'),
      or(isNull(autoReport.expiresAt), gt(autoReport.expiresAt, now)),
    ))
    .returning({ publicCode: autoReport.publicCode });

  if (!updated) throw inaccessible();
  return { code: updated.publicCode, unlocked: true };
}

async function loadCoverAttachmentById(attachmentId: string): Promise<ReadableAttachment> {
  const [row] = await getDb()
    .select({
      id: attachment.id,
      storageKey: attachment.storageKey,
      thumbnailKey: attachment.thumbnailKey,
      mimeType: attachment.mimeType,
      fileName: attachment.fileName,
    })
    .from(attachment)
    .where(and(
      eq(attachment.id, attachmentId),
      eq(attachment.type, 'auto_photo'),
    ))
    .limit(1);

  if (!row) throw inaccessible();

  if (row.thumbnailKey) {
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

/**
 * Безопасная отдача миниатюры обложки авто для предпросмотра поиска по подписанному токену.
 */
export async function getPublicSearchCover(rawToken: string | null): Promise<ReadableAttachment> {
  if (!rawToken) throw inaccessible();
  const attachmentId = verifyPublicCoverToken(rawToken);
  if (!attachmentId) throw inaccessible();
  return loadCoverAttachmentById(attachmentId);
}

/**
 * Безопасная отдача обложки, зафиксированной в снимке конкретного отчёта (`/reports/[code]`).
 */
export async function getPublicReportCover(rawCode: string): Promise<ReadableAttachment> {
  const parsed = reportCodeSchema.safeParse(rawCode);
  if (!parsed.success) throw inaccessible();

  const [reportRow] = await getDb()
    .select({
      coverAttachmentId: autoReport.coverAttachmentId,
      status: autoReport.status,
      expiresAt: autoReport.expiresAt,
    })
    .from(autoReport)
    .where(eq(autoReport.publicCode, parsed.data))
    .limit(1);

  if (!reportRow || !reportRow.coverAttachmentId) throw inaccessible();
  if (isReportExpired({ status: reportRow.status, expiresAt: reportRow.expiresAt })) {
    throw inaccessible();
  }

  return loadCoverAttachmentById(reportRow.coverAttachmentId);
}

/**
 * Безопасная отдача разрешённых фото (`work_photo`, `part_photo`), входящих в открытый отчёт.
 * Проверяет срок действия, entitlement отчёта, whitelist `allowedAttachmentIds` и тип вложения.
 */
export async function getPublicReportAttachment(
  rawCode: string,
  rawAttachmentId: string,
  variant?: string,
): Promise<ReadableAttachment> {
  const parsedCode = reportCodeSchema.safeParse(rawCode);
  const parsedAttachment = autoIdSchema.safeParse(rawAttachmentId);
  if (!parsedCode.success || !parsedAttachment.success) throw inaccessible();

  const [reportRow] = await getDb()
    .select({
      autoId: autoReport.autoId,
      status: autoReport.status,
      accessMode: autoReport.accessMode,
      expiresAt: autoReport.expiresAt,
      allowedAttachmentIds: autoReport.allowedAttachmentIds,
    })
    .from(autoReport)
    .where(eq(autoReport.publicCode, parsedCode.data))
    .limit(1);

  if (!reportRow) throw inaccessible();

  const entitlement = resolveReportEntitlement({
    accessMode: reportRow.accessMode,
    status: reportRow.status,
    expiresAt: reportRow.expiresAt,
  });
  if (!entitlement.unlocked) {
    throw new GarageError(403, 'REPORT_LOCKED', 'Доступ к вложениям открывается вместе с подробным отчётом.');
  }

  if (!reportRow.allowedAttachmentIds.includes(parsedAttachment.data)) {
    throw inaccessible();
  }

  const [fileRow] = await getDb()
    .select({
      id: attachment.id,
      storageKey: attachment.storageKey,
      thumbnailKey: attachment.thumbnailKey,
      mimeType: attachment.mimeType,
      fileName: attachment.fileName,
    })
    .from(attachment)
    .where(and(
      eq(attachment.id, parsedAttachment.data),
      eq(attachment.autoId, reportRow.autoId),
      isNotNull(attachment.eventId),
      inArray(attachment.type, publicReportAttachmentTypes),
      like(attachment.mimeType, 'image/%'),
    ))
    .limit(1);

  if (!fileRow) throw inaccessible();

  if (variant === 'thumbnail' && fileRow.thumbnailKey) {
    return {
      id: fileRow.id,
      variant: 'thumbnail',
      storageKey: fileRow.thumbnailKey,
      mimeType: 'image/webp',
      fileName: fileRow.fileName,
    };
  }

  return {
    id: fileRow.id,
    variant: 'full',
    storageKey: fileRow.storageKey,
    mimeType: fileRow.mimeType,
    fileName: fileRow.fileName,
  };
}

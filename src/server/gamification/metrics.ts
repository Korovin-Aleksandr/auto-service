import 'server-only';

import { eq, sql } from 'drizzle-orm';

import { longestConsecutiveMonthStreak } from '@/entities/gamification';
import type { getDb, Transaction } from '@/server/db';
import { auto } from '@/server/db/schema';

type DbExecutor = ReturnType<typeof getDb> | Transaction;

export type AutoGamificationMetrics = {
  hasAuto: boolean;
  detailsFilledCount: number;
  eventDays: number;
  fuelDays: number;
  manualExpenseDays: number;
  manualMileageDays: number;
  sourcesUsedCount: number;
  activeDays: number;
  activeMonthsCount: number;
  maxConsecutiveMonths: number;
  activeMonthsByYear: Record<number, number>;
  odometerMonths: number;
  maintenanceDays: number;
  hasSelfService: boolean;
  detailedEventDays: number;
  distinctCategoriesExclOther: number;
  hasFuelCalculation: boolean;
  hasCostPerKm: boolean;
};

export type UserGamificationMetrics = {
  autoCount: number;
  activeAutosWith3Days: number;
  maxActiveMonthsSingleAuto: number;
  hasEvent: boolean;
  hasFuel: boolean;
  hasManualExpense: boolean;
  hasManualMileage: boolean;
  sourcesUsedCount: number;
  activeDays: number;
  activeMonthsCount: number;
  activeMonthsByYear: Record<number, number>;
  serviceDays: number;
};

function countFilledOptionalDetails(row: {
  productionYear: number | null;
  bodyType: string | null;
  transmission: string | null;
  driveType: string | null;
  color: string | null;
  engineVolume: string | null;
  horsepower: number | null;
  generation: string | null;
  engineCode: string | null;
}): number {
  const baseFields = [row.productionYear, row.bodyType, row.transmission, row.driveType, row.color];
  const baseCount = baseFields.filter((v) => v !== null && String(v).trim() !== '').length;
  const hasTechnical = [row.engineVolume, row.horsepower, row.generation, row.engineCode]
    .some((v) => v !== null && String(v).trim() !== '');
  return baseCount + (hasTechnical ? 1 : 0);
}

function groupMonthsByYear(months: readonly string[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const month of new Set(months)) {
    const year = Number(month.slice(0, 4));
    if (Number.isInteger(year)) {
      counts[year] = (counts[year] ?? 0) + 1;
    }
  }
  return counts;
}

export async function getAutoGamificationMetrics(db: DbExecutor, autoId: string): Promise<AutoGamificationMetrics> {
  const [autoRow] = await db.select({
    id: auto.id,
    productionYear: auto.productionYear,
    bodyType: auto.bodyType,
    transmission: auto.transmission,
    driveType: auto.driveType,
    color: auto.color,
    engineVolume: auto.engineVolume,
    horsepower: auto.horsepower,
    generation: auto.generation,
    engineCode: auto.engineCode,
  }).from(auto).where(eq(auto.id, autoId));

  if (!autoRow) {
    return {
      hasAuto: false,
      detailsFilledCount: 0,
      eventDays: 0,
      fuelDays: 0,
      manualExpenseDays: 0,
      manualMileageDays: 0,
      sourcesUsedCount: 0,
      activeDays: 0,
      activeMonthsCount: 0,
      maxConsecutiveMonths: 0,
      activeMonthsByYear: {},
      odometerMonths: 0,
      maintenanceDays: 0,
      hasSelfService: false,
      detailedEventDays: 0,
      distinctCategoriesExclOther: 0,
      hasFuelCalculation: false,
      hasCostPerKm: false,
    };
  }

  const statsResult = await db.execute<{
    event_days: number;
    fuel_days: number;
    manual_expense_days: number;
    manual_mileage_days: number;
    active_days: number;
    odometer_months: number;
    maintenance_days: number;
    has_self_service: boolean;
    detailed_event_days: number;
    distinct_categories_excl_other: number;
    has_fuel_calculation: boolean;
    has_cost_per_km: boolean;
    active_months: string[] | null;
  }>(sql`
    WITH independent_activity AS (
      SELECT to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM') AS month,
             'event'::text AS src
      FROM auto_events WHERE auto_id = ${autoId}
      UNION ALL
      SELECT to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'),
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM'),
             'fuel'::text
      FROM fuel_records WHERE auto_id = ${autoId}
      UNION ALL
      SELECT to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'),
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM'),
             'expense'::text
      FROM expenses WHERE auto_id = ${autoId} AND source = 'manual'
      UNION ALL
      SELECT to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'),
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM'),
             'mileage'::text
      FROM mileage_records WHERE auto_id = ${autoId} AND source = 'manual'
    )
    SELECT
      (SELECT count(DISTINCT day)::int FROM independent_activity WHERE src = 'event') AS event_days,
      (SELECT count(DISTINCT day)::int FROM independent_activity WHERE src = 'fuel') AS fuel_days,
      (SELECT count(DISTINCT day)::int FROM independent_activity WHERE src = 'expense') AS manual_expense_days,
      (SELECT count(DISTINCT day)::int FROM independent_activity WHERE src = 'mileage') AS manual_mileage_days,
      (SELECT count(DISTINCT day)::int FROM independent_activity) AS active_days,
      (SELECT array_agg(DISTINCT month ORDER BY month) FROM independent_activity) AS active_months,
      (SELECT count(DISTINCT to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM'))::int
       FROM mileage_records
       WHERE auto_id = ${autoId} AND source IN ('manual', 'event', 'fuel')) AS odometer_months,
      (SELECT count(DISTINCT to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'))::int
       FROM auto_events
       WHERE auto_id = ${autoId} AND category_id = 'maintenance') AS maintenance_days,
      EXISTS(
        SELECT 1 FROM auto_events WHERE auto_id = ${autoId} AND execution_type = 'self'
      ) AS has_self_service,
      (SELECT count(DISTINCT to_char(e.created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'))::int
       FROM auto_events e
       WHERE e.auto_id = ${autoId}
         AND EXISTS(SELECT 1 FROM event_items i WHERE i.event_id = e.id)) AS detailed_event_days,
      (SELECT count(DISTINCT category_id)::int
       FROM auto_events
       WHERE auto_id = ${autoId} AND category_id <> 'other') AS distinct_categories_excl_other,
      EXISTS(
        SELECT 1 FROM fuel_records WHERE auto_id = ${autoId} AND distance_km > 0
      ) AS has_fuel_calculation,
      (
        (SELECT count(*) >= 2 AND coalesce(max(mileage) - min(mileage), 0) > 0
         FROM mileage_records WHERE auto_id = ${autoId})
        AND EXISTS(SELECT 1 FROM expenses WHERE auto_id = ${autoId} AND amount > 0)
      ) AS has_cost_per_km
  `);

  const row = statsResult.rows[0];
  const activeMonths = Array.isArray(row?.active_months) ? row.active_months : [];
  const eventDays = Number(row?.event_days ?? 0);
  const fuelDays = Number(row?.fuel_days ?? 0);
  const manualExpenseDays = Number(row?.manual_expense_days ?? 0);
  const manualMileageDays = Number(row?.manual_mileage_days ?? 0);
  const sourcesUsedCount = [eventDays > 0, fuelDays > 0, manualExpenseDays > 0, manualMileageDays > 0]
    .filter(Boolean).length;

  return {
    hasAuto: true,
    detailsFilledCount: countFilledOptionalDetails(autoRow),
    eventDays,
    fuelDays,
    manualExpenseDays,
    manualMileageDays,
    sourcesUsedCount,
    activeDays: Number(row?.active_days ?? 0),
    activeMonthsCount: activeMonths.length,
    maxConsecutiveMonths: longestConsecutiveMonthStreak(activeMonths),
    activeMonthsByYear: groupMonthsByYear(activeMonths),
    odometerMonths: Number(row?.odometer_months ?? 0),
    maintenanceDays: Number(row?.maintenance_days ?? 0),
    hasSelfService: Boolean(row?.has_self_service),
    detailedEventDays: Number(row?.detailed_event_days ?? 0),
    distinctCategoriesExclOther: Number(row?.distinct_categories_excl_other ?? 0),
    hasFuelCalculation: Boolean(row?.has_fuel_calculation),
    hasCostPerKm: Boolean(row?.has_cost_per_km),
  };
}

export async function getUserGamificationMetrics(db: DbExecutor, userId: string): Promise<UserGamificationMetrics> {
  const statsResult = await db.execute<{
    auto_count: number;
    active_autos_with_3_days: number;
    max_active_months_single_auto: number;
    has_event: boolean;
    has_fuel: boolean;
    has_manual_expense: boolean;
    has_manual_mileage: boolean;
    active_days: number;
    active_months: string[] | null;
    service_days: number;
  }>(sql`
    WITH user_activity AS (
      SELECT auto_id,
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM') AS month,
             'event'::text AS src
      FROM auto_events WHERE author_id = ${userId}
      UNION ALL
      SELECT auto_id,
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'),
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM'),
             'fuel'::text
      FROM fuel_records WHERE author_id = ${userId}
      UNION ALL
      SELECT auto_id,
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'),
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM'),
             'expense'::text
      FROM expenses WHERE author_id = ${userId} AND source = 'manual'
      UNION ALL
      SELECT auto_id,
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'),
             to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM'),
             'mileage'::text
      FROM mileage_records WHERE author_id = ${userId} AND source = 'manual'
    ),
    per_auto AS (
      SELECT auto_id,
             count(DISTINCT day)::int AS days_count,
             count(DISTINCT month)::int AS months_count
      FROM user_activity
      GROUP BY auto_id
    )
    SELECT
      (SELECT count(DISTINCT auto_id)::int FROM auto_ownerships WHERE user_id = ${userId}) AS auto_count,
      (SELECT count(*)::int FROM per_auto WHERE days_count >= 3) AS active_autos_with_3_days,
      (SELECT coalesce(max(months_count), 0)::int FROM per_auto) AS max_active_months_single_auto,
      EXISTS(SELECT 1 FROM user_activity WHERE src = 'event') AS has_event,
      EXISTS(SELECT 1 FROM user_activity WHERE src = 'fuel') AS has_fuel,
      EXISTS(SELECT 1 FROM user_activity WHERE src = 'expense') AS has_manual_expense,
      EXISTS(SELECT 1 FROM user_activity WHERE src = 'mileage') AS has_manual_mileage,
      (SELECT count(DISTINCT day)::int FROM user_activity) AS active_days,
      (SELECT array_agg(DISTINCT month ORDER BY month) FROM user_activity) AS active_months,
      (SELECT count(DISTINCT to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD'))::int
       FROM auto_events
       WHERE author_id = ${userId} AND category_id = 'maintenance') AS service_days
  `);

  const row = statsResult.rows[0];
  const activeMonths = Array.isArray(row?.active_months) ? row.active_months : [];
  const hasEvent = Boolean(row?.has_event);
  const hasFuel = Boolean(row?.has_fuel);
  const hasManualExpense = Boolean(row?.has_manual_expense);
  const hasManualMileage = Boolean(row?.has_manual_mileage);
  const sourcesUsedCount = [hasEvent, hasFuel, hasManualExpense, hasManualMileage].filter(Boolean).length;

  return {
    autoCount: Number(row?.auto_count ?? 0),
    activeAutosWith3Days: Number(row?.active_autos_with_3_days ?? 0),
    maxActiveMonthsSingleAuto: Number(row?.max_active_months_single_auto ?? 0),
    hasEvent,
    hasFuel,
    hasManualExpense,
    hasManualMileage,
    sourcesUsedCount,
    activeDays: Number(row?.active_days ?? 0),
    activeMonthsCount: activeMonths.length,
    activeMonthsByYear: groupMonthsByYear(activeMonths),
    serviceDays: Number(row?.service_days ?? 0),
  };
}

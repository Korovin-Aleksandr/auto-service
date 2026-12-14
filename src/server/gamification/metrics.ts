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

export type AutoDetailsForGamification = {
  productionYear: number | null;
  bodyType: string | null;
  transmission: string | null;
  driveType: string | null;
  color: string | null;
  engineVolume: string | null;
  horsepower: number | null;
  generation: string | null;
  engineCode: string | null;
};

function countFilledOptionalDetails(row: AutoDetailsForGamification): number {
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

export async function getAutoGamificationMetrics(
  db: DbExecutor,
  autoId: string,
  preloadedAuto?: AutoDetailsForGamification,
): Promise<AutoGamificationMetrics> {
  const statsQuery = db.execute<{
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
    WITH
      ev AS (
        SELECT
          e.category_id,
          e.execution_type,
          to_char(e.created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
          to_char(e.created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM') AS month,
          EXISTS(SELECT 1 FROM event_items i WHERE i.event_id = e.id) AS has_items
        FROM auto_events e
        WHERE e.auto_id = ${autoId}
      ),
      ev_agg AS (
        SELECT
          count(DISTINCT day)::int AS event_days,
          count(DISTINCT day) FILTER (WHERE category_id = 'maintenance')::int AS maintenance_days,
          coalesce(bool_or(execution_type = 'self'), false) AS has_self_service,
          count(DISTINCT day) FILTER (WHERE has_items)::int AS detailed_event_days,
          count(DISTINCT category_id) FILTER (WHERE category_id <> 'other')::int AS distinct_categories_excl_other
        FROM ev
      ),
      fl AS (
        SELECT
          distance_km,
          to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
          to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM') AS month
        FROM fuel_records
        WHERE auto_id = ${autoId}
      ),
      fl_agg AS (
        SELECT
          count(DISTINCT day)::int AS fuel_days,
          coalesce(bool_or(distance_km > 0), false) AS has_fuel_calculation
        FROM fl
      ),
      ex_manual AS (
        SELECT
          to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
          to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM') AS month
        FROM expenses
        WHERE auto_id = ${autoId} AND source = 'manual'
      ),
      ml AS (
        SELECT
          source,
          mileage,
          to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
          to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM') AS month
        FROM mileage_records
        WHERE auto_id = ${autoId}
      ),
      ml_agg AS (
        SELECT
          count(DISTINCT day) FILTER (WHERE source = 'manual')::int AS manual_mileage_days,
          count(DISTINCT month) FILTER (WHERE source IN ('manual', 'event', 'fuel'))::int AS odometer_months,
          (count(*) >= 2 AND coalesce(max(mileage) - min(mileage), 0) > 0) AS has_mileage_span
        FROM ml
      ),
      independent_activity AS (
        SELECT day, month FROM ev
        UNION ALL
        SELECT day, month FROM fl
        UNION ALL
        SELECT day, month FROM ex_manual
        UNION ALL
        SELECT day, month FROM ml WHERE source = 'manual'
      ),
      act_agg AS (
        SELECT
          count(DISTINCT day)::int AS active_days,
          array_agg(DISTINCT month ORDER BY month) AS active_months
        FROM independent_activity
      )
    SELECT
      ev_agg.event_days,
      fl_agg.fuel_days,
      (SELECT count(DISTINCT day)::int FROM ex_manual) AS manual_expense_days,
      ml_agg.manual_mileage_days,
      act_agg.active_days,
      act_agg.active_months,
      ml_agg.odometer_months,
      ev_agg.maintenance_days,
      ev_agg.has_self_service,
      ev_agg.detailed_event_days,
      ev_agg.distinct_categories_excl_other,
      fl_agg.has_fuel_calculation,
      (
        ml_agg.has_mileage_span
        AND EXISTS(SELECT 1 FROM expenses WHERE auto_id = ${autoId} AND amount > 0)
      ) AS has_cost_per_km
    FROM ev_agg, fl_agg, ml_agg, act_agg
  `);

  const [autoRow, statsResult] = await Promise.all([
    preloadedAuto !== undefined
      ? Promise.resolve(preloadedAuto)
      : db.select({
        productionYear: auto.productionYear,
        bodyType: auto.bodyType,
        transmission: auto.transmission,
        driveType: auto.driveType,
        color: auto.color,
        engineVolume: auto.engineVolume,
        horsepower: auto.horsepower,
        generation: auto.generation,
        engineCode: auto.engineCode,
      }).from(auto).where(eq(auto.id, autoId)).then(([row]) => row),
    statsQuery,
  ]);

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

  const row = statsResult.rows[0];
  const activeMonths = Array.isArray(row?.active_months) ? row.active_months : [];
  const eventDays = Number(row?.event_days ?? 0);
  const fuelDays = Number(row?.fuel_days ?? 0);
  const manualExpenseDays = Number(row?.manual_expense_days ?? 0);
  const manualMileageDays = Number(row?.manual_mileage_days ?? 0);
  const sourcesUsedCount = [eventDays > 0, fuelDays > 0, manualExpenseDays > 0]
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
    WITH
      ev AS (
        SELECT
          auto_id,
          category_id,
          to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
          to_char(created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM') AS month
        FROM auto_events
        WHERE author_id = ${userId}
      ),
      user_activity AS (
        SELECT auto_id, day, month, 'event'::text AS src FROM ev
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
      ),
      per_auto_agg AS (
        SELECT
          count(*) FILTER (WHERE days_count >= 3)::int AS active_autos_with_3_days,
          coalesce(max(months_count), 0)::int AS max_active_months_single_auto
        FROM per_auto
      ),
      act_agg AS (
        SELECT
          coalesce(bool_or(src = 'event'), false) AS has_event,
          coalesce(bool_or(src = 'fuel'), false) AS has_fuel,
          coalesce(bool_or(src = 'expense'), false) AS has_manual_expense,
          coalesce(bool_or(src = 'mileage'), false) AS has_manual_mileage,
          count(DISTINCT day)::int AS active_days,
          array_agg(DISTINCT month ORDER BY month) AS active_months
        FROM user_activity
      )
    SELECT
      (SELECT count(DISTINCT auto_id)::int FROM auto_ownerships WHERE user_id = ${userId}) AS auto_count,
      per_auto_agg.active_autos_with_3_days,
      per_auto_agg.max_active_months_single_auto,
      act_agg.has_event,
      act_agg.has_fuel,
      act_agg.has_manual_expense,
      act_agg.has_manual_mileage,
      act_agg.active_days,
      act_agg.active_months,
      (SELECT count(DISTINCT day)::int FROM ev WHERE category_id = 'maintenance') AS service_days
    FROM per_auto_agg, act_agg
  `);

  const row = statsResult.rows[0];
  const activeMonths = Array.isArray(row?.active_months) ? row.active_months : [];
  const hasEvent = Boolean(row?.has_event);
  const hasFuel = Boolean(row?.has_fuel);
  const hasManualExpense = Boolean(row?.has_manual_expense);
  const hasManualMileage = Boolean(row?.has_manual_mileage);
  const sourcesUsedCount = [hasEvent, hasFuel, hasManualExpense].filter(Boolean).length;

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

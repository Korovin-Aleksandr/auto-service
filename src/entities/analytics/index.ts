import { z } from 'zod';

import { expenseCategoryIds, type ExpenseCategoryId, type ExpenseDto } from '@/entities/expense/@x/analytics';
import type { MileageReading } from '@/entities/mileage/@x/analytics';
import { calendarDateSchema } from '@/shared/lib/calendar-date';
import type { FuelSummaryDto } from '@/entities/fuel/@x/analytics';

export const analyticsPeriods = ['month', 'year', 'all'] as const;
export const analyticsPeriodSchema = z.enum(analyticsPeriods, { error: 'Выберите месяц, год или всё время.' }).prefault('month');
export type AnalyticsPeriod = z.output<typeof analyticsPeriodSchema>;

export type ExpenseCategoryTotalDto = {
  categoryId: ExpenseCategoryId;
  /** Whole kopecks as a decimal integer string. */
  amount: string;
};

export type AnalyticsTotalsDto = {
  /** Whole kopecks as a decimal integer string. */
  totalExpenses: string;
  expensesByCategory: ExpenseCategoryTotalDto[];
  mileageKm: number | null;
  mileageCoverage: { from: string; to: string } | null;
  /** Fractional kopecks per kilometer, based on actual expenses. */
  operatingCostPerKm: number | null;
  fuel: FuelSummaryDto;
};

export type AnalyticsMonthDto = AnalyticsTotalsDto & {
  month: string;
};

export type AnalyticsSummaryDto = AnalyticsTotalsDto & {
  period: AnalyticsPeriod;
  from: string;
  to: string;
  months: AnalyticsMonthDto[];
};

export const statisticsTabs = ['expenses', 'mileage', 'fuel'] as const;
export type StatisticsTab = typeof statisticsTabs[number];

export const statisticsFiltersSchema = z.strictObject({
  period: analyticsPeriodSchema,
  tab: z.enum(statisticsTabs).default('expenses'),
  from: calendarDateSchema.optional(),
  to: calendarDateSchema.optional(),
  category: z.enum(expenseCategoryIds).optional(),
  page: z.string().regex(/^[1-9]\d{0,4}$/).transform(Number).prefault('1'),
}).refine(({ from, to }) => !from || !to || from <= to, { path: ['to'], error: 'Конец периода раньше начала.' });

export type StatisticsFilters = z.output<typeof statisticsFiltersSchema>;

export type StatisticsMonthDto = {
  month: string;
  totalExpenses: string | null;
  odometer: number | null;
  fuelConsumption: number | null;
  fuelLiters: string | null;
  fuelExpenses: string;
};

export type AutoStatisticsDto = {
  totals: AnalyticsTotalsDto;
  months: StatisticsMonthDto[];
  range: { from: string; to: string } | null;
  mileage: {
    averagePerMonth: number | null;
    readingsCount: number;
    averageInterval: number | null;
    odometer: number | null;
  };
  history: StatisticsHistory;
};

type StatisticsFuelRow = {
  id: string;
  date: string;
  liters: string;
  amount: number;
  consumptionPer100Km: number | null;
  authorName?: string;
};

export type StatisticsHistory = (
  | { tab: 'expenses'; expenses: ExpenseDto[] }
  | { tab: 'mileage'; readings: MileageReading[] }
  | { tab: 'fuel'; refuelings: StatisticsFuelRow[] }
) & { hasNext: boolean };

export function statisticsUrl(autoId: string, ownershipId?: string, params: Record<string, string | number | undefined> = {}) {
  const search = new URLSearchParams(ownershipId ? { ownershipId } : undefined);
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, String(value));
  }
  return `/garage/${autoId}/statistics${search.size ? `?${search}` : ''}`;
}

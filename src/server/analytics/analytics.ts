import 'server-only';

import { differenceInCalendarMonths, parseISO } from 'date-fns';
import { and, eq, gte, lte, sql, sum } from 'drizzle-orm';

import type { AnalyticsPeriod, AnalyticsSummaryDto, AnalyticsTotalsDto, AutoStatisticsDto, StatisticsFilters, StatisticsHistory } from '@/entities/analytics';
import { expenseCategoryIds, type ExpenseCategoryId } from '@/entities/expense';
import { calculateRefueling, calculateRefuelingCost, emptyFuelSums, summarizeFuelSums, type FuelSummaryDto } from '@/entities/fuel';
import { getDb, type Transaction } from '@/server/db';
import { autoOwnership, expense, mileageRecord } from '@/server/db/schema';
import { readExpensePage, scopedExpenses } from '@/server/expenses/expenses';
import { readFuelHistoryPage, readFuelMonthSums, readFuelSums } from '@/server/fuel/history';
import { inaccessible } from '@/server/garage/access';
import { garageDate, garageToday } from '@/server/garage/autos';
import type { MileageScope } from '@/server/garage/history-access';
import { readMileagePage } from '@/server/mileage/history';
import { mileageAscending, scopedMileage } from '@/server/mileage/store';

type DateRange = { from: string; to: string };
type OwnershipDates = { startedAt: string; endedAt: string | null };
type ExpenseTotal = { categoryId: ExpenseCategoryId; amount: string };

type MileagePoint = { recordedAt: string; mileage: number };

const readSnapshot = { isolationLevel: 'repeatable read', accessMode: 'read only' } as const;

async function readOwnershipDates(tx: Transaction, scope: MileageScope): Promise<OwnershipDates> {
  const [ownership] = await tx.select({ startedAt: autoOwnership.startedAt, endedAt: autoOwnership.endedAt })
    .from(autoOwnership).where(and(eq(autoOwnership.id, scope.ownershipId), eq(autoOwnership.autoId, scope.autoId),
      eq(autoOwnership.userId, scope.userId)));
  if (!ownership) throw inaccessible();
  return ownership;
}

function requestedRange(period: AnalyticsPeriod, today: string, ownership: OwnershipDates): DateRange {
  if (period === 'all') return { from: ownership.startedAt, to: ownership.endedAt ?? today };
  const from = period === 'month' ? today.slice(0, 7) + '-01' : today.slice(0, 4) + '-01-01';
  return { from, to: today };
}

function intersectOwnership(range: DateRange, ownership: OwnershipDates): DateRange | null {
  const from = range.from < ownership.startedAt ? ownership.startedAt : range.from;
  const to = ownership.endedAt && ownership.endedAt < range.to ? ownership.endedAt : range.to;
  return from <= to ? { from, to } : null;
}

function expensesInRange(scope: MileageScope, range: DateRange) {
  return and(scopedExpenses(scope), gte(expense.expenseDate, range.from), lte(expense.expenseDate, range.to));
}

function readExpenseTotals(db: Pick<Transaction, 'select'>, scope: MileageScope, range: DateRange, category?: ExpenseCategoryId) {
  const month = sql<string>`to_char(${expense.expenseDate}, 'YYYY-MM')`;
  return db.select({ month, categoryId: expense.categoryId, amount: sql<string>`sum(${expense.amount})::text` })
    .from(expense).where(and(expensesInRange(scope, range), category ? eq(expense.categoryId, category) : undefined))
    .groupBy(month, expense.categoryId);
}

function readMileage(db: Pick<Transaction, 'select'>, scope: MileageScope, range: DateRange) {
  return db.select({ recordedAt: mileageRecord.recordedAt, mileage: mileageRecord.mileage })
    .from(mileageRecord)
    .where(and(scopedMileage(scope), gte(mileageRecord.recordedAt, range.from), lte(mileageRecord.recordedAt, range.to)))
    .orderBy(...mileageAscending);
}

function mileageTotals(readings: MileagePoint[]): Pick<AnalyticsTotalsDto, 'mileageKm' | 'mileageCoverage'> {
  const hasDecrease = readings.some((reading, index) => index > 0 && reading.mileage < readings[index - 1].mileage);
  if (readings.length < 2 || hasDecrease) {
    return { mileageKm: null, mileageCoverage: null };
  }
  const first = readings[0];
  const last = readings[readings.length - 1];
  return { mileageKm: last.mileage - first.mileage, mileageCoverage: { from: first.recordedAt, to: last.recordedAt } };
}

function totals(expenses: ExpenseTotal[], readings: MileagePoint[], fuel: FuelSummaryDto): AnalyticsTotalsDto {
  const byCategory = new Map<ExpenseCategoryId, bigint>();
  let totalExpenses = BigInt(0);
  for (const { categoryId, amount } of expenses) {
    const kopecks = BigInt(amount);
    totalExpenses += kopecks;
    byCategory.set(categoryId, (byCategory.get(categoryId) ?? BigInt(0)) + kopecks);
  }
  const expensesByCategory = expenseCategoryIds.flatMap((categoryId) => {
    const amount = byCategory.get(categoryId);
    return amount === undefined ? [] : [{ categoryId, amount: amount.toString() }];
  });
  const mileage = mileageTotals(readings);
  const operatingCostPerKm = mileage.mileageKm && expenses.length > 0 ? Number(totalExpenses) / mileage.mileageKm : null;
  return { totalExpenses: totalExpenses.toString(), expensesByCategory, ...mileage, operatingCostPerKm, fuel };
}

function groupByMonth<Row>(rows: Row[], monthOf: (row: Row) => string) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const month = monthOf(row);
    const group = groups.get(month);
    if (group) group.push(row);
    else groups.set(month, [row]);
  }
  return groups;
}

async function readAnalyticsData(tx: Transaction, scope: MileageScope, range: DateRange | null, category?: ExpenseCategoryId) {
  const expenses = range ? await readExpenseTotals(tx, scope, range, category) : [];
  const readings = range ? await readMileage(tx, scope, range) : [];
  const fuelSums = range ? await readFuelSums(tx, scope, range) : null;
  const fuelMonths = range ? await readFuelMonthSums(tx, scope, range) : [];
  return { expenses, readings, fuelSums, fuelMonths };
}

function groupAnalyticsMonths({ expenses, readings, fuelMonths }: Awaited<ReturnType<typeof readAnalyticsData>>) {
  const expensesByMonth = groupByMonth(expenses, (row) => row.month);
  const readingsByMonth = groupByMonth(readings, (reading) => reading.recordedAt.slice(0, 7));
  const fuelByMonth = new Map(fuelMonths.map(({ month, sums }) => [month, sums] as const));
  const monthKeys = new Set([...expensesByMonth.keys(), ...readingsByMonth.keys(), ...fuelByMonth.keys()]);
  return [...monthKeys].sort().map((month) => ({
    month,
    expenses: expensesByMonth.get(month) ?? [],
    readings: readingsByMonth.get(month) ?? [],
    fuelSums: fuelByMonth.get(month) ?? null,
  }));
}

export function getAnalyticsSummary(scope: MileageScope, period: AnalyticsPeriod, today = garageToday()): Promise<AnalyticsSummaryDto> {
  return getDb().transaction(async (tx) => {
    const ownership = await readOwnershipDates(tx, scope);
    const range = requestedRange(period, today, ownership);
    const effectiveRange = intersectOwnership(range, ownership);
    const data = await readAnalyticsData(tx, scope, effectiveRange);
    const months = groupAnalyticsMonths(data).map(({ month, expenses, readings, fuelSums }) => ({
      month, ...totals(expenses, readings, summarizeFuelSums(fuelSums ?? emptyFuelSums)),
    }));
    return {
      period,
      ...(effectiveRange ?? range),
      ...totals(data.expenses, data.readings, summarizeFuelSums(data.fuelSums ?? emptyFuelSums)),
      months,
    };
  }, readSnapshot);
}

async function readStatisticsHistory(
  db: Pick<Transaction, 'select'>, scope: MileageScope, filters: StatisticsFilters, range: DateRange | null,
): Promise<StatisticsHistory> {
  const { tab, page } = filters;
  if (tab === 'expenses') {
    const history = range ? await readExpensePage(db, scope, { ...range, page, category: filters.category })
      : { expenses: [], hasNext: false };
    return { tab, ...history };
  }
  if (tab === 'mileage') {
    const history = range ? await readMileagePage(db, scope, { ...range, page }) : { readings: [], hasNext: false };
    return { tab, ...history };
  }
  const history = range ? await readFuelHistoryPage(db, scope, range, page) : { rows: [], hasNext: false };
  const refuelings = history.rows.map((record) => ({
    id: record.id, date: garageDate(record.refueledAt), liters: record.liters,
    amount: Number(calculateRefuelingCost(record.liters, record.pricePerLiter)),
    consumptionPer100Km: calculateRefueling(record)?.estimatedConsumptionPer100Km ?? null,
  }));
  return { tab, refuelings, hasNext: history.hasNext };
}

async function readOwnershipDatesFromDb(scope: MileageScope): Promise<OwnershipDates> {
  const [ownership] = await getDb().select({ startedAt: autoOwnership.startedAt, endedAt: autoOwnership.endedAt })
    .from(autoOwnership).where(and(eq(autoOwnership.id, scope.ownershipId), eq(autoOwnership.autoId, scope.autoId),
      eq(autoOwnership.userId, scope.userId)));
  if (!ownership) throw inaccessible();
  return ownership;
}

export async function getAutoStatistics(
  scope: MileageScope,
  filters: StatisticsFilters,
  today = garageToday(),
  knownOwnership?: OwnershipDates,
): Promise<AutoStatisticsDto> {
  const db = getDb();
  const ownership = knownOwnership ?? await readOwnershipDatesFromDb(scope);
  const preset = requestedRange(filters.period, today, ownership);
  const start = filters.from ?? (filters.to ? ownership.startedAt : preset.from);
  const end = filters.to ?? (filters.from ? today : preset.to);
  const range = intersectOwnership({ from: start, to: end > today ? today : end }, ownership);

  const [expenses, readings, fuelSums, fuelMonths, history] = await Promise.all([
    range && filters.tab === 'expenses' ? readExpenseTotals(db, scope, range, filters.category) : Promise.resolve([]),
    range && (filters.tab === 'expenses' || filters.tab === 'mileage') ? readMileage(db, scope, range) : Promise.resolve([]),
    range && (filters.tab === 'expenses' || filters.tab === 'fuel') ? readFuelSums(db, scope, range) : Promise.resolve(null),
    range && filters.tab === 'fuel' ? readFuelMonthSums(db, scope, range) : Promise.resolve([]),
    readStatisticsHistory(db, scope, filters, range),
  ]);

  const data = { expenses, readings, fuelSums, fuelMonths };
  const summary = totals(expenses, readings, summarizeFuelSums(fuelSums ?? emptyFuelSums));
  const months = groupAnalyticsMonths(data).map((month) => {
    const monthly = totals(month.expenses, month.readings, summarizeFuelSums(month.fuelSums ?? emptyFuelSums));
    return {
      month: month.month,
      totalExpenses: month.expenses.length > 0 ? monthly.totalExpenses : null,
      odometer: month.readings.at(-1)?.mileage ?? null,
      fuelConsumption: monthly.fuel.estimatedConsumptionPer100Km,
      fuelLiters: month.fuelSums && month.fuelSums.recordCount > 0 ? monthly.fuel.totalLiters : null,
      fuelExpenses: monthly.fuel.totalExpenses,
    };
  });
  const coveredMonths = range ? differenceInCalendarMonths(parseISO(range.to), parseISO(range.from)) + 1 : 0;
  const readingsCount = readings.length;
  return {
    totals: summary, months, range,
    mileage: {
      averagePerMonth: summary.mileageKm === null || coveredMonths === 0 ? null : summary.mileageKm / coveredMonths,
      readingsCount,
      averageInterval: summary.mileageKm === null || readingsCount < 2 ? null : summary.mileageKm / (readingsCount - 1),
      odometer: readings.at(-1)?.mileage ?? null,
    },
    history,
  };
}

export async function getAutoAnalyticsMetrics(
  scope: MileageScope,
  today: string,
  knownOwnership?: OwnershipDates,
) {
  const db = getDb();
  const ownership = knownOwnership ?? await readOwnershipDatesFromDb(scope);
  const month = intersectOwnership(requestedRange('month', today, ownership), ownership);
  const [monthlyRows, fuelSums] = await Promise.all([
    month
      ? db.select({ amount: sum(expense.amount) }).from(expense).where(expensesInRange(scope, month))
      : Promise.resolve([]),
    readFuelSums(db, scope, requestedRange('all', today, ownership)),
  ]);
  return {
    monthlyExpenses: monthlyRows[0]?.amount ?? null,
    averageFuelConsumption: summarizeFuelSums(fuelSums).estimatedConsumptionPer100Km,
  };
}

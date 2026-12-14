import { CalendarDays, ChartNoAxesColumnIncreasing, Coins, Filter, Fuel, Gauge, Route, Wallet, type LucideIcon } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';

import {
  analyticsPeriods, statisticsTabs, statisticsUrl,
  type AnalyticsPeriod, type AutoStatisticsDto, type StatisticsFilters, type StatisticsTab,
} from '@/entities/analytics';
import type { ActiveAutoTarget, OwnedAuto } from '@/entities/auto';
import { formatFuelConsumption } from '@/entities/fuel';
import { expenseCategoryIds, expenseCategoryNames } from '@/entities/expense';
import { formatCalendarDate } from '@/shared/lib/calendar-date';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { Modal } from '@/shared/ui/modal';
import { ScreenHeader } from '@/shared/ui/screen-header';
import { ExpenseBreakdown } from '@/widgets/expense-breakdown';
import { AutoSwitcher, HistoryAuto } from '@/widgets/history-navigation';

import { StatisticsHistoryList } from './history';
import { MonthlyChart } from './monthly-chart';
import styles from './statistics.module.css';

const periodLabels: Record<AnalyticsPeriod, string> = { month: 'Месяц', year: 'Год', all: 'Всё время' };
const tabLabels: Record<StatisticsTab, string> = { expenses: 'Расходы', mileage: 'Пробег', fuel: 'Топливо' };
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

function formatValue(value: number | null, unit: string) {
  return value === null ? '—' : number.format(value) + ' ' + unit;
}

function formatRate(value: number | null, suffix = '') {
  return value === null ? '—' : formatRubles(value) + suffix;
}

type Metric = { label: string; value: string; icon: LucideIcon; tone?: 'amber' | 'purple' | 'green' };
type StatisticsScreenProps = {
  auto: OwnedAuto;
  periods: OwnedAuto[];
  activeAutos?: ActiveAutoTarget[];
  data: AutoStatisticsDto;
  filters: StatisticsFilters;
  filterError: boolean;
};

function tabMetrics(data: AutoStatisticsDto, tab: StatisticsTab): Metric[] {
  const { totals, mileage } = data;
  const { fuel } = totals;
  if (tab === 'mileage') return [
    { label: 'Пробег', value: formatValue(totals.mileageKm, 'км'), icon: Gauge },
    { label: 'Средний в месяц', value: formatValue(mileage.averagePerMonth, 'км'), icon: ChartNoAxesColumnIncreasing },
    { label: 'Всего записей', value: number.format(mileage.readingsCount), icon: CalendarDays },
    { label: 'Средний интервал', value: formatValue(mileage.averageInterval, 'км'), icon: Route, tone: 'purple' },
  ];
  if (tab === 'fuel') return [
    { label: 'Расчётный средний расход', value: fuel.estimatedConsumptionPer100Km === null ? '—' :
      formatFuelConsumption(fuel.estimatedConsumptionPer100Km), icon: Fuel },
    { label: 'Средняя цена', value: formatRate(fuel.averagePricePerLiter, '/л'), icon: Coins, tone: 'amber' },
    { label: 'Расчётная стоимость 1 км', value: formatRate(fuel.estimatedCostPerKm), icon: Gauge },
    { label: 'Заправлено топлива', value: formatValue(Number(fuel.totalLiters), 'л'), icon: Fuel, tone: 'green' },
  ];
  return [
    { label: 'Всего расходов', value: formatRubles(BigInt(totals.totalExpenses)), icon: Wallet, tone: 'amber' },
    { label: 'Расход на 1 км', value: formatRate(totals.operatingCostPerKm), icon: Route, tone: 'purple' },
    { label: 'Топливо', value: formatRubles(BigInt(fuel.totalExpenses)), icon: Fuel, tone: 'green' },
    { label: 'Пробег', value: formatValue(totals.mileageKm, 'км'), icon: Gauge },
  ];
}

function StatisticsFiltersDialog({ auto, filters }: Pick<StatisticsScreenProps, 'auto' | 'filters'>) {
  const reset = statisticsUrl(auto.id, auto.ownershipId, { period: filters.period, tab: filters.tab });
  return <Modal title="Фильтры статистики" trigger={<Filter size={22} aria-hidden="true" />}>
    <Form className={styles.filters} action={`/garage/${auto.id}/statistics`} key={statisticsUrl(auto.id, auto.ownershipId, filters)}>
      <input type="hidden" name="ownershipId" value={auto.ownershipId} />
      <input type="hidden" name="tab" value={filters.tab} />
      <label className={styles.full}>Период
        <select name="period" defaultValue={filters.period}>
          {analyticsPeriods.map((period) => <option value={period} key={period}>{periodLabels[period]}</option>)}
        </select>
      </label>
      <label>Дата с <input name="from" type="date" defaultValue={filters.from} /></label>
      <label>Дата по <input name="to" type="date" defaultValue={filters.to} /></label>
      <label className={styles.full}>Категория расходов
        <select name="category" defaultValue={filters.category ?? ''}>
          <option value="">Все категории</option>
          {expenseCategoryIds.map((id) => <option value={id} key={id}>{expenseCategoryNames[id]}</option>)}
        </select>
      </label>
      <div className={styles.actions}>
        <button type="submit">Применить</button>
        <Link href={reset}>Сбросить</Link>
      </div>
    </Form>
  </Modal>;
}

function ExpenseStatistics({ data }: Pick<StatisticsScreenProps, 'data'>) {
  const { totals, range, months } = data;
  const points = months.flatMap(({ month, totalExpenses }) => totalExpenses === null ? [] : [{
    month, value: Number(totalExpenses) / 100, label: formatRubles(BigInt(totalExpenses)),
  }]);
  return <>
    <ExpenseBreakdown categories={totals.expensesByCategory} totalAmount={totals.totalExpenses} />
    <MonthlyChart title="Динамика расходов" type="bars" points={points} range={range}
      empty="Нет расходов за выбранный период." total={formatRubles(BigInt(totals.totalExpenses))} />
  </>;
}

function MileageStatistics({ data }: Pick<StatisticsScreenProps, 'data'>) {
  const { mileage, months, range } = data;
  const points = months.flatMap(({ month, odometer }) => odometer === null ? [] : [{
    month, value: odometer, label: formatValue(odometer, 'км'),
  }]);
  return <MonthlyChart title="Динамика пробега" type="line" points={points} range={range}
    empty="Нет показаний одометра за выбранный период."
    total={mileage.odometer === null ? undefined : formatValue(mileage.odometer, 'км')} />;
}

function FuelStatistics({ data }: Pick<StatisticsScreenProps, 'data'>) {
  const { totals: { fuel }, range, months } = data;
  const consumption = months.flatMap(({ month, fuelConsumption }) => fuelConsumption === null ? [] : [{
    month, value: fuelConsumption, label: formatFuelConsumption(fuelConsumption),
  }]);
  const refuelings = months.flatMap(({ month, fuelLiters, fuelExpenses }) => fuelLiters === null ? [] : [{
    month, value: Number(fuelLiters),
    label: formatValue(Number(fuelLiters), 'л') + ' · ' + formatRubles(BigInt(fuelExpenses)),
  }]);
  return <>
    <MonthlyChart title="Средний расчётный расход, л/100 км" type="line" points={consumption} range={range}
      empty="За выбранный период нет заправок с указанным расстоянием." />
    <MonthlyChart title="Заправки за период" type="bars" points={refuelings} range={range}
      empty="За выбранный период заправок нет."
      total={formatValue(Number(fuel.totalLiters), 'л') + ' · ' + formatRubles(BigInt(fuel.totalExpenses))} />
  </>;
}

export function StatisticsScreen({ auto, periods, activeAutos = [], data, filters, filterError }: StatisticsScreenProps) {
  const href = (changes: Partial<StatisticsFilters>) => statisticsUrl(auto.id, auto.ownershipId, { ...filters, page: undefined, ...changes });
  const customRange = Boolean(filters.from || filters.to);
  const appliedFilters = [
    customRange && (data.range ? formatCalendarDate(data.range.from) + ' — ' + formatCalendarDate(data.range.to) : 'Нет данных за эти даты'),
    filters.category && 'Категория расходов: ' + expenseCategoryNames[filters.category],
  ].filter(Boolean);
  const autoLabel = auto.nickname || `${auto.brand} ${auto.model}`;

  return <>
    <ScreenHeader
      title="Статистика"
      wide
      mark={false}
      titleContent={
        <AutoSwitcher
          currentId={auto.id}
          currentOwnershipId={auto.ownershipId}
          currentLabel={autoLabel}
          isArchived={auto.status === 'ended'}
          options={activeAutos.map((target) => ({
            ...target,
            href: statisticsUrl(target.id, target.ownershipId, { ...filters, page: undefined }),
          }))}
        />
      }
      action={<StatisticsFiltersDialog {...{ auto, filters }} />}
    />
    <div className={styles.screen}>
      {(periods.length > 1 || auto.endedAt) && <HistoryAuto auto={auto} periods={periods}
        href={(id, ownershipId) => statisticsUrl(id, ownershipId, { ...filters, page: undefined })} />}
      <nav className={styles.segments} aria-label="Период статистики">
        {analyticsPeriods.map((period) => <Link key={period} href={href({ period, from: undefined, to: undefined })}
          aria-current={period === filters.period && !customRange ? 'page' : undefined}>
          {periodLabels[period]}
        </Link>)}
      </nav>
      {filterError && <p className={styles.warning} role="alert">Проверьте значения фильтров и порядок дат.</p>}
      {appliedFilters.length > 0 && <p className={styles.muted}>{appliedFilters.join(' · ')}</p>}
      <dl className={styles.metrics} aria-label={'Итоги · ' + tabLabels[filters.tab]}>
        {tabMetrics(data, filters.tab).map(({ label, value, icon: Icon, tone }) => <div key={label} className={styles.metric}>
          <span className={styles.metricIcon} data-tone={tone}><Icon size={20} aria-hidden="true" /></span>
          <dt>{label}</dt><dd>{value}</dd>
        </div>)}
      </dl>
      <nav className={styles.segments} aria-label="Разделы статистики">
        {statisticsTabs.map((tab) => <Link key={tab} href={href({ tab })} aria-current={tab === filters.tab ? 'page' : undefined}>
          {tabLabels[tab]}
        </Link>)}
      </nav>
      {filters.tab === 'expenses' && <ExpenseStatistics data={data} />}
      {filters.tab === 'mileage' && <MileageStatistics data={data} />}
      {filters.tab === 'fuel' && <FuelStatistics data={data} />}
      <StatisticsHistoryList {...{ auto, filters }} history={data.history} />
    </div>
  </>;
}

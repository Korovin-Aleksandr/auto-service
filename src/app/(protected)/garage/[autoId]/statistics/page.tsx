import { Suspense } from 'react';

import { statisticsFiltersSchema, type StatisticsFilters } from '@/entities/analytics';
import { getAutoStatistics } from '@/server/analytics/analytics';
import { listActiveAutoTargets } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';
import { StatisticsScreen } from '@/views/statistics';

import { loadHistoryAuto } from '../history-access';

async function StatisticsContent({ params, searchParams }: PageProps<'/garage/[autoId]/statistics'>) {
  const [{ autoId }, search] = await Promise.all([params, searchParams]);
  const { item, periods, scope } = await loadHistoryAuto(autoId, search.ownershipId);
  const defaultPeriod = item.status === 'ended' ? 'all' : 'month';
  const period = search.period ?? defaultPeriod;
  const parsed = statisticsFiltersSchema.safeParse({
    period, tab: search.tab, from: search.from || undefined,
    to: search.to || undefined, category: search.category || undefined, page: search.page || undefined,
  });
  const filters: StatisticsFilters = parsed.success ? parsed.data : {
    period: statisticsFiltersSchema.shape.period.safeParse(period).data ?? defaultPeriod,
    tab: statisticsFiltersSchema.shape.tab.safeParse(search.tab).data ?? 'expenses',
    page: 1,
  };
  const [data, activeAutos] = await Promise.all([
    getAutoStatistics(scope, filters, undefined, {
      startedAt: item.startedAt,
      endedAt: item.endedAt,
    }),
    listActiveAutoTargets(scope.userId),
  ]);
  return (
    <StatisticsScreen
      auto={item}
      periods={periods}
      activeAutos={activeAutos}
      {...{ data, filters }}
      filterError={!parsed.success}
    />
  );
}

export default function StatisticsPage(props: PageProps<'/garage/[autoId]/statistics'>) {
  return <Suspense fallback={<PageLoader label="Загрузка статистики…" />}><StatisticsContent {...props} /></Suspense>;
}

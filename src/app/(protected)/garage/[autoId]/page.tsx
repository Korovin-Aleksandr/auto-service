import { Suspense } from 'react';

import { getAutoAnalyticsMetrics } from '@/server/analytics/analytics';
import { getAutoGamificationSummary, getAutoSeasonSummary } from '@/server/gamification';
import { garageToday, listActiveAutoTargets } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';
import { AutoScreen } from '@/views/garage';

import { loadHistoryAuto } from './history-access';

async function AutoContent({ params, searchParams }: PageProps<'/garage/[autoId]'>) {
  const [{ autoId }, { ownershipId }] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, ownershipId);
  const today = garageToday();
  const [metrics, gamification, season, activeAutos] = await Promise.all([
    getAutoAnalyticsMetrics(scope, today, {
      startedAt: item.startedAt,
      endedAt: item.endedAt,
    }),
    getAutoGamificationSummary(scope.userId, scope.autoId, item),
    getAutoSeasonSummary(scope.userId, scope.autoId),
    listActiveAutoTargets(scope.userId),
  ]);
  return (
    <AutoScreen
      item={item}
      today={today}
      {...metrics}
      gamification={gamification}
      season={season}
      activeAutos={activeAutos}
    />
  );
}

export default function AutoPage(props: PageProps<'/garage/[autoId]'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка автомобиля…" />}>
      <AutoContent {...props} />
    </Suspense>
  );
}

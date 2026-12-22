import { Suspense } from 'react';

import { getAutoSeasonSummary, getGamificationCollection } from '@/server/gamification';
import { PageLoader } from '@/shared/ui/page-loader';
import { AchievementsScreen } from '@/views/garage';

import { loadHistoryAuto } from '../history-access';

async function AchievementsContent({ params, searchParams }: PageProps<'/garage/[autoId]/achievements'>) {
  const [{ autoId }, { ownershipId, tab }] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, ownershipId);
  const [collection, season] = await Promise.all([
    getGamificationCollection(scope.userId, scope.autoId, item),
    getAutoSeasonSummary(scope.userId, scope.autoId),
  ]);
  const initialTab = tab === 'user' ? 'user' : 'auto';
  return <AchievementsScreen item={item} collection={collection} season={season} initialTab={initialTab} />;
}

export default function AchievementsPage(props: PageProps<'/garage/[autoId]/achievements'>) {
  return <Suspense fallback={<PageLoader label="Загрузка достижений…" />}><AchievementsContent {...props} /></Suspense>;
}

import { Suspense } from 'react';

import { getGamificationCollection } from '@/server/gamification';
import { PageLoader } from '@/shared/ui/page-loader';
import { AchievementsScreen } from '@/views/garage';

import { loadHistoryAuto } from '../history-access';

async function AchievementsContent({ params, searchParams }: PageProps<'/garage/[autoId]/achievements'>) {
  const [{ autoId }, { ownershipId, tab }] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, ownershipId);
  const collection = await getGamificationCollection(scope.userId, scope.autoId, item);
  const initialTab = tab === 'user' ? 'user' : 'auto';
  return <AchievementsScreen item={item} collection={collection} initialTab={initialTab} />;
}

export default function AchievementsPage(props: PageProps<'/garage/[autoId]/achievements'>) {
  return <Suspense fallback={<PageLoader label="Загрузка достижений…" />}><AchievementsContent {...props} /></Suspense>;
}

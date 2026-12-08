import { Suspense } from 'react';

import { PageLoader } from '@/shared/ui/page-loader';
import { AchievementsScreen } from '@/views/garage';

import { loadHistoryAuto } from '../history-access';

async function AchievementsContent({ params, searchParams }: PageProps<'/garage/[autoId]/achievements'>) {
  const [{ autoId }, { ownershipId }] = await Promise.all([params, searchParams]);
  const { item } = await loadHistoryAuto(autoId, ownershipId);
  return <AchievementsScreen item={item} />;
}

export default function AchievementsPage(props: PageProps<'/garage/[autoId]/achievements'>) {
  return <Suspense fallback={<PageLoader label="Загрузка достижений…" />}><AchievementsContent {...props} /></Suspense>;
}

import { Suspense } from 'react';

import { autoUrl } from '@/entities/auto';
import { SeasonLeaderboard } from '@/features/gamification';
import { getSeasonLeaderboardPage } from '@/server/gamification';
import { PageLoader } from '@/shared/ui/page-loader';
import { ScreenHeader } from '@/shared/ui/screen-header';

import { loadHistoryAuto } from '../history-access';

async function RatingContent({ params, searchParams }: PageProps<'/garage/[autoId]/rating'>) {
  const [{ autoId }, { ownershipId }] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, ownershipId);
  const data = await getSeasonLeaderboardPage(scope.userId, scope.autoId);
  const autoLabel = item.nickname || `${item.brand} ${item.model}`;

  return (
    <>
      <ScreenHeader title="Квартальный рейтинг" wide backHref={autoUrl(item.id, item.ownershipId)} />
      <SeasonLeaderboard
        data={data}
        autoId={item.id}
        autoLabel={autoLabel}
        isActiveOwnership={item.status === 'active' && item.accessRole === 'owner'}
      />
    </>
  );
}

export default function RatingPage(props: PageProps<'/garage/[autoId]/rating'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка рейтинга…" />}>
      <RatingContent {...props} />
    </Suspense>
  );
}

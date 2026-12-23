import { Suspense } from 'react';

import { getSupportEmail } from '@/server/garage/access';
import { garageToday } from '@/server/garage/autos';
import { listBrands, listModels } from '@/server/garage/catalog';
import { listAutoCoauthors } from '@/server/garage/coauthors';
import { PageLoader } from '@/shared/ui/page-loader';
import { ArchivedAutoDetails, AutoEditor, CoauthorAutoSettings } from '@/views/garage';

import { loadHistoryAuto } from '../history-access';

async function AutoSettingsContent({ params, searchParams }: PageProps<'/garage/[autoId]/settings'>) {
  const [{ autoId }, { ownershipId }] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, ownershipId);
  if (item.status === 'ended') return <ArchivedAutoDetails item={item} />;
  if (item.accessRole === 'editor') return <CoauthorAutoSettings item={item} />;

  const [brands, models, coauthors] = await Promise.all([
    listBrands(),
    listModels(),
    listAutoCoauthors(scope.userId, item.id),
  ]);
  return (
    <AutoEditor
      item={item}
      brands={brands}
      models={models}
      today={garageToday()}
      supportEmail={getSupportEmail()}
      coauthors={coauthors}
    />
  );
}

export default function AutoSettingsPage(props: PageProps<'/garage/[autoId]/settings'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка настроек…" />}>
      <AutoSettingsContent {...props} />
    </Suspense>
  );
}

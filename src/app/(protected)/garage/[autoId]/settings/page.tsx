import { Suspense } from 'react';

import { garageToday } from '@/server/garage/autos';
import { listBrands, listModels } from '@/server/garage/catalog';
import { PageLoader } from '@/shared/ui/page-loader';
import { ArchivedAutoDetails, AutoEditor } from '@/views/garage';

import { loadHistoryAuto } from '../history-access';

async function AutoSettingsContent({ params, searchParams }: PageProps<'/garage/[autoId]/settings'>) {
  const [{ autoId }, { ownershipId }] = await Promise.all([params, searchParams]);
  const { item } = await loadHistoryAuto(autoId, ownershipId);
  if (item.status === 'ended') return <ArchivedAutoDetails item={item} />;

  const [brands, models] = await Promise.all([listBrands(), listModels()]);
  return <AutoEditor item={item} brands={brands} models={models} today={garageToday()} />;
}

export default function AutoSettingsPage(props: PageProps<'/garage/[autoId]/settings'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка настроек…" />}>
      <AutoSettingsContent {...props} />
    </Suspense>
  );
}

import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { autoIdSchema } from '@/entities/auto';
import { GarageError, garageActor } from '@/server/garage/access';
import { garageToday, listOwnerships } from '@/server/garage/autos';
import { listBrands, listModels } from '@/server/garage/catalog';
import { PageLoader } from '@/shared/ui/page-loader';
import { AutoEditor } from '@/views/garage';

async function AutoSettingsContent({ params }: PageProps<'/garage/[autoId]/settings'>) {
  const actor = await garageActor();
  const id = autoIdSchema.safeParse((await params).autoId);
  if (!id.success) notFound();
  const periods = await listOwnerships(actor.id, id.data).catch((error: unknown) => {
    if (error instanceof GarageError && error.status === 404) notFound();
    throw error;
  });
  const item = periods.find((period) => period.status === 'active');
  if (!item) notFound();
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

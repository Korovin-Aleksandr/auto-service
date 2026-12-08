import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { statisticsUrl } from '@/entities/analytics';
import { autoIdSchema } from '@/entities/auto';
import { mileagePageSchema } from '@/entities/mileage';
import { garageToday } from '@/server/garage/autos';
import { listMileage } from '@/server/mileage/history';
import { localHref } from '@/shared/lib/local-href';
import { PageLoader } from '@/shared/ui/page-loader';
import { MileageEditor } from '@/views/auto-history';

import { loadHistoryAuto } from '../history-access';

async function MileageContent({ params, searchParams }: PageProps<'/garage/[autoId]/mileage'>) {
  const [{ autoId }, search] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, search.ownershipId);
  const page = mileagePageSchema.safeParse(search.page).data;
  const statistics = statisticsUrl(item.id, item.ownershipId, { tab: 'mileage', period: 'all', page: page && page > 1 ? page : undefined });
  const returnUrl = localHref(search.returnTo) ?? statistics;

  if (search.edit !== undefined || search.new === '1') {
    if (item.status === 'ended') redirect(statistics);
    if (search.edit === undefined) return <MileageEditor auto={item} today={garageToday()} returnUrl={returnUrl} />;
    const id = autoIdSchema.safeParse(search.edit);
    if (!id.success) notFound();
    const { readings: [record] } = await listMileage(scope, 1, id.data);
    if (record?.source !== 'manual') notFound();
    return <MileageEditor auto={item} today={garageToday()} returnUrl={returnUrl} record={record} />;
  }

  return redirect(statistics);
}

export default function MileagePage(props: PageProps<'/garage/[autoId]/mileage'>) {
  return <Suspense fallback={<PageLoader label="Загрузка пробега…" />}><MileageContent {...props} /></Suspense>;
}

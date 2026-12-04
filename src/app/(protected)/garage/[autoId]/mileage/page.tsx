import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { autoIdSchema } from '@/entities/auto';
import { mileagePageSchema, mileageUrl } from '@/entities/mileage';
import { garageToday } from '@/server/garage/autos';
import { listMileage } from '@/server/mileage/history';
import { PageLoader } from '@/shared/ui/page-loader';
import { MileageEditor, MileageScreen } from '@/views/auto-history';

import { loadHistoryAuto } from '../history-access';

async function MileageContent({ params, searchParams }: PageProps<'/garage/[autoId]/mileage'>) {
  const [{ autoId }, search] = await Promise.all([params, searchParams]);
  const { item, scope, periods } = await loadHistoryAuto(autoId, search.ownershipId);

  if (search.edit !== undefined || search.new === '1') {
    if (item.status === 'ended') redirect(mileageUrl(item.id, item.ownershipId));
    if (search.edit === undefined) return <MileageEditor auto={item} today={garageToday()} />;
    const id = autoIdSchema.safeParse(search.edit);
    if (!id.success) notFound();
    const { readings: [record] } = await listMileage(scope, 1, id.data);
    if (record?.source !== 'manual') notFound();
    return <MileageEditor auto={item} today={garageToday()} record={record} />;
  }

  const parsed = mileagePageSchema.safeParse(search.page);
  const page = parsed.success ? parsed.data : 1;
  const { readings, hasNext } = await listMileage(scope, page);
  return <MileageScreen auto={item} {...{ readings, hasNext, periods, page }} />;
}

export default function MileagePage(props: PageProps<'/garage/[autoId]/mileage'>) {
  return <Suspense fallback={<PageLoader label="Загрузка пробега…" />}><MileageContent {...props} /></Suspense>;
}

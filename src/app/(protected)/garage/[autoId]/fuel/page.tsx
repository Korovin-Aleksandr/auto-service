import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { analyticsPeriodSchema, statisticsUrl } from '@/entities/analytics';
import { autoIdSchema } from '@/entities/auto';
import { fuelFiltersSchema } from '@/entities/fuel';
import { listAttachments } from '@/server/attachments/service';
import { readFuelRecord } from '@/server/fuel/history';
import { garageDate } from '@/server/garage/autos';
import { localHref } from '@/shared/lib/local-href';
import { PageLoader } from '@/shared/ui/page-loader';
import { FuelDetails, FuelEditor, fuelResults } from '@/views/fuel';

import { historyNotFound, loadHistoryAuto } from '../history-access';

async function FuelContent({ params, searchParams }: PageProps<'/garage/[autoId]/fuel'>) {
  const [{ autoId }, search] = await Promise.all([params, searchParams]);
  const { item: auto, scope } = await loadHistoryAuto(autoId, search.ownershipId);
  const period = analyticsPeriodSchema.safeParse(search.period ?? 'all').data ?? 'all';
  const page = fuelFiltersSchema.safeParse({ page: search.page }).data?.page;
  const statistics = statisticsUrl(auto.id, auto.ownershipId, { tab: 'fuel', period, page: page && page > 1 ? page : undefined });
  const returnTo = localHref(search.returnTo);

  if (search.edit !== undefined || search.new === '1') {
    if (auto.status === 'ended' && !search.recordId) redirect(statistics);
    if (auto.status === 'active') {
      const id = autoIdSchema.optional().safeParse(search.edit);
      if (!id.success) notFound();
      const [record, attachments] = id.data
        ? await Promise.all([
          readFuelRecord(scope, id.data).catch(historyNotFound),
          listAttachments(scope, { fuelRecordId: id.data }),
        ])
        : [undefined, undefined];
      if (record && record.canEdit === false) {
        return <FuelDetails {...{ auto, returnTo, record, attachments }} />;
      }
      const now = new Date();
      const today = garageDate(now);
      const initialTime = record?.refueledAt ?? now.toISOString();
      return <FuelEditor {...{ auto, returnTo, today, record, attachments, initialTime }} statistics={statistics} />;
    }
  }

  if (search.recordId !== undefined) {
    const id = autoIdSchema.safeParse(search.recordId);
    if (!id.success) notFound();
    const [record, attachments] = await Promise.all([
      readFuelRecord(scope, id.data).catch(historyNotFound),
      listAttachments(scope, { fuelRecordId: id.data }),
    ]);
    const result = fuelResults.find((key) => key === search.result);
    return <FuelDetails {...{ auto, returnTo, record, result, attachments }} />;
  }

  return redirect(statistics);
}

export default function FuelPage(props: PageProps<'/garage/[autoId]/fuel'>) {
  return <Suspense fallback={<PageLoader label="Загрузка заправки…" />}><FuelContent {...props} /></Suspense>;
}

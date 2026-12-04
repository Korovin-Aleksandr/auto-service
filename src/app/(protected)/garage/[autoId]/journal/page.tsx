import { Suspense } from 'react';

import { eventFilterInput, eventFiltersSchema } from '@/entities/auto-event';
import { listEvents } from '@/server/events/events';
import { PageLoader } from '@/shared/ui/page-loader';
import { JournalScreen } from '@/views/auto-history';

import { loadHistoryAuto } from '../history-access';

async function JournalContent({ params, searchParams }: PageProps<'/garage/[autoId]/journal'>) {
  const [{ autoId }, search] = await Promise.all([params, searchParams]);
  const { item, periods, scope } = await loadHistoryAuto(autoId, search.ownershipId);
  const parsed = eventFiltersSchema.safeParse(eventFilterInput(search));
  const filters = parsed.success ? parsed.data : { page: 1 };
  const { events, hasNext } = await listEvents(scope, item.startedAt, filters);
  return <JournalScreen auto={item} periods={periods} {...{ events, hasNext, filters }} filterError={!parsed.success} />;
}

export default function JournalPage(props: PageProps<'/garage/[autoId]/journal'>) {
  return <Suspense fallback={<PageLoader label="Загрузка журнала…" />}><JournalContent {...props} /></Suspense>;
}

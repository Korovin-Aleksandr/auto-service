import { Suspense } from 'react';

import { eventFilterInput, journalFiltersSchema } from '@/entities/auto-event';
import { listJournal } from '@/server/events/journal';
import { PageLoader } from '@/shared/ui/page-loader';
import { JournalScreen } from '@/views/auto-history';

import { loadHistoryAuto } from '../history-access';

async function JournalContent({ params, searchParams }: PageProps<'/garage/[autoId]/journal'>) {
  const [{ autoId }, search] = await Promise.all([params, searchParams]);
  const { item, periods, scope } = await loadHistoryAuto(autoId, search.ownershipId);
  const parsed = journalFiltersSchema.safeParse(eventFilterInput(search));
  const filters = parsed.success ? parsed.data : { page: 1 };
  const data = await listJournal(scope, item, filters);
  return <JournalScreen auto={item} periods={periods} {...data} filters={filters} filterError={!parsed.success} />;
}

export default function JournalPage(props: PageProps<'/garage/[autoId]/journal'>) {
  return <Suspense fallback={<PageLoader label="Загрузка журнала…" />}><JournalContent {...props} /></Suspense>;
}

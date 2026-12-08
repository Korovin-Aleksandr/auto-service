import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { eventUrl } from '@/entities/auto-event';
import { garageToday } from '@/server/garage/autos';
import { localHref } from '@/shared/lib/local-href';
import { PageLoader } from '@/shared/ui/page-loader';
import { EventEditor } from '@/views/auto-history';

import { loadHistoryAuto } from '../../history-access';

async function NewEventContent({ params, searchParams }: PageProps<'/garage/[autoId]/journal/new'>) {
  const [{ autoId }, { ownershipId, returnTo }] = await Promise.all([params, searchParams]);
  const { item } = await loadHistoryAuto(autoId, ownershipId);
  if (item.status === 'ended') redirect(eventUrl(item.id, item.ownershipId));
  return <EventEditor auto={item} today={garageToday()} returnTo={localHref(returnTo)} />;
}

export default function NewEventPage(props: PageProps<'/garage/[autoId]/journal/new'>) {
  return <Suspense fallback={<PageLoader label="Загрузка формы…" />}><NewEventContent {...props} /></Suspense>;
}

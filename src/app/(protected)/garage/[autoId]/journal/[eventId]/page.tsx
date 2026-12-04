import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { autoIdSchema } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { readEvent } from '@/server/events/events';
import { garageToday } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';
import { EventEditor, EventScreen } from '@/views/auto-history';

import { historyNotFound, loadHistoryAuto } from '../../history-access';

async function EventContent({ params, searchParams }: PageProps<'/garage/[autoId]/journal/[eventId]'>) {
  const [{ autoId, eventId }, { ownershipId, edit }] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, ownershipId);
  const id = autoIdSchema.safeParse(eventId);
  if (!id.success) notFound();
  const event = await readEvent(scope, item.startedAt, id.data).catch(historyNotFound);
  if (edit === '1') {
    if (item.status === 'ended') redirect(eventUrl(item.id, item.ownershipId, '/' + event.id));
    return <EventEditor auto={item} event={event} today={garageToday()} />;
  }
  return <EventScreen auto={item} event={event} />;
}

export default function EventPage(props: PageProps<'/garage/[autoId]/journal/[eventId]'>) {
  return <Suspense fallback={<PageLoader label="Загрузка записи…" />}><EventContent {...props} /></Suspense>;
}

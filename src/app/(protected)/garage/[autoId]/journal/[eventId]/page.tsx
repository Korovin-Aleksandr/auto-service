import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { autoIdSchema } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { listAttachments } from '@/server/attachments/service';
import { readEvent } from '@/server/events/events';
import { garageToday } from '@/server/garage/autos';
import { localHref } from '@/shared/lib/local-href';
import { PageLoader } from '@/shared/ui/page-loader';
import { EventEditor, EventScreen } from '@/views/auto-history';

import { historyNotFound, loadHistoryAuto } from '../../history-access';

async function EventContent({ params, searchParams }: PageProps<'/garage/[autoId]/journal/[eventId]'>) {
  const [{ autoId, eventId }, { ownershipId, edit, returnTo }] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, ownershipId);
  const id = autoIdSchema.safeParse(eventId);
  if (!id.success) notFound();
  const [event, attachments] = await Promise.all([
    readEvent(scope, item.startedAt, id.data).catch(historyNotFound),
    listAttachments(scope, { eventId: id.data }),
  ]);
  if (edit === '1') {
    if (item.status === 'ended' || event.canEdit === false) redirect(eventUrl(item.id, item.ownershipId, '/' + event.id));
    return <EventEditor auto={item} event={event} attachments={attachments} today={garageToday()}
      returnTo={localHref(returnTo)} />;
  }
  return <EventScreen auto={item} event={event} attachments={attachments} returnTo={localHref(returnTo)} />;
}

export default function EventPage(props: PageProps<'/garage/[autoId]/journal/[eventId]'>) {
  return <Suspense fallback={<PageLoader label="Загрузка записи…" />}><EventContent {...props} /></Suspense>;
}

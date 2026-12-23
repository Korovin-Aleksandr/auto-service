import { Edit3, History, Package, Paperclip } from 'lucide-react';
import Link from 'next/link';

import type { AttachmentDto } from '@/entities/attachment';
import type { OwnedAuto } from '@/entities/auto';
import {
  eventCategories, eventItemTypes, eventUrl, executionTypes, type EventDetails, type EventItem, type EventSnapshot,
} from '@/entities/auto-event';
import { AttachmentList } from '@/features/attachments';
import { EventForm, RemoveHistoryRecord } from '@/features/auto-history';
import { withQueryParam } from '@/shared/lib/local-href';
import { formatRubles } from '@/shared/lib/ruble-amount';

import { EventEditorForm } from './event-editor-form';
import { formatDate, formatMileage, formatTimestamp } from './history-parts';
import styles from './history.module.css';

function ItemList({ items }: { items: EventItem[] }) {
  if (!items.length) return <p className={styles.muted}>Позиций нет.</p>;
  return <ul className={styles.items}>{items.map((item) => {
    const info = [
      item.manufacturer, item.partNumber ? 'Арт. ' + item.partNumber : null,
      item.quantity === null ? null : 'Кол-во ' + Number(item.quantity).toLocaleString('ru-RU'),
    ].filter(Boolean).join(' · ');
    return <li key={item.itemId}>
      <strong>{item.name}</strong>
      <p className={styles.muted}>{eventItemTypes[item.type]}{info ? ' · ' + info : ''}</p>
      {item.description && <p className={styles.preline}>{item.description}</p>}
    </li>;
  })}</ul>;
}

function snapshotFields(event: EventSnapshot) {
  return [
    ['Название', event.title],
    ['Категория', eventCategories[event.categoryId]],
    ['Дата', formatDate(event.eventDate)],
    ['Пробег', event.mileage === null ? null : formatMileage(event.mileage)],
    ['Описание', event.description],
    ['Стоимость работ', event.workCost === null ? null : formatRubles(event.workCost)],
    ['Способ выполнения', executionTypes[event.executionType]],
    ['Название сервиса', event.serviceCenterName],
  ];
}

type EventScreenProps = {
  auto: OwnedAuto;
  event: EventDetails;
  attachments: AttachmentDto[];
  returnTo?: string;
};

export function EventScreen({ auto, event, attachments, returnTo }: EventScreenProps) {
  const { id, ownershipId } = auto;
  const editable = auto.status === 'active' && event.canEdit !== false;
  const journal = eventUrl(id, ownershipId);
  return <div className={styles.screen}>
    <section className={styles.panel}>
      <div className={styles.toolbar}>
        <span className={styles.archive}>{eventCategories[event.categoryId]}</span>
        {editable && <Link className={styles.secondary} href={withQueryParam(eventUrl(id, ownershipId, '/' + event.id) + '&edit=1', 'returnTo', returnTo)}>
          <Edit3 size={16} aria-hidden="true" /> Изменить
        </Link>}
      </div>
      <h2>{event.title}</h2>
      <p className={styles.muted}>
        <time dateTime={event.eventDate}>{formatDate(event.eventDate)}</time>
        {event.mileage !== null && ' · ' + formatMileage(event.mileage)}
      </p>
      {event.historical && <p className={styles.archive}>Событие до начала владения</p>}
      {event.workCost !== null && <p>Стоимость работ · <strong>{formatRubles(event.workCost)}</strong></p>}
      {event.description && <p className={styles.preline}>{event.description}</p>}
      {event.executionType !== 'unspecified' && <p>Способ выполнения · {executionTypes[event.executionType]}</p>}
      {event.serviceCenterName && <p>Сервис · {event.serviceCenterName}</p>}
      <p className={styles.muted}>
        {auto.hasCoauthors && event.authorName ? event.authorName + ' · ' : ''}
        <time dateTime={event.createdAt}>{formatTimestamp(event.createdAt)}</time>
      </p>
    </section>
    {!!event.items.length && <section className={styles.panel}>
      <h2 className={styles.withIcon}><Package size={19} aria-hidden="true" /> Работы и запчасти</h2>
      <ItemList items={event.items} />
    </section>}
    {!!attachments.length && <section className={styles.panel}>
      <h2 className={styles.withIcon}><Paperclip size={19} aria-hidden="true" /> Фото и документы</h2>
      <AttachmentList autoId={id} ownershipId={ownershipId} items={attachments} />
    </section>}
    <section className={styles.panel}>
      <h2 className={styles.withIcon}><History size={19} aria-hidden="true" /> История изменений</h2>
      {event.revisions.length ? event.revisions.map(({ id: revisionId, createdAt, revisionAuthorName, previousData, newData }) => {
        const previous = snapshotFields(previousData);
        const changed = snapshotFields(newData).flatMap(([label, value], index) =>
          value === previous[index][1] ? [] : [{ label, previous: previous[index][1], value }]);
        const itemsChanged = JSON.stringify(previousData.items) !== JSON.stringify(newData.items);
        return <details key={revisionId} className={styles.revision}>
          <summary>
            {auto.hasCoauthors && revisionAuthorName ? revisionAuthorName + ' · ' : ''}
            <time dateTime={createdAt}>{formatTimestamp(createdAt)}</time>
          </summary>
          {changed.length > 0 && <dl className={styles.changes}>{changed.map(({ label, previous, value }) =>
            <div key={label}><dt>{label}</dt><dd>Было: {previous ?? '—'}</dd><dd>Стало: {value ?? '—'}</dd></div>)}
          </dl>}
          {itemsChanged && <div className={styles.changes}>
            <strong>Работы и запчасти до изменения</strong>
            <ItemList items={previousData.items} />
            <strong>Работы и запчасти после изменения</strong>
            <ItemList items={newData.items} />
          </div>}
        </details>;
      }) : <p className={styles.muted}>Запись ещё не менялась.</p>}
    </section>
    {editable && <RemoveHistoryRecord apiUrl={`/api/autos/${id}/events/${event.id}?ownershipId=${ownershipId}`}
      returnUrl={returnTo ?? journal} version={event.version} kind="event" />}
  </div>;
}

type EventEditorProps = {
  auto: OwnedAuto;
  today: string;
  event?: EventDetails;
  attachments?: AttachmentDto[];
  returnTo?: string;
};

export function EventEditor({ auto, today, event, attachments, returnTo }: EventEditorProps) {
  if (event) {
    return <EventEditorForm auto={auto} event={event} attachments={attachments ?? []} today={today} returnTo={returnTo} />;
  }
  return <EventForm key={auto.ownershipId} autoId={auto.id} ownershipId={auto.ownershipId}
    startedAt={auto.startedAt} today={today} returnTo={returnTo} />;
}

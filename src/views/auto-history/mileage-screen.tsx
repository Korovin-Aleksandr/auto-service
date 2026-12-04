import { AlertTriangle, ChevronRight, Gauge, Plus } from 'lucide-react';
import Link from 'next/link';

import type { OwnedAuto } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { mileageSources, mileageUrl, type MileageReading } from '@/entities/mileage';
import { MileageForm, RemoveHistoryRecord } from '@/features/auto-history';

import { HistoryAuto, HistoryPagination, formatDate, formatMileage } from './history-parts';
import styles from './history.module.css';

type MileageScreenProps = {
  auto: OwnedAuto;
  periods: OwnedAuto[];
  readings: MileageReading[];
  page: number;
  hasNext: boolean;
};

function ReadingRow({ reading, auto }: { reading: MileageReading; auto: OwnedAuto }) {
  const href = reading.eventId ? eventUrl(auto.id, auto.ownershipId, '/' + reading.eventId)
    : reading.source === 'manual' && auto.status === 'active'
      ? mileageUrl(auto.id, auto.ownershipId) + '&edit=' + reading.id
      : undefined;
  const details = <>
    <span className={styles.icon}><Gauge size={20} aria-hidden="true" /></span>
    <span className={styles.rowBody}>
      <strong>{formatMileage(reading.mileage)}</strong>
      <span className={styles.muted}><time dateTime={reading.recordedAt}>{formatDate(reading.recordedAt)}</time>
        {' · ' + mileageSources[reading.source]}
        {reading.recordedAt < auto.startedAt && ' · До начала владения'}
      </span>
      {reading.lowerThanPrevious && <span className={styles.warningText}>
        <AlertTriangle size={15} aria-hidden="true" /> Меньше предыдущего показания
      </span>}
      {reading.note && <span className={styles.preline}>{reading.note}</span>}
    </span>
  </>;
  return <li>{href ? <Link className={styles.row} href={href}>
    {details}<ChevronRight size={17} className={styles.muted} aria-hidden="true" />
  </Link> : <div className={styles.row}>{details}</div>}</li>;
}

export function MileageScreen({ auto, periods, readings, page, hasNext }: MileageScreenProps) {
  const url = mileageUrl(auto.id, auto.ownershipId);
  return <div className={styles.screen}>
    <div className={styles.toolbar}>
      <HistoryAuto auto={auto} periods={periods} mode="mileage" />
      {auto.status === 'active' && <Link className={styles.primary} href={url + '&new=1'}>
        <Plus size={19} aria-hidden="true" /> Добавить показание
      </Link>}
    </div>
    <section className={styles.panel}>
      <h2 className={styles.withIcon}><Gauge size={21} aria-hidden="true" /> Последнее показание</h2>
      {auto.currentMileage ? <>
        <strong className={styles.odometer}>{formatMileage(auto.currentMileage.mileage)}</strong>
        <p className={styles.muted}>{formatDate(auto.currentMileage.recordedAt)} · {mileageSources[auto.currentMileage.source]}</p>
      </> : <p className={styles.muted}>Недостаточно данных</p>}
    </section>
    <section className={styles.group}>
      <h2>История одометра</h2>
      {readings.length ? <ul className={styles.rows}>
        {readings.map((reading) => <ReadingRow key={reading.id} reading={reading} auto={auto} />)}
      </ul> : <div className={styles.panel}>
        <p className={styles.muted}>{page === 1 ? 'Показаний пока нет.' : 'На этой странице нет показаний.'}</p>
      </div>}
    </section>
    <HistoryPagination page={page} hasNext={hasNext} href={(value) => url + (value > 1 ? '&page=' + value : '')} />
  </div>;
}

export function MileageEditor({ auto, today, record }: { auto: OwnedAuto; today: string; record?: MileageReading }) {
  return <div className={styles.screen}>
    <MileageForm key={record ? record.id + ':' + record.version : auto.ownershipId} autoId={auto.id}
      ownershipId={auto.ownershipId} startedAt={auto.startedAt} today={today} record={record} />
    {record && <RemoveHistoryRecord apiUrl={`/api/autos/${auto.id}/mileage/${record.id}?ownershipId=${auto.ownershipId}`}
      returnUrl={mileageUrl(auto.id, auto.ownershipId)} version={record.version} kind="mileage" />}
  </div>;
}

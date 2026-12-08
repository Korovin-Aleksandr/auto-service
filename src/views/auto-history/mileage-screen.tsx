import type { OwnedAuto } from '@/entities/auto';
import type { MileageReading } from '@/entities/mileage';
import { MileageForm, RemoveHistoryRecord } from '@/features/auto-history';
import styles from './history.module.css';

export function MileageEditor({ auto, today, returnUrl, record }: { auto: OwnedAuto; today: string; returnUrl: string; record?: MileageReading }) {
  return <div className={styles.screen}>
    <MileageForm key={record ? record.id + ':' + record.version : auto.ownershipId} autoId={auto.id}
      ownershipId={auto.ownershipId} startedAt={auto.startedAt} today={today} returnUrl={returnUrl} record={record} />
    {record && <RemoveHistoryRecord apiUrl={`/api/autos/${auto.id}/mileage/${record.id}?ownershipId=${auto.ownershipId}`}
      returnUrl={returnUrl} version={record.version} kind="mileage" />}
  </div>;
}

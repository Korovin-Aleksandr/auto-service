'use client';

import { Paperclip } from 'lucide-react';

import type { AttachmentDto } from '@/entities/attachment';
import { attachmentQuotas } from '@/entities/attachment';
import type { OwnedAuto } from '@/entities/auto';
import type { FuelRecordDto } from '@/entities/fuel';
import { StagedAttachmentsField, useStagedAttachments } from '@/features/attachments';
import { FuelForm } from '@/features/fuel';

import styles from './fuel.module.css';

type FuelEditorFormProps = {
  auto: OwnedAuto;
  record: FuelRecordDto;
  attachments: AttachmentDto[];
  historyApi: string;
  detailUrl: string;
  today: string;
  initialTime: string;
  showGasolineGrades: boolean;
};

export function FuelEditorForm({
  auto, record, attachments, historyApi, detailUrl, today, initialTime, showGasolineGrades,
}: FuelEditorFormProps) {
  const staged = useStagedAttachments({
    autoId: auto.id,
    ownershipId: auto.ownershipId,
    link: { fuelRecordId: record.id },
    quota: attachmentQuotas.fuelRecord,
    initial: attachments,
  });

  return (
    <FuelForm
      key={`${record.id}:${record.version}`}
      historyApi={historyApi}
      detailUrl={detailUrl}
      showGasolineGrades={showGasolineGrades}
      today={today}
      startedAt={auto.startedAt}
      initialTime={initialTime}
      record={record}
      extraSection={
        <section className={styles.panel}>
          <h2><Paperclip size={17} aria-hidden="true" /> Фото заправки</h2>
          <StagedAttachmentsField
            autoId={auto.id}
            ownershipId={auto.ownershipId}
            quota={attachmentQuotas.fuelRecord}
            types={['receipt', 'other']}
            controller={staged}
          />
        </section>
      }
      hasExtraChanges={staged.hasChanges}
      onSaveExtra={staged.commit}
    />
  );
}

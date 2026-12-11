'use client';

import { Paperclip } from 'lucide-react';

import type { AttachmentDto } from '@/entities/attachment';
import { attachmentQuotas } from '@/entities/attachment';
import type { OwnedAuto } from '@/entities/auto';
import type { EventDetails } from '@/entities/auto-event';
import { StagedAttachmentsField, useStagedAttachments } from '@/features/attachments';
import { EventForm } from '@/features/auto-history';

import styles from './history.module.css';

type EventEditorFormProps = {
  auto: OwnedAuto;
  event: EventDetails;
  attachments: AttachmentDto[];
  today: string;
  returnTo?: string;
};

const eventAttachmentTypes = ['work_photo', 'part_photo', 'receipt', 'work_order', 'diagnostics', 'other'] as const;

export function EventEditorForm({ auto, event, attachments, today, returnTo }: EventEditorFormProps) {
  const staged = useStagedAttachments({
    autoId: auto.id,
    ownershipId: auto.ownershipId,
    link: { eventId: event.id },
    quota: attachmentQuotas.event,
    initial: attachments,
  });

  return (
    <EventForm
      key={event.version}
      autoId={auto.id}
      ownershipId={auto.ownershipId}
      startedAt={auto.startedAt}
      today={today}
      event={event}
      returnTo={returnTo}
      extraSection={
        <section className={styles.panel}>
          <h2 className={styles.withIcon}><Paperclip size={19} aria-hidden="true" /> Фото и документы</h2>
          <StagedAttachmentsField
            autoId={auto.id}
            ownershipId={auto.ownershipId}
            quota={attachmentQuotas.event}
            types={[...eventAttachmentTypes]}
            controller={staged}
          />
        </section>
      }
      hasExtraChanges={staged.hasChanges}
      onSaveExtra={staged.commit}
    />
  );
}

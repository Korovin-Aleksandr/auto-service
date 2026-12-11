'use client';

import type { AttachmentDto } from '@/entities/attachment';
import { attachmentQuotas } from '@/entities/attachment';
import type { OwnedAuto } from '@/entities/auto';
import type { ExpenseDto } from '@/entities/expense';
import { StagedAttachmentsField, useStagedAttachments } from '@/features/attachments';
import { ExpenseForm } from '@/features/expenses';

import styles from './expenses.module.css';

type ExpenseEditorFormProps = {
  auto: OwnedAuto;
  record: ExpenseDto;
  attachments: AttachmentDto[];
  apiUrl: string;
  successUrl: string;
  today: string;
};

export function ExpenseEditorForm({ auto, record, attachments, apiUrl, successUrl, today }: ExpenseEditorFormProps) {
  const staged = useStagedAttachments({
    autoId: auto.id,
    ownershipId: auto.ownershipId,
    link: { expenseId: record.id },
    quota: attachmentQuotas.expense,
    initial: attachments,
  });

  return (
    <ExpenseForm
      key={`${record.id}:${record.version}`}
      apiUrl={apiUrl}
      successUrl={successUrl}
      today={today}
      startedAt={auto.startedAt}
      record={record}
      extraSection={
        <section className={styles.details}>
          <h2>Фото и чеки</h2>
          <StagedAttachmentsField
            autoId={auto.id}
            ownershipId={auto.ownershipId}
            quota={attachmentQuotas.expense}
            types={['receipt', 'work_order', 'diagnostics', 'other']}
            controller={staged}
          />
        </section>
      }
      hasExtraChanges={staged.hasChanges}
      onSaveExtra={staged.commit}
    />
  );
}

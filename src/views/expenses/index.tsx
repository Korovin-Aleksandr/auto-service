import type { AttachmentDto } from '@/entities/attachment';
import type { OwnedAuto } from '@/entities/auto';
import { expenseCategoryNames, expensesUrl, type ExpenseCategoryId, type ExpenseDto } from '@/entities/expense';
import { AttachmentList } from '@/features/attachments';
import { RemoveHistoryRecord } from '@/features/auto-history';
import { ExpenseForm } from '@/features/expenses';
import { formatCalendarDate } from '@/shared/lib/calendar-date';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { HistoryAuto } from '@/widgets/history-navigation';

import { ExpenseEditorForm } from './expense-editor-form';
import styles from './expenses.module.css';

type ExpenseEditorProps = {
  auto: OwnedAuto;
  today: string;
  returnUrl: string;
  initialCategory?: ExpenseCategoryId;
  record?: ExpenseDto;
  attachments?: AttachmentDto[];
};

export function ExpenseEditor({ auto, today, record, initialCategory, returnUrl, attachments }: ExpenseEditorProps) {
  const base = `/api/autos/${auto.id}/expenses`;
  const apiUrl = `${base}${record ? '/' + record.id : ''}?ownershipId=${auto.ownershipId}`;
  return <div className={styles.screen}>
    <HistoryAuto auto={auto} periods={[]} href={expensesUrl} />
    {record
      ? <ExpenseEditorForm auto={auto} record={record} attachments={attachments ?? []}
        apiUrl={apiUrl} successUrl={returnUrl} today={today} />
      : <ExpenseForm key={auto.ownershipId} apiUrl={apiUrl}
        successUrl={returnUrl} today={today} startedAt={auto.startedAt} initialCategory={initialCategory} />}
    {record && <RemoveHistoryRecord apiUrl={apiUrl} returnUrl={returnUrl} version={record.version} kind="expense" />}
  </div>;
}

export function ExpenseDetails({ auto, record, attachments }: {
  auto: OwnedAuto; record: ExpenseDto; attachments: AttachmentDto[];
}) {
  return <section className={styles.details}>
    <HistoryAuto auto={auto} periods={[]} href={expensesUrl} />
    <h2>{record.title}</h2>
    <dl>
      <dt>Сумма</dt><dd>{formatRubles(record.amount)}</dd>
      <dt>Дата</dt><dd>
        {auto.hasCoauthors && record.authorName ? record.authorName + ' · ' : ''}
        <time dateTime={record.expenseDate}>{formatCalendarDate(record.expenseDate)}</time>
      </dd>
      <dt>Категория</dt><dd>{expenseCategoryNames[record.categoryId]}</dd>
    </dl>
    {record.description && <p>{record.description}</p>}
    {!!attachments.length && <>
      <h2>Фото и чеки</h2>
      <AttachmentList autoId={auto.id} ownershipId={auto.ownershipId} items={attachments} />
    </>}
  </section>;
}

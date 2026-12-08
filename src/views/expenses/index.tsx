import type { OwnedAuto } from '@/entities/auto';
import { expenseCategoryNames, expensesUrl, type ExpenseCategoryId, type ExpenseDto } from '@/entities/expense';
import { RemoveHistoryRecord } from '@/features/auto-history';
import { ExpenseForm } from '@/features/expenses';
import { formatCalendarDate } from '@/shared/lib/calendar-date';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { HistoryAuto } from '@/widgets/history-navigation';

import styles from './expenses.module.css';

type ExpenseEditorProps = {
  auto: OwnedAuto;
  today: string;
  returnUrl: string;
  initialCategory?: ExpenseCategoryId;
  record?: ExpenseDto;
};

export function ExpenseEditor({ auto, today, record, initialCategory, returnUrl }: ExpenseEditorProps) {
  const base = `/api/autos/${auto.id}/expenses`;
  const apiUrl = `${base}${record ? '/' + record.id : ''}?ownershipId=${auto.ownershipId}`;
  return <div className={styles.screen}>
    <HistoryAuto auto={auto} periods={[]} href={expensesUrl} />
    <ExpenseForm key={record ? `${record.id}:${record.version}` : auto.ownershipId} apiUrl={apiUrl}
      successUrl={returnUrl} today={today} initialCategory={initialCategory} record={record} />
    {record && <RemoveHistoryRecord apiUrl={apiUrl} returnUrl={returnUrl} version={record.version} kind="expense" />}
  </div>;
}

export function ExpenseDetails({ auto, record }: { auto: OwnedAuto; record: ExpenseDto }) {
  return <section className={styles.details}>
    <HistoryAuto auto={auto} periods={[]} href={expensesUrl} />
    <h2>{record.title}</h2>
    <dl>
      <dt>Сумма</dt><dd>{formatRubles(record.amount)}</dd>
      <dt>Дата</dt><dd><time dateTime={record.expenseDate}>{formatCalendarDate(record.expenseDate)}</time></dd>
      <dt>Категория</dt><dd>{expenseCategoryNames[record.categoryId]}</dd>
    </dl>
    {record.description && <p>{record.description}</p>}
  </section>;
}

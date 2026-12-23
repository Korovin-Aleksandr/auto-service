import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { analyticsPeriodSchema, statisticsUrl } from '@/entities/analytics';
import { autoIdSchema } from '@/entities/auto';
import { expenseFiltersSchema } from '@/entities/expense';
import { listAttachments } from '@/server/attachments/service';
import { readManualExpense } from '@/server/expenses/expenses';
import { garageToday } from '@/server/garage/autos';
import { localHref } from '@/shared/lib/local-href';
import { PageLoader } from '@/shared/ui/page-loader';
import { ExpenseDetails, ExpenseEditor } from '@/views/expenses';

import { historyNotFound, loadHistoryAuto } from '../history-access';

async function ExpensesContent({ params, searchParams }: PageProps<'/garage/[autoId]/expenses'>) {
  const [{ autoId }, search] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, search.ownershipId);
  const defaultPeriod = item.status === 'ended' ? 'all' : 'month';
  const period = analyticsPeriodSchema.safeParse(search.period ?? defaultPeriod).data ?? defaultPeriod;
  const filters = expenseFiltersSchema.safeParse({
    category: search.category || undefined, from: search.from || undefined, to: search.to || undefined, page: search.page || undefined,
  }).data;
  const statistics = statisticsUrl(item.id, item.ownershipId, {
    tab: 'expenses', period, from: filters?.from, to: filters?.to, category: filters?.category,
    page: filters && filters.page > 1 ? filters.page : undefined,
  });

  if (search.edit !== undefined) {
    const id = autoIdSchema.safeParse(search.edit);
    if (!id.success) notFound();
    const [record, attachments] = await Promise.all([
      readManualExpense(scope, id.data).catch(historyNotFound),
      listAttachments(scope, { expenseId: id.data }),
    ]);
    if (item.status === 'ended' || record.canEdit === false) {
      return <ExpenseDetails auto={item} record={record} attachments={attachments} />;
    }
    return <ExpenseEditor auto={item} today={garageToday()} returnUrl={localHref(search.returnTo) ?? statistics}
      record={record} attachments={attachments} />;
  }
  if (search.new === '1' && item.status === 'active') {
    return <ExpenseEditor auto={item} today={garageToday()} returnUrl={localHref(search.returnTo) ?? statistics}
      initialCategory={filters?.category} />;
  }
  return redirect(statistics);
}

export default function ExpensesPage(props: PageProps<'/garage/[autoId]/expenses'>) {
  return <Suspense fallback={<PageLoader label="Загрузка расхода…" />}><ExpensesContent {...props} /></Suspense>;
}

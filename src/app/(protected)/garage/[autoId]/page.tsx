import { Suspense } from 'react';

import { monthlyWorkExpenses } from '@/server/expenses/event-expense';
import { garageToday } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';
import { AutoScreen } from '@/views/garage';

import { loadHistoryAuto } from './history-access';

async function AutoContent({ params, searchParams }: PageProps<'/garage/[autoId]'>) {
  const [{ autoId }, { ownershipId }] = await Promise.all([params, searchParams]);
  const { item, scope } = await loadHistoryAuto(autoId, ownershipId);
  const today = garageToday();
  const monthlyExpenses = await monthlyWorkExpenses(scope, today);
  return <AutoScreen {...{ item, today, monthlyExpenses }} />;
}

export default function AutoPage(props: PageProps<'/garage/[autoId]'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка автомобиля…" />}>
      <AutoContent {...props} />
    </Suspense>
  );
}

import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { statisticsUrl } from '@/entities/analytics';
import { garageActor } from '@/server/garage/access';
import { listActiveAutoTargets } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';

async function StatisticsLanding() {
  const actor = await garageActor();
  const [auto] = await listActiveAutoTargets(actor.id);
  return redirect(auto ? statisticsUrl(auto.id, auto.ownershipId) : '/garage');
}

export default function StatisticsLandingPage() {
  return <Suspense fallback={<PageLoader label="Загрузка статистики…" />}><StatisticsLanding /></Suspense>;
}

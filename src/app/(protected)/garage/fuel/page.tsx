import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { statisticsUrl } from '@/entities/analytics';
import { garageActor } from '@/server/garage/access';
import { listActiveAutoTargets } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';

async function FuelLanding() {
  const actor = await garageActor();
  const [auto] = await listActiveAutoTargets(actor.id);
  return redirect(auto ? statisticsUrl(auto.id, auto.ownershipId, { tab: 'fuel', period: 'all' }) : '/garage');
}

export default function FuelLandingPage() {
  return <Suspense fallback={<PageLoader label="Загрузка заправок…" />}><FuelLanding /></Suspense>;
}

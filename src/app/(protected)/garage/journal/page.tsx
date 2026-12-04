import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { eventUrl } from '@/entities/auto-event';
import { garageActor } from '@/server/garage/access';
import { listAutos } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';

async function JournalLanding() {
  const actor = await garageActor();
  const autos = await listAutos(actor.id);
  const selected = autos.find((auto) => auto.status === 'active') ?? autos[0];
  return redirect(selected ? eventUrl(selected.id, selected.ownershipId) : '/garage');
}

export default function JournalLandingPage() {
  return <Suspense fallback={<PageLoader label="Загрузка журнала…" />}><JournalLanding /></Suspense>;
}

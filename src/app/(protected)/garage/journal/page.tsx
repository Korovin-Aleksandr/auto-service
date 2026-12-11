import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { eventUrl } from '@/entities/auto-event';
import { garageActor } from '@/server/garage/access';
import { listActiveAutoTargets, listAutos } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';

async function JournalLanding() {
  const actor = await garageActor();
  const [active] = await listActiveAutoTargets(actor.id);
  if (active) return redirect(eventUrl(active.id, active.ownershipId));
  const [archived] = await listAutos(actor.id);
  return redirect(archived ? eventUrl(archived.id, archived.ownershipId) : '/garage');
}

export default function JournalLandingPage() {
  return <Suspense fallback={<PageLoader label="Загрузка журнала…" />}><JournalLanding /></Suspense>;
}

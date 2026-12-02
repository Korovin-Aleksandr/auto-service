import { Suspense } from 'react';

import { garageActor } from '@/server/garage/access';
import { listAutos } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';
import { GarageScreen } from '@/views/garage';

async function GarageContent() {
  const actor = await garageActor();
  return <GarageScreen items={await listAutos(actor.id)} />;
}

export default function GaragePage() {
  return (
    <Suspense fallback={<PageLoader label="Загрузка гаража…" />}>
      <GarageContent />
    </Suspense>
  );
}

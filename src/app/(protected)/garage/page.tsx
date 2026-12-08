import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { autoUrl } from '@/entities/auto';
import { garageActor } from '@/server/garage/access';
import { listActiveAutoTargets, listGarageAutos } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';
import { GarageScreen } from '@/views/garage';

async function GarageContent({ searchParams }: PageProps<'/garage'>) {
  const [actor, search] = await Promise.all([garageActor(), searchParams]);
  if (search.list !== '1') {
    const autos = await listActiveAutoTargets(actor.id);
    const primary = autos.find((auto) => auto.isPrimary);
    if (primary) redirect(autoUrl(primary.id, primary.ownershipId));
  }
  return <GarageScreen items={await listGarageAutos(actor.id)} />;
}

export default function GaragePage(props: PageProps<'/garage'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка гаража…" />}>
      <GarageContent {...props} />
    </Suspense>
  );
}

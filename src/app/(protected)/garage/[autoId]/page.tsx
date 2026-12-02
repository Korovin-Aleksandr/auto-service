import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { autoIdSchema } from '@/entities/auto';
import { GarageError, garageActor } from '@/server/garage/access';
import { listOwnerships } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';
import { AutoScreen } from '@/views/garage';

async function AutoContent({ params, searchParams }: PageProps<'/garage/[autoId]'>) {
  const actor = await garageActor();
  const [{ autoId }, { ownershipId }] = await Promise.all([params, searchParams]);
  const id = autoIdSchema.safeParse(autoId);
  if (!id.success) notFound();
  const periodId = ownershipId === undefined ? undefined : autoIdSchema.safeParse(ownershipId);
  if (periodId && !periodId.success) notFound();
  const periods = await listOwnerships(actor.id, id.data).catch((error: unknown) => {
    if (error instanceof GarageError && error.status === 404) notFound();
    throw error;
  });
  const item = periodId === undefined
    ? periods.find((period) => period.status === 'active') ?? periods[0]
    : periods.find((period) => period.ownershipId === periodId.data);
  if (!item) notFound();
  return <AutoScreen item={item} periods={periods} />;
}

export default function AutoPage(props: PageProps<'/garage/[autoId]'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка автомобиля…" />}>
      <AutoContent {...props} />
    </Suspense>
  );
}

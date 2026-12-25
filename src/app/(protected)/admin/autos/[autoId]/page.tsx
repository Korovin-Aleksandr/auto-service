import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { autoIdSchema } from '@/entities/admin';
import {
  getAdminAutoDetail, getAdminAutoRecords, listAdminUserOptions,
} from '@/server/admin';
import { GarageError, garageActor } from '@/server/garage/access';
import { garageToday } from '@/server/garage/autos';
import { listBrands, listModels } from '@/server/garage/catalog';
import { PageLoader } from '@/shared/ui/page-loader';
import { AdminAutoWorkspace } from '@/views/admin';

async function AdminAutoContent({ params }: PageProps<'/admin/autos/[autoId]'>) {
  const actor = await garageActor();
  if (actor.role !== 'admin') notFound();

  const { autoId: rawAutoId } = await params;
  const parsed = autoIdSchema.safeParse(rawAutoId);
  if (!parsed.success) notFound();

  let autoDetail;
  try {
    autoDetail = await getAdminAutoDetail(parsed.data);
  } catch (error) {
    if (error instanceof GarageError && error.status === 404) notFound();
    throw error;
  }

  const [records, brands, models, rawUsers] = await Promise.all([
    getAdminAutoRecords(parsed.data),
    listBrands(),
    listModels(),
    listAdminUserOptions(),
  ]);

  const users = rawUsers.map((item) => ({
    id: item.id,
    name: item.name,
    email: item.email,
    frozenAt: item.frozenAt ? item.frozenAt.toISOString() : null,
  }));

  return (
    <AdminAutoWorkspace
      initialAuto={autoDetail}
      initialRecords={records}
      brands={brands}
      models={models}
      users={users}
      today={garageToday()}
    />
  );
}

export default function AdminAutoPage(props: PageProps<'/admin/autos/[autoId]'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка карточки автомобиля…" />}>
      <AdminAutoContent {...props} />
    </Suspense>
  );
}

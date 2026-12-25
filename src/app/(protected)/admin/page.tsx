import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import {
  getAdminStats, listAdminAuditLogs, listAdminAutos, listAdminUserOptions, listAdminUsers,
} from '@/server/admin';
import { garageActor } from '@/server/garage/access';
import { garageToday } from '@/server/garage/autos';
import { listBrands, listModels } from '@/server/garage/catalog';
import { PageLoader } from '@/shared/ui/page-loader';
import { AdminPanel } from '@/views/admin';

async function AdminContent() {
  const actor = await garageActor();
  if (actor.role !== 'admin') notFound();

  const [stats, users, rawUserOptions, autos, brands, models, audit] = await Promise.all([
    getAdminStats(),
    listAdminUsers({ page: 1 }),
    listAdminUserOptions(),
    listAdminAutos({ page: 1 }),
    listBrands(),
    listModels(),
    listAdminAuditLogs({ page: 1 }),
  ]);

  const userOptions = rawUserOptions.map((item) => ({
    id: item.id,
    name: item.name,
    email: item.email,
    frozenAt: item.frozenAt ? item.frozenAt.toISOString() : null,
  }));

  return (
    <AdminPanel
      currentAdminId={actor.id}
      today={garageToday()}
      initialStats={stats}
      initialUsers={users}
      userOptions={userOptions}
      initialAutos={autos}
      brands={brands}
      models={models}
      initialAudit={audit}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<PageLoader label="Загрузка админ-панели…" />}>
      <AdminContent />
    </Suspense>
  );
}

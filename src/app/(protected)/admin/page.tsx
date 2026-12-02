import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { garageActor } from '@/server/garage/access';
import { listBrands, listModels } from '@/server/garage/catalog';
import { PageLoader } from '@/shared/ui/page-loader';
import { CatalogManager } from '@/views/garage';

async function AdminContent() {
  const actor = await garageActor();
  if (actor.role !== 'admin') notFound();
  const [brands, models] = await Promise.all([listBrands(), listModels()]);
  return <CatalogManager brands={brands} models={models} />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<PageLoader label="Загрузка справочника…" />}>
      <AdminContent />
    </Suspense>
  );
}

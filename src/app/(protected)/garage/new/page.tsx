import { Suspense } from 'react';

import { garageActor, getSupportEmail } from '@/server/garage/access';
import { garageToday } from '@/server/garage/autos';
import { listBrands, listModels } from '@/server/garage/catalog';
import { PageLoader } from '@/shared/ui/page-loader';
import { AutoEditor } from '@/views/garage';

async function NewAutoContent() {
  await garageActor();
  const [brands, models] = await Promise.all([listBrands(), listModels()]);
  return <AutoEditor brands={brands} models={models} today={garageToday()} supportEmail={getSupportEmail()} />;
}

export default function NewAutoPage() {
  return (
    <Suspense fallback={<PageLoader label="Загрузка формы…" />}>
      <NewAutoContent />
    </Suspense>
  );
}

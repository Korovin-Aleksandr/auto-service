import { Suspense } from 'react';
import { z } from 'zod';

import { garageActor } from '@/server/garage/access';
import { garageToday } from '@/server/garage/autos';
import { listBrands, listModels } from '@/server/garage/catalog';
import { PageLoader } from '@/shared/ui/page-loader';
import { AutoEditor } from '@/views/garage';

async function NewAutoContent() {
  await garageActor();
  const [brands, models] = await Promise.all([listBrands(), listModels()]);
  const supportEmail = z.email().safeParse(process.env.SUPPORT_EMAIL?.trim()).data;
  return <AutoEditor brands={brands} models={models} today={garageToday()} supportEmail={supportEmail} />;
}

export default function NewAutoPage() {
  return (
    <Suspense fallback={<PageLoader label="Загрузка формы…" />}>
      <NewAutoContent />
    </Suspense>
  );
}

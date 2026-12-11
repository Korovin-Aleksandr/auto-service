import { Suspense } from 'react';

import { readInitialUserSessions } from '@/server/auth/sessions';
import { garageActor } from '@/server/garage/access';
import { PageLoader } from '@/shared/ui/page-loader';
import { AccountScreen } from '@/views/profile';

async function AccountContent() {
  await garageActor();
  const initialSessions = await readInitialUserSessions();
  return <AccountScreen initialSessions={initialSessions} />;
}

export default function AccountSettingsPage() {
  return (
    <Suspense fallback={<PageLoader label="Загрузка настроек аккаунта…" />}>
      <AccountContent />
    </Suspense>
  );
}

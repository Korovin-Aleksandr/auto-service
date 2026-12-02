import { Suspense } from 'react';

import { garageActor } from '@/server/garage/access';
import { getProfile } from '@/server/garage/profile';
import { PageLoader } from '@/shared/ui/page-loader';
import { SignOut } from '@/views/auth';
import { ProfileScreen } from '@/views/garage';

async function ProfileContent() {
  const actor = await garageActor();
  return <ProfileScreen profile={await getProfile(actor)} admin={actor.role === 'admin'} signOut={<SignOut />} />;
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageLoader label="Загрузка профиля…" />}>
      <ProfileContent />
    </Suspense>
  );
}

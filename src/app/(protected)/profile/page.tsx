import { Suspense } from 'react';

import { autoUrl } from '@/entities/auto';
import { SignOut } from '@/features/auth';
import { getUserGamificationSummary } from '@/server/gamification';
import { garageActor } from '@/server/garage/access';
import { listActiveAutoTargets } from '@/server/garage/autos';
import { getProfile } from '@/server/garage/profile';
import { PageLoader } from '@/shared/ui/page-loader';
import { ProfileScreen } from '@/views/profile';

async function ProfileContent() {
  const actor = await garageActor();
  const [profile, gamification, activeAutos] = await Promise.all([
    getProfile(actor),
    getUserGamificationSummary(actor.id),
    listActiveAutoTargets(actor.id),
  ]);
  const primary = activeAutos[0];
  const achievementsHref = primary
    ? `${autoUrl(primary.id, primary.ownershipId, '/achievements')}&tab=user`
    : undefined;
  return (
    <ProfileScreen
      profile={profile}
      gamification={gamification}
      achievementsHref={achievementsHref}
      admin={actor.role === 'admin'}
      signOut={<SignOut />}
    />
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageLoader label="Загрузка профиля…" />}>
      <ProfileContent />
    </Suspense>
  );
}

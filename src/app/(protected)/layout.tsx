import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { AchievementToastHost } from '@/features/gamification';
import { getAuthSession } from '@/server/auth';
import { listActiveAutoTargets } from '@/server/garage/autos';
import { PrivateHeader, PrivateShellFrame, PrivateTabs } from '@/widgets/private-shell';

async function loadChromeAutos() {
  const session = await getAuthSession();
  if (!session?.user.emailVerified) redirect('/login');
  if (session.user.frozenAt) redirect('/login?error=frozen');
  return listActiveAutoTargets(session.user.id);
}

async function ProtectedHeader() {
  const activeAutos = await loadChromeAutos();
  return <PrivateHeader activeAutos={activeAutos} />;
}

async function ProtectedTabs() {
  const activeAutos = await loadChromeAutos();
  return <PrivateTabs activeAutos={activeAutos} />;
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <PrivateShellFrame
      header={<Suspense fallback={null}><ProtectedHeader /></Suspense>}
      tabs={<Suspense fallback={null}><ProtectedTabs /></Suspense>}
    >
      {children}
      <AchievementToastHost />
    </PrivateShellFrame>
  );
}

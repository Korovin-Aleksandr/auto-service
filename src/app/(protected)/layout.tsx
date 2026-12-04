import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { getAuthSession } from '@/server/auth';
import { listActiveAutoTargets } from '@/server/garage/autos';
import { PageLoader } from '@/shared/ui/page-loader';
import { PrivateShell } from '@/widgets/private-shell';

async function ProtectedGuard({ children }: { children: ReactNode }) {
  const session = await getAuthSession();
  if (!session?.user.emailVerified) redirect('/login');
  const activeAutos = await listActiveAutoTargets(session.user.id);
  return <PrivateShell activeAutos={activeAutos}>{children}</PrivateShell>;
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}><ProtectedGuard>{children}</ProtectedGuard></Suspense>;
}

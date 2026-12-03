import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { getAuthSession } from '@/server/auth';
import { PageLoader } from '@/shared/ui/page-loader';
import { PrivateShell } from '@/widgets/private-shell';

async function ProtectedGuard({ children }: { children: ReactNode }) {
  const session = await getAuthSession();
  if (!session?.user.emailVerified) redirect('/login');
  return <PrivateShell>{children}</PrivateShell>;
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}><ProtectedGuard>{children}</ProtectedGuard></Suspense>;
}

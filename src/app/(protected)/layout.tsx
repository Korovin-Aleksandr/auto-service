import { Suspense, type ReactNode } from 'react';

import { PageLoader } from '@/shared/ui/page-loader';
import { ProtectedShell } from '@/views/auth';

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}><ProtectedShell>{children}</ProtectedShell></Suspense>;
}

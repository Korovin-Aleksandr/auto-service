import { Suspense, type ReactNode } from 'react';

import { ProtectedShell } from '@/views/auth';

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<p>Загрузка…</p>}><ProtectedShell>{children}</ProtectedShell></Suspense>;
}

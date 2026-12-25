import { Suspense } from 'react';

import { PageLoader } from '@/shared/ui/page-loader';
import { LoginScreen } from '@/views/auth';

async function Login({ searchParams }: PageProps<'/login'>) {
  const { error } = await searchParams;
  return <LoginScreen frozen={error === 'frozen'} />;
}

export default function LoginPage(props: PageProps<'/login'>) {
  return <Suspense fallback={<PageLoader />}><Login {...props} /></Suspense>;
}

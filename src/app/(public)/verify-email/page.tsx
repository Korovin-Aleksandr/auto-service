import { Suspense } from 'react';

import { PageLoader } from '@/shared/ui/page-loader';
import { EmailLinkUnavailableScreen, VerifyEmailScreen } from '@/views/auth';

async function VerifyEmail({ searchParams }: PageProps<'/verify-email'>) {
  const { status, error } = await searchParams;
  if (error === 'TEMPORARY_ERROR') return <EmailLinkUnavailableScreen title="Подтверждение почты" />;
  return <VerifyEmailScreen verified={!error && status === 'verified'} invalid={Boolean(error)} />;
}

export default function VerifyEmailPage(props: PageProps<'/verify-email'>) {
  return <Suspense fallback={<PageLoader />}><VerifyEmail {...props} /></Suspense>;
}

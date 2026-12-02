import { Suspense } from 'react';

import { EmailLinkUnavailableScreen, ResetPasswordScreen } from '@/views/auth';

async function ResetPassword({ searchParams }: PageProps<'/reset-password'>) {
  const { token, error } = await searchParams;
  if (error === 'TEMPORARY_ERROR') return <EmailLinkUnavailableScreen title="Новый пароль" />;
  return <ResetPasswordScreen token={!error && typeof token === 'string' ? token : undefined} />;
}

export default function ResetPasswordPage(props: PageProps<'/reset-password'>) {
  return <Suspense fallback={<p>Загрузка…</p>}><ResetPassword {...props} /></Suspense>;
}

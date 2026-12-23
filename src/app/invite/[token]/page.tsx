import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { autoUrl } from '@/entities/auto';
import { getAuthSession } from '@/server/auth';
import { previewInvite, resolveExistingInviteAuto } from '@/server/garage/coauthors';
import { PageLoader } from '@/shared/ui/page-loader';
import { InviteScreen } from '@/views/invite';

async function InviteContent({ params }: PageProps<'/invite/[token]'>) {
  const { token } = await params;
  const session = await getAuthSession();
  const isAuthenticated = Boolean(session?.user.emailVerified);

  if (isAuthenticated && session?.user.id) {
    const existing = await resolveExistingInviteAuto(session.user.id, token);
    if (existing) {
      redirect(autoUrl(existing.autoId, existing.ownershipId));
    }
  }

  const preview = await previewInvite(token);
  return <InviteScreen token={token} preview={preview} isAuthenticated={isAuthenticated} />;
}

export default function InvitePage(props: PageProps<'/invite/[token]'>) {
  return (
    <Suspense fallback={<PageLoader label="Проверка приглашения…" />}>
      <InviteContent {...props} />
    </Suspense>
  );
}

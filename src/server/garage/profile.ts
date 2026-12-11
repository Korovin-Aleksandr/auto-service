import 'server-only';

import { and, count, eq } from 'drizzle-orm';

import type { ProfileDto } from '@/entities/profile';
import { getDb } from '@/server/db';
import { attachment, autoOwnership } from '@/server/db/schema';

import type { GarageActor } from './access';

export async function getProfile(actor: GarageActor): Promise<ProfileDto> {
  const db = getDb();
  const [counts, [avatar]] = await Promise.all([
    db.select({ status: autoOwnership.status, total: count() })
      .from(autoOwnership).where(eq(autoOwnership.userId, actor.id)).groupBy(autoOwnership.status),
    db.select({ id: attachment.id }).from(attachment)
      .where(and(eq(attachment.uploadedBy, actor.id), eq(attachment.type, 'user_avatar'))).limit(1),
  ]);
  return {
    name: actor.name,
    email: actor.email,
    image: actor.image ?? null,
    hasAvatar: avatar !== undefined,
    createdAt: actor.createdAt.toISOString(),
    activeCount: counts.find(({ status }) => status === 'active')?.total ?? 0,
    archiveCount: counts.find(({ status }) => status === 'ended')?.total ?? 0,
  };
}

import 'server-only';

import { and, count, eq } from 'drizzle-orm';

import type { ProfileDto } from '@/entities/profile';
import { getDb } from '@/server/db';
import { attachment, autoAccessMember, autoOwnership } from '@/server/db/schema';

import type { GarageActor } from './access';

export async function getProfile(actor: GarageActor): Promise<ProfileDto> {
  const db = getDb();
  const [counts, [sharedActive], [avatar]] = await Promise.all([
    db.select({ status: autoOwnership.status, total: count() })
      .from(autoOwnership).where(eq(autoOwnership.userId, actor.id)).groupBy(autoOwnership.status),
    db.select({ total: count() })
      .from(autoAccessMember)
      .innerJoin(autoOwnership, eq(autoOwnership.id, autoAccessMember.ownershipId))
      .where(and(
        eq(autoAccessMember.userId, actor.id),
        eq(autoAccessMember.status, 'active'),
        eq(autoOwnership.status, 'active'),
      )),
    db.select({ id: attachment.id }).from(attachment)
      .where(and(eq(attachment.uploadedBy, actor.id), eq(attachment.type, 'user_avatar'))).limit(1),
  ]);
  const ownedActive = counts.find(({ status }) => status === 'active')?.total ?? 0;
  return {
    name: actor.name,
    email: actor.email,
    image: actor.image ?? null,
    hasAvatar: avatar !== undefined,
    createdAt: actor.createdAt.toISOString(),
    activeCount: ownedActive + (sharedActive?.total ?? 0),
    archiveCount: counts.find(({ status }) => status === 'ended')?.total ?? 0,
  };
}

import 'server-only';

import { count, eq } from 'drizzle-orm';

import type { ProfileDto } from '@/entities/profile';
import { getDb } from '@/server/db';
import { autoOwnership } from '@/server/db/schema';

import type { GarageActor } from './access';

export async function getProfile(actor: GarageActor): Promise<ProfileDto> {
  const counts = await getDb().select({ status: autoOwnership.status, total: count() })
    .from(autoOwnership).where(eq(autoOwnership.userId, actor.id)).groupBy(autoOwnership.status);
  return {
    name: actor.name,
    email: actor.email,
    image: actor.image ?? null,
    createdAt: actor.createdAt.toISOString(),
    activeCount: counts.find(({ status }) => status === 'active')?.total ?? 0,
    archiveCount: counts.find(({ status }) => status === 'ended')?.total ?? 0,
  };
}

import 'server-only';

import { createHash, randomBytes } from 'node:crypto';

import { and, desc, eq, gt, isNull } from 'drizzle-orm';

import type { AutoInviteDto, AutoMemberDto, InvitePreviewDto } from '@/entities/auto';
import { getDb } from '@/server/db';
import {
  auto, autoAccessInvite, autoAccessMember, autoBrand, autoModel, autoOwnership, user,
} from '@/server/db/schema';

import { GarageError, inaccessible } from './access';
import { lockActiveOwnerPeriod } from './autos';

const INVITE_TTL_MS = 72 * 60 * 60 * 1000;
const MAX_ACTIVE_INVITES = 10;

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function normalizeToken(token: unknown): string | null {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(trimmed)) return null;
  return trimmed;
}

export async function listAutoCoauthors(ownerUserId: string, autoId: string): Promise<{
  members: AutoMemberDto[];
  invites: AutoInviteDto[];
}> {
  const db = getDb();
  const [period] = await db.select({ id: autoOwnership.id })
    .from(autoOwnership)
    .where(and(
      eq(autoOwnership.userId, ownerUserId),
      eq(autoOwnership.autoId, autoId),
      eq(autoOwnership.status, 'active'),
    ))
    .limit(1);
  if (!period) throw inaccessible();

  const now = new Date();
  const [members, invites] = await Promise.all([
    db.select({
      id: autoAccessMember.id,
      userId: autoAccessMember.userId,
      name: user.name,
      email: user.email,
      joinedAt: autoAccessMember.joinedAt,
    })
      .from(autoAccessMember)
      .innerJoin(user, eq(user.id, autoAccessMember.userId))
      .where(and(eq(autoAccessMember.ownershipId, period.id), eq(autoAccessMember.status, 'active')))
      .orderBy(desc(autoAccessMember.joinedAt)),
    db.select({
      id: autoAccessInvite.id,
      expiresAt: autoAccessInvite.expiresAt,
      createdAt: autoAccessInvite.createdAt,
    })
      .from(autoAccessInvite)
      .where(and(
        eq(autoAccessInvite.ownershipId, period.id),
        isNull(autoAccessInvite.usedAt),
        isNull(autoAccessInvite.revokedAt),
        gt(autoAccessInvite.expiresAt, now),
      ))
      .orderBy(desc(autoAccessInvite.createdAt)),
  ]);

  return {
    members: members.map((row) => ({
      ...row,
      joinedAt: row.joinedAt.toISOString(),
    })),
    invites: invites.map((row) => ({
      id: row.id,
      expiresAt: row.expiresAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function createAutoInvite(ownerUserId: string, autoId: string, origin: string) {
  return getDb().transaction(async (tx) => {
    const period = await lockActiveOwnerPeriod(tx, ownerUserId, autoId);
    const now = new Date();
    const activeInvites = await tx
      .select({ id: autoAccessInvite.id })
      .from(autoAccessInvite)
      .where(and(
        eq(autoAccessInvite.ownershipId, period.id),
        isNull(autoAccessInvite.usedAt),
        isNull(autoAccessInvite.revokedAt),
        gt(autoAccessInvite.expiresAt, now),
      ));
    if (activeInvites.length >= MAX_ACTIVE_INVITES) {
      throw new GarageError(
        409,
        'INVITE_LIMIT',
        `У автомобиля не может быть больше ${MAX_ACTIVE_INVITES} активных ссылок-приглашений. Удалите неиспользованные ссылки.`,
      );
    }

    const token = randomBytes(24).toString('base64url');
    const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);
    const [created] = await tx.insert(autoAccessInvite).values({
      ownershipId: period.id,
      autoId: period.autoId,
      createdByUserId: ownerUserId,
      tokenHash: hashToken(token),
      expiresAt,
    }).returning({ id: autoAccessInvite.id, createdAt: autoAccessInvite.createdAt });

    const cleanOrigin = origin.replace(/\/+$/, '');
    return {
      id: created.id,
      inviteUrl: `${cleanOrigin}/invite/${token}`,
      expiresAt: expiresAt.toISOString(),
      createdAt: created.createdAt.toISOString(),
    };
  });
}

export async function revokeAutoInvite(ownerUserId: string, autoId: string, inviteId: string) {
  await getDb().transaction(async (tx) => {
    const period = await lockActiveOwnerPeriod(tx, ownerUserId, autoId);
    const [updated] = await tx.update(autoAccessInvite)
      .set({ revokedAt: new Date() })
      .where(and(
        eq(autoAccessInvite.id, inviteId),
        eq(autoAccessInvite.ownershipId, period.id),
        isNull(autoAccessInvite.usedAt),
        isNull(autoAccessInvite.revokedAt),
      ))
      .returning({ id: autoAccessInvite.id });
    if (!updated) throw inaccessible();
  });
}

export async function revokeAutoMember(ownerUserId: string, autoId: string, memberId: string) {
  await getDb().transaction(async (tx) => {
    const period = await lockActiveOwnerPeriod(tx, ownerUserId, autoId);
    const [updated] = await tx.update(autoAccessMember)
      .set({ status: 'revoked', isPrimary: false, endedAt: new Date() })
      .where(and(
        eq(autoAccessMember.id, memberId),
        eq(autoAccessMember.ownershipId, period.id),
        eq(autoAccessMember.status, 'active'),
      ))
      .returning({ id: autoAccessMember.id });
    if (!updated) throw inaccessible();
  });
}

export async function leaveSharedAuto(memberUserId: string, autoId: string) {
  await getDb().transaction(async (tx) => {
    const [updated] = await tx.update(autoAccessMember)
      .set({ status: 'left', isPrimary: false, endedAt: new Date() })
      .where(and(
        eq(autoAccessMember.userId, memberUserId),
        eq(autoAccessMember.autoId, autoId),
        eq(autoAccessMember.status, 'active'),
      ))
      .returning({ id: autoAccessMember.id });
    if (!updated) throw inaccessible();
  });
}

export async function resolveExistingInviteAuto(userId: string, rawToken: unknown): Promise<{
  autoId: string;
  ownershipId: string;
} | null> {
  const token = normalizeToken(rawToken);
  if (!token) return null;

  const [row] = await getDb()
    .select({
      autoId: autoOwnership.autoId,
      ownershipId: autoOwnership.id,
      ownerUserId: autoOwnership.userId,
      ownershipStatus: autoOwnership.status,
      usedByUserId: autoAccessInvite.usedByUserId,
    })
    .from(autoAccessInvite)
    .innerJoin(autoOwnership, eq(autoOwnership.id, autoAccessInvite.ownershipId))
    .where(eq(autoAccessInvite.tokenHash, hashToken(token)))
    .limit(1);

  if (!row || row.ownershipStatus !== 'active') return null;
  if (row.ownerUserId === userId || row.usedByUserId === userId) {
    return { autoId: row.autoId, ownershipId: row.ownershipId };
  }

  const [activeMember] = await getDb()
    .select({ id: autoAccessMember.id })
    .from(autoAccessMember)
    .where(and(
      eq(autoAccessMember.ownershipId, row.ownershipId),
      eq(autoAccessMember.userId, userId),
      eq(autoAccessMember.status, 'active'),
    ))
    .limit(1);

  return activeMember ? { autoId: row.autoId, ownershipId: row.ownershipId } : null;
}

export async function previewInvite(rawToken: unknown): Promise<InvitePreviewDto> {
  const token = normalizeToken(rawToken);
  if (!token) return { status: 'not_found' };

  const [row] = await getDb()
    .select({
      expiresAt: autoAccessInvite.expiresAt,
      usedAt: autoAccessInvite.usedAt,
      revokedAt: autoAccessInvite.revokedAt,
      ownershipStatus: autoOwnership.status,
      autoId: auto.id,
      brand: autoBrand.name,
      model: autoModel.name,
      productionYear: auto.productionYear,
      licensePlate: autoOwnership.licensePlate,
      inviterName: user.name,
    })
    .from(autoAccessInvite)
    .innerJoin(autoOwnership, eq(autoOwnership.id, autoAccessInvite.ownershipId))
    .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
    .innerJoin(user, eq(user.id, autoAccessInvite.createdByUserId))
    .where(eq(autoAccessInvite.tokenHash, hashToken(token)))
    .limit(1);

  if (!row) return { status: 'not_found' };
  if (row.revokedAt || row.ownershipStatus !== 'active') return { status: 'revoked' };
  if (row.usedAt) return { status: 'used' };
  if (row.expiresAt <= new Date()) return { status: 'expired' };

  return {
    status: 'valid',
    auto: {
      id: row.autoId,
      brand: row.brand,
      model: row.model,
      productionYear: row.productionYear,
      licensePlate: row.licensePlate,
      inviterName: row.inviterName,
    },
  };
}

export async function acceptInvite(userId: string, rawToken: unknown) {
  const token = normalizeToken(rawToken);
  if (!token) {
    throw new GarageError(404, 'INVITE_NOT_FOUND', 'Ссылка-приглашение не найдена.');
  }

  return getDb().transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(autoAccessInvite)
      .where(eq(autoAccessInvite.tokenHash, hashToken(token)))
      .for('update');
    if (!invite) {
      throw new GarageError(404, 'INVITE_NOT_FOUND', 'Ссылка-приглашение не найдена.');
    }

    const [period] = await tx
      .select({
        id: autoOwnership.id,
        autoId: autoOwnership.autoId,
        ownerUserId: autoOwnership.userId,
        status: autoOwnership.status,
      })
      .from(autoOwnership)
      .where(eq(autoOwnership.id, invite.ownershipId))
      .for('update');

    if (!period || period.status !== 'active' || invite.revokedAt) {
      throw new GarageError(410, 'INVITE_REVOKED', 'Ссылка-приглашение больше не действует.');
    }

    if (period.ownerUserId === userId) {
      throw new GarageError(400, 'CANNOT_INVITE_SELF', 'Вы уже являетесь владельцем этого автомобиля.');
    }

    if (invite.usedAt) {
      if (invite.usedByUserId === userId) {
        return { autoId: period.autoId, ownershipId: period.id, alreadyMember: true };
      }
      throw new GarageError(410, 'INVITE_USED', 'Эта ссылка-приглашение уже использована.');
    }

    if (invite.expiresAt <= new Date()) {
      throw new GarageError(410, 'INVITE_EXPIRED', 'Срок действия ссылки-приглашения истёк. Попросите владельца создать новую.');
    }

    const [existingMember] = await tx
      .select({ id: autoAccessMember.id })
      .from(autoAccessMember)
      .where(and(
        eq(autoAccessMember.ownershipId, period.id),
        eq(autoAccessMember.userId, userId),
        eq(autoAccessMember.status, 'active'),
      ))
      .limit(1);

    const now = new Date();
    if (!existingMember) {
      await tx.insert(autoAccessMember).values({
        ownershipId: period.id,
        autoId: period.autoId,
        userId,
        status: 'active',
        isPrimary: false,
        invitedByUserId: invite.createdByUserId,
        joinedAt: now,
      });
    }

    await tx.update(autoAccessInvite)
      .set({ usedByUserId: userId, usedAt: now })
      .where(eq(autoAccessInvite.id, invite.id));

    return { autoId: period.autoId, ownershipId: period.id, alreadyMember: Boolean(existingMember) };
  });
}

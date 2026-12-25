import 'server-only';

import { generateRandomString, hashPassword } from 'better-auth/crypto';
import { and, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';

import type {
  AdminCreateUser, AdminDeleteResultDto, AdminEditUser, AdminRole, AdminUserDto, AdminUserListResponse,
} from '@/entities/admin';
import { getDb } from '@/server/db';
import {
  account, attachment, autoAccessInvite, autoAccessMember, autoEvent, autoOwnership,
  eventRevision, expense, fuelRecord, mileageRecord, session, user, verification,
} from '@/server/db/schema';
import { GarageError, inaccessible, type GarageActor } from '@/server/garage/access';

import { recordAdminAudit } from './audit';
import { cleanupS3KeysBestEffort, collectAttachmentKeys, deleteAutosInTx } from './cascade';

function pgErrorCode(error: unknown): { code?: string; constraint?: string } {
  const cause = typeof error === 'object' && error !== null && 'cause' in error && error.cause ? error.cause : error;
  if (typeof cause !== 'object' || cause === null) return {};
  return {
    code: typeof (cause as { code?: unknown }).code === 'string' ? (cause as { code: string }).code : undefined,
    constraint: typeof (cause as { constraint?: unknown }).constraint === 'string'
      ? (cause as { constraint: string }).constraint
      : undefined,
  };
}

function mapUserDto(row: {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  emailVerified: boolean;
  frozenAt: Date | null;
  frozenReason: string | null;
  createdAt: Date;
  activeAutosCount: number;
  totalOwnershipsCount: number;
  activeSessionsCount: number;
}): AdminUserDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    emailVerified: row.emailVerified,
    frozenAt: row.frozenAt ? row.frozenAt.toISOString() : null,
    frozenReason: row.frozenReason,
    createdAt: row.createdAt.toISOString(),
    activeAutosCount: row.activeAutosCount,
    totalOwnershipsCount: row.totalOwnershipsCount,
    activeSessionsCount: row.activeSessionsCount,
  };
}

const userSummarySelection = {
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  emailVerified: user.emailVerified,
  frozenAt: user.frozenAt,
  frozenReason: user.frozenReason,
  createdAt: user.createdAt,
  activeAutosCount: sql<number>`(
    select count(*)::int from ${autoOwnership} ao
    where ao.user_id = "user"."id" and ao.status = 'active'
  )`.mapWith(Number),
  totalOwnershipsCount: sql<number>`(
    select count(*)::int from ${autoOwnership} ao
    where ao.user_id = "user"."id"
  )`.mapWith(Number),
  activeSessionsCount: sql<number>`(
    select count(*)::int from ${session} s
    where s.user_id = "user"."id" and s.expires_at > now()
  )`.mapWith(Number),
};

export async function listAdminUsers(options?: {
  search?: string;
  role?: AdminRole;
  status?: 'all' | 'active' | 'frozen';
  page?: number;
  pageSize?: number;
}): Promise<AdminUserListResponse> {
  const pageSize = Math.min(Math.max(options?.pageSize ?? 25, 1), 100);
  const page = Math.max(options?.page ?? 1, 1);
  const offset = (page - 1) * pageSize;
  const search = options?.search?.trim();

  const conditions = [];
  if (search) {
    const pattern = `%${search.replace(/[%_\\]/g, '\\$&')}%`;
    conditions.push(or(ilike(user.name, pattern), ilike(user.email, pattern), eq(user.id, search)));
  }
  if (options?.role) {
    conditions.push(eq(user.role, options.role));
  }
  if (options?.status === 'active') {
    conditions.push(isNull(user.frozenAt));
  } else if (options?.status === 'frozen') {
    conditions.push(isNotNull(user.frozenAt));
  }

  const where = conditions.length ? and(...conditions) : undefined;
  const db = getDb();

  const [[countRow], rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(user).where(where),
    db.select(userSummarySelection)
      .from(user)
      .where(where)
      .orderBy(desc(user.createdAt), desc(user.id))
      .limit(pageSize)
      .offset(offset),
  ]);

  return {
    users: rows.map(mapUserDto),
    total: countRow?.total ?? 0,
    page,
    pageSize,
  };
}

export async function listAdminUserOptions() {
  return getDb()
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      frozenAt: user.frozenAt,
    })
    .from(user)
    .orderBy(desc(user.createdAt))
    .limit(500);
}

export async function getAdminUser(userId: string): Promise<AdminUserDto> {
  const [row] = await getDb()
    .select(userSummarySelection)
    .from(user)
    .where(eq(user.id, userId));
  if (!row) throw inaccessible();
  return mapUserDto(row);
}

export async function createAdminUser(actor: GarageActor, input: AdminCreateUser): Promise<AdminUserDto> {
  const userId = generateRandomString(32);
  const accountId = generateRandomString(32);
  const passwordHash = await hashPassword(input.password);

  try {
    await getDb().transaction(async (tx) => {
      await tx.insert(user).values({
        id: userId,
        name: input.name,
        email: input.email,
        role: input.role,
        emailVerified: input.emailVerified,
      });
      const now = new Date();
      await tx.insert(account).values({
        id: accountId,
        accountId: userId,
        providerId: 'credential',
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
      await recordAdminAudit(tx, actor, {
        action: 'user.create',
        targetType: 'user',
        targetId: userId,
        summary: `Создан пользователь ${input.email} (роль: ${input.role})`,
        details: { email: input.email, role: input.role, emailVerified: input.emailVerified },
      });
    });
  } catch (error) {
    const pg = pgErrorCode(error);
    if (pg.code === '23505') {
      throw new GarageError(409, 'EMAIL_TAKEN', 'Пользователь с таким email уже существует.', {
        email: ['Этот email уже зарегистрирован.'],
      });
    }
    throw error;
  }

  return getAdminUser(userId);
}

export async function updateAdminUser(
  actor: GarageActor,
  userId: string,
  input: AdminEditUser,
): Promise<AdminUserDto> {
  if (userId === actor.id && input.role !== 'admin') {
    throw new GarageError(400, 'SELF_ACTION_FORBIDDEN', 'Нельзя снять роль администратора с собственного аккаунта.', {
      role: ['Нельзя понизить собственный аккаунт.'],
    });
  }

  const passwordHash = input.newPassword ? await hashPassword(input.newPassword) : null;

  try {
    await getDb().transaction(async (tx) => {
      const [existing] = await tx.select().from(user).where(eq(user.id, userId)).for('update');
      if (!existing) throw inaccessible();

      await tx.update(user).set({
        name: input.name,
        email: input.email,
        role: input.role,
        emailVerified: input.emailVerified,
      }).where(eq(user.id, userId));

      if (passwordHash) {
        const [cred] = await tx
          .select({ id: account.id })
          .from(account)
          .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));

        if (cred) {
          await tx.update(account).set({ password: passwordHash }).where(eq(account.id, cred.id));
        } else {
          const now = new Date();
          await tx.insert(account).values({
            id: generateRandomString(32),
            accountId: userId,
            providerId: 'credential',
            userId,
            password: passwordHash,
            createdAt: now,
            updatedAt: now,
          });
        }
        if (userId !== actor.id) {
          await tx.delete(session).where(eq(session.userId, userId));
        }
      }

      await recordAdminAudit(tx, actor, {
        action: 'user.update',
        targetType: 'user',
        targetId: userId,
        summary: `Обновлён профиль ${input.email}${passwordHash ? ' (сменён пароль)' : ''}`,
        details: {
          previousEmail: existing.email,
          email: input.email,
          previousRole: existing.role,
          role: input.role,
          emailVerified: input.emailVerified,
          passwordChanged: Boolean(passwordHash),
        },
      });
    });
  } catch (error) {
    const pg = pgErrorCode(error);
    if (pg.code === '23505') {
      throw new GarageError(409, 'EMAIL_TAKEN', 'Пользователь с таким email уже существует.', {
        email: ['Этот email уже используется другим пользователем.'],
      });
    }
    throw error;
  }

  return getAdminUser(userId);
}

export async function freezeAdminUser(
  actor: GarageActor,
  userId: string,
  reason: string,
): Promise<AdminUserDto> {
  if (userId === actor.id) {
    throw new GarageError(400, 'SELF_ACTION_FORBIDDEN', 'Нельзя заморозить собственный аккаунт.');
  }

  await getDb().transaction(async (tx) => {
    const [existing] = await tx.select({ id: user.id, email: user.email }).from(user).where(eq(user.id, userId)).for('update');
    if (!existing) throw inaccessible();

    const now = new Date();
    await tx.update(user).set({ frozenAt: now, frozenReason: reason }).where(eq(user.id, userId));
    await tx.delete(session).where(eq(session.userId, userId));
    await tx.delete(verification).where(eq(verification.identifier, existing.email));
    await recordAdminAudit(tx, actor, {
      action: 'user.freeze',
      targetType: 'user',
      targetId: userId,
      summary: `Заморожен аккаунт ${existing.email}: ${reason}`,
      details: { email: existing.email, reason },
    });
  });

  return getAdminUser(userId);
}

export async function unfreezeAdminUser(actor: GarageActor, userId: string): Promise<AdminUserDto> {
  await getDb().transaction(async (tx) => {
    const [existing] = await tx.select({ id: user.id, email: user.email }).from(user).where(eq(user.id, userId)).for('update');
    if (!existing) throw inaccessible();

    await tx.update(user).set({ frozenAt: null, frozenReason: null }).where(eq(user.id, userId));
    await recordAdminAudit(tx, actor, {
      action: 'user.unfreeze',
      targetType: 'user',
      targetId: userId,
      summary: `Разморожен аккаунт ${existing.email}`,
      details: { email: existing.email },
    });
  });

  return getAdminUser(userId);
}

export async function deleteAdminUserCascade(actor: GarageActor, userId: string): Promise<AdminDeleteResultDto> {
  if (userId === actor.id) {
    throw new GarageError(400, 'SELF_ACTION_FORBIDDEN', 'Нельзя удалить собственный аккаунт.');
  }

  const { s3Keys, deletedAutos } = await getDb().transaction(async (tx) => {
    const [target] = await tx
      .select({ id: user.id, email: user.email, name: user.name })
      .from(user)
      .where(eq(user.id, userId))
      .for('update');
    if (!target) throw inaccessible();

    // 1. Delete all autos where this user has any ownership period (full cascade).
    const ownedRows = await tx
      .selectDistinct({ autoId: autoOwnership.autoId })
      .from(autoOwnership)
      .where(eq(autoOwnership.userId, userId));
    const ownedAutoIds = ownedRows.map((row) => row.autoId);
    const autoS3Keys = await deleteAutosInTx(tx, ownedAutoIds);

    // 2. Collect all remaining attachments: uploaded by this user OR attached to records authored by this user on other autos.
    const authoredEvents = await tx
      .select({ id: autoEvent.id })
      .from(autoEvent)
      .where(eq(autoEvent.authorId, userId));
    const authoredEventIds = authoredEvents.map((row) => row.id);

    const authoredFuel = await tx
      .select({ id: fuelRecord.id, expenseId: fuelRecord.expenseId })
      .from(fuelRecord)
      .where(eq(fuelRecord.authorId, userId));
    const authoredFuelIds = authoredFuel.map((row) => row.id);

    const authoredExpenses = await tx
      .select({ id: expense.id })
      .from(expense)
      .where(eq(expense.authorId, userId));
    const authoredExpenseIds = [
      ...new Set([...authoredExpenses.map((row) => row.id), ...authoredFuel.map((row) => row.expenseId)]),
    ];

    const attachmentFilters = [eq(attachment.uploadedBy, userId)];
    if (authoredEventIds.length) attachmentFilters.push(inArray(attachment.eventId, authoredEventIds));
    if (authoredFuelIds.length) attachmentFilters.push(inArray(attachment.fuelRecordId, authoredFuelIds));
    if (authoredExpenseIds.length) attachmentFilters.push(inArray(attachment.expenseId, authoredExpenseIds));

    const remainingFiles = await tx
      .select({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey })
      .from(attachment)
      .where(or(...attachmentFilters));
    const userS3Keys = collectAttachmentKeys(remainingFiles);
    await tx.delete(attachment).where(eq(attachment.uploadedBy, userId));

    // 3. Clean up any remaining records authored by this user as a coauthor on other autos.
    await tx.delete(mileageRecord).where(eq(mileageRecord.authorId, userId));

    if (authoredFuelIds.length) {
      await tx.delete(fuelRecord).where(inArray(fuelRecord.id, authoredFuelIds));
      await tx.delete(expense).where(inArray(expense.id, authoredFuel.map((row) => row.expenseId)));
    }

    await tx.delete(expense).where(eq(expense.authorId, userId));
    await tx.delete(eventRevision).where(eq(eventRevision.revisionAuthorId, userId));
    await tx.delete(autoEvent).where(eq(autoEvent.authorId, userId));

    // 4. Clean up coauthor invites & memberships before deleting user (avoids invite state check violation).
    await tx.delete(autoAccessInvite).where(
      or(eq(autoAccessInvite.createdByUserId, userId), eq(autoAccessInvite.usedByUserId, userId)),
    );
    await tx.delete(autoAccessMember).where(
      or(eq(autoAccessMember.userId, userId), eq(autoAccessMember.invitedByUserId, userId)),
    );

    // 5. Delete user (cascades sessions, accounts, user achievements, xp_ledger).
    await tx.delete(user).where(eq(user.id, userId));

    await recordAdminAudit(tx, actor, {
      action: 'user.delete',
      targetType: 'user',
      targetId: userId,
      summary: `Удалён пользователь ${target.email} (удалено авто: ${ownedAutoIds.length})`,
      details: { email: target.email, name: target.name, deletedAutos: ownedAutoIds.length },
    });

    return {
      s3Keys: [...autoS3Keys, ...userS3Keys],
      deletedAutos: ownedAutoIds.length,
    };
  });

  const cleanup = await cleanupS3KeysBestEffort(s3Keys);
  return {
    success: true,
    deletedAutos,
    deletedS3Objects: cleanup.deletedCount,
    ...(cleanup.warning ? { s3CleanupWarning: cleanup.warning } : {}),
  };
}

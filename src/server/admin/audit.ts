import 'server-only';

import { desc, eq, sql } from 'drizzle-orm';

import type { AdminAuditListResponse, AdminAuditLogDto, AdminAuditTargetType } from '@/entities/admin';
import { getDb, type Transaction } from '@/server/db';
import { adminAuditLog } from '@/server/db/schema';
import type { GarageActor } from '@/server/garage/access';

type AuditEntry = {
  action: string;
  targetType: AdminAuditTargetType;
  targetId?: string | null;
  summary: string;
  details?: Record<string, unknown> | null;
};

type DbOrTx = ReturnType<typeof getDb> | Transaction;

export async function recordAdminAudit(
  dbOrTx: DbOrTx,
  actor: Pick<GarageActor, 'id' | 'email'>,
  entry: AuditEntry,
) {
  await dbOrTx.insert(adminAuditLog).values({
    adminUserId: actor.id,
    adminEmail: actor.email,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId ?? null,
    summary: entry.summary.slice(0, 300),
    details: entry.details ?? null,
  });
}

export async function listAdminAuditLogs(options?: {
  targetType?: AdminAuditTargetType;
  page?: number;
  pageSize?: number;
}): Promise<AdminAuditListResponse> {
  const pageSize = Math.min(Math.max(options?.pageSize ?? 30, 1), 100);
  const page = Math.max(options?.page ?? 1, 1);
  const offset = (page - 1) * pageSize;
  const where = options?.targetType ? eq(adminAuditLog.targetType, options.targetType) : undefined;
  const db = getDb();

  const [[countRow], rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(adminAuditLog).where(where),
    db.select().from(adminAuditLog)
      .where(where)
      .orderBy(desc(adminAuditLog.createdAt), desc(adminAuditLog.id))
      .limit(pageSize)
      .offset(offset),
  ]);

  const logs: AdminAuditLogDto[] = rows.map((row) => ({
    id: row.id,
    adminUserId: row.adminUserId,
    adminEmail: row.adminEmail,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    summary: row.summary,
    details: row.details ?? null,
    createdAt: row.createdAt.toISOString(),
  }));

  return {
    logs,
    total: countRow?.total ?? 0,
    page,
    pageSize,
  };
}

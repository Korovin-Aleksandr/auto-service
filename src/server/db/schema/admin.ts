import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

import { user } from './auth';

export type AdminAuditTargetType = 'user' | 'auto' | 'ownership' | 'catalog';

export const adminAuditLog = pgTable('admin_audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  adminUserId: text('admin_user_id').references(() => user.id, { onDelete: 'set null' }),
  adminEmail: text('admin_email').notNull(),
  action: varchar('action', { length: 64 }).notNull(),
  targetType: varchar('target_type', { length: 32 }).$type<AdminAuditTargetType>().notNull(),
  targetId: text('target_id'),
  summary: varchar('summary', { length: 300 }).notNull(),
  details: jsonb('details').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('admin_audit_logs_created_idx').on(table.createdAt.desc(), table.id.desc()),
  index('admin_audit_logs_target_idx').on(table.targetType, table.targetId, table.createdAt.desc()),
  check('admin_audit_logs_target_type_check', sql`${table.targetType} in ('user', 'auto', 'ownership', 'catalog')`),
]);

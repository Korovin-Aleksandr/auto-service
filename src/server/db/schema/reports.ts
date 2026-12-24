import { sql } from 'drizzle-orm';
import {
  check, index, integer, jsonb, pgTable, text, timestamp, uuid, varchar,
} from 'drizzle-orm/pg-core';

import type {
  FullAutoReportSnapshot,
  PublicSearchPreviewDto,
  ReportAccessMode,
  ReportStatus,
} from '@/entities/report';

import { attachment } from './attachments';
import { user } from './auth';
import { auto } from './garage';

export const autoReport = pgTable('auto_reports', {
  id: uuid('id').defaultRandom().primaryKey(),
  publicCode: varchar('public_code', { length: 24 }).notNull().unique(),
  autoId: uuid('auto_id').notNull().references(() => auto.id, { onDelete: 'cascade' }),
  licensePlateQueried: varchar('license_plate_queried', { length: 9 }).notNull(),
  requestedByUserId: text('requested_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  coverAttachmentId: uuid('cover_attachment_id').references(() => attachment.id, { onDelete: 'set null' }),
  schemaVersion: integer('schema_version').default(2).notNull(),
  previewJson: jsonb('preview_json').$type<PublicSearchPreviewDto>().notNull(),
  snapshotJson: jsonb('snapshot_json').$type<FullAutoReportSnapshot>().notNull(),
  allowedAttachmentIds: jsonb('allowed_attachment_ids').$type<string[]>().default([]).notNull(),
  accessMode: text('access_mode').$type<ReportAccessMode>().default('preview_only').notNull(),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }),
  status: text('status').$type<ReportStatus>().default('ready').notNull(),
  generatedAt: timestamp('generated_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('auto_reports_auto_idx').on(table.autoId, table.generatedAt),
  index('auto_reports_plate_idx').on(table.licensePlateQueried, table.generatedAt),
  check('auto_reports_schema_version_check', sql`${table.schemaVersion} > 0`),
  check('auto_reports_access_mode_check', sql`${table.accessMode} in ('preview_only', 'test_free', 'paid')`),
  check('auto_reports_status_check', sql`${table.status} in ('ready', 'expired')`),
  check('auto_reports_plate_format', sql`${table.licensePlateQueried} ~ '^[ABEKMHOPCTYX][0-9]{3}[ABEKMHOPCTYX]{2}[0-9]{2,3}$'`),
]);

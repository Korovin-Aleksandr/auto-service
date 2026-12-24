import { sql } from 'drizzle-orm';
import {
  check, foreignKey, index, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar,
} from 'drizzle-orm/pg-core';

import type { AttachmentType } from '@/entities/attachment';

import { user } from './auth';
import { expense } from './expenses';
import { fuelRecord } from './fuel';
import { autoOwnership } from './garage';
import { autoEvent } from './journal';

export const attachment = pgTable('attachments', {
  id: uuid('id').defaultRandom().primaryKey(),
  uploadedBy: text('uploaded_by').notNull().references(() => user.id),
  autoId: uuid('auto_id'),
  ownershipId: uuid('ownership_id'),
  eventId: uuid('event_id'),
  fuelRecordId: uuid('fuel_record_id'),
  expenseId: uuid('expense_id'),
  type: text('type').$type<AttachmentType>().notNull(),
  storageKey: text('storage_key').notNull().unique(),
  thumbnailKey: text('thumbnail_key'),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  mimeType: varchar('mime_type', { length: 100 }).notNull(),
  size: integer('size').notNull(),
  visibility: text('visibility').default('private').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: 'attachment_ownership_fk',
    columns: [table.ownershipId, table.autoId],
    foreignColumns: [autoOwnership.id, autoOwnership.autoId],
  }),
  foreignKey({
    name: 'attachment_event_fk',
    columns: [table.eventId, table.ownershipId, table.autoId],
    foreignColumns: [autoEvent.id, autoEvent.ownershipId, autoEvent.autoId],
  }).onDelete('cascade'),
  foreignKey({
    name: 'attachment_fuel_record_fk',
    columns: [table.fuelRecordId, table.ownershipId, table.autoId],
    foreignColumns: [fuelRecord.id, fuelRecord.ownershipId, fuelRecord.autoId],
  }).onDelete('cascade'),
  foreignKey({
    name: 'attachment_expense_fk',
    columns: [table.expenseId, table.ownershipId, table.autoId],
    foreignColumns: [expense.id, expense.ownershipId, expense.autoId],
  }).onDelete('cascade'),
  uniqueIndex('attachment_fuel_record_photo_key').on(table.fuelRecordId).where(sql`${table.fuelRecordId} is not null`),
  uniqueIndex('attachment_user_avatar_key').on(table.uploadedBy).where(sql`${table.type} = 'user_avatar'`),
  index('attachment_ownership_idx').on(table.ownershipId, table.createdAt),
  index('attachment_auto_public_idx')
    .on(table.autoId, table.createdAt)
    .where(sql`${table.eventId} is not null and ${table.type} in ('work_photo', 'part_photo')`),
  index('attachment_event_idx').on(table.eventId),
  index('attachment_expense_idx').on(table.expenseId),
  check('attachment_type_check', sql`
    ${table.type} in ('user_avatar', 'auto_photo', 'work_photo', 'part_photo', 'receipt', 'work_order', 'diagnostics', 'other')
  `),
  check('attachment_size_check', sql`${table.size} between 1 and 26214400`),
  check('attachment_visibility_check', sql`${table.visibility} = 'private'`),
  check('attachment_context_check', sql`
    (
      ${table.type} = 'user_avatar'
      and ${table.autoId} is null and ${table.ownershipId} is null
      and ${table.eventId} is null and ${table.fuelRecordId} is null and ${table.expenseId} is null
    )
    or (
      ${table.type} = 'auto_photo'
      and ${table.autoId} is not null and ${table.ownershipId} is not null
      and ${table.eventId} is null and ${table.fuelRecordId} is null and ${table.expenseId} is null
    )
    or (
      ${table.type} <> 'user_avatar'
      and ${table.autoId} is not null and ${table.ownershipId} is not null
      and ((${table.eventId} is not null)::int + (${table.fuelRecordId} is not null)::int + (${table.expenseId} is not null)::int) = 1
    )
  `),
]);

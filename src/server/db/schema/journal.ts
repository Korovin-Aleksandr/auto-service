import { sql } from 'drizzle-orm';
import {
  check, date, foreignKey, index, integer, jsonb, numeric, pgTable, text, timestamp, unique, uniqueIndex, uuid, varchar,
} from 'drizzle-orm/pg-core';

import type { EventCategoryId, EventItemType, EventSnapshot, ExecutionType } from '@/entities/auto-event';
import type { MileageSource } from '@/entities/mileage';

import { user } from './auth';
import { fuelRecord } from './fuel';
import { autoOwnership } from './garage';

export const eventCategory = pgTable('event_categories', {
  id: text('id').$type<EventCategoryId>().primaryKey(),
  name: varchar('name', { length: 80 }).notNull(),
});

export const autoEvent = pgTable('auto_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  autoId: uuid('auto_id').notNull(),
  ownershipId: uuid('ownership_id').notNull(),
  authorId: text('author_id').notNull(),
  categoryId: text('category_id').$type<EventCategoryId>().notNull().references(() => eventCategory.id),
  title: varchar('title', { length: 150 }).notNull(),
  description: varchar('description', { length: 500 }),
  eventDate: date('event_date').notNull(),
  mileage: integer('mileage'),
  executionType: text('execution_type').$type<ExecutionType>().default('unspecified').notNull(),
  serviceCenterName: varchar('service_center_name', { length: 150 }),
  visibility: text('visibility').default('private').notNull(),
  version: integer('version').default(1).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  foreignKey({
    name: 'auto_event_ownership_fk',
    columns: [table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [autoOwnership.id, autoOwnership.autoId, autoOwnership.userId],
  }),
  unique('auto_event_context_key').on(table.id, table.ownershipId, table.autoId, table.authorId),
  index('auto_event_history_idx').on(table.ownershipId, table.eventDate, table.createdAt, table.id),
  index('auto_event_auto_created_idx').on(table.autoId, table.createdAt),
  index('auto_event_author_created_idx').on(table.authorId, table.createdAt),
  check('auto_event_mileage_check', sql`${table.mileage} between 0 and 9999999`),
  check('auto_event_execution_check', sql`${table.executionType} in ('self', 'service', 'dealer', 'unspecified')`),
  check('auto_event_visibility_check', sql`${table.visibility} = 'private'`),
  check('auto_event_title_check', sql`length(btrim(${table.title})) > 0`),
]);

export const eventItem = pgTable('event_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  eventId: uuid('event_id').notNull().references(() => autoEvent.id, { onDelete: 'cascade' }),
  type: text('type').$type<EventItemType>().notNull(),
  position: integer('position').notNull(),
  name: varchar('name', { length: 150 }).notNull(),
  manufacturer: varchar('manufacturer', { length: 120 }),
  partNumber: varchar('part_number', { length: 80 }),
  quantity: numeric('quantity', { precision: 10, scale: 3 }),
  description: varchar('description', { length: 500 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  index('event_item_event_idx').on(table.eventId, table.position),
  check('event_item_type_check', sql`${table.type} in ('work', 'part', 'material')`),
  check('event_item_position_check', sql`${table.position} between 0 and 49`),
  check('event_item_name_check', sql`length(btrim(${table.name})) > 0`),
  check('event_item_quantity_check', sql`${table.quantity} > 0`),
]);

type StoredEventSnapshot = Omit<EventSnapshot, 'workCost'> & { workCost?: number | null };

export const eventRevision = pgTable('event_revisions', {
  id: uuid('id').defaultRandom().primaryKey(),
  eventId: uuid('event_id').notNull().references(() => autoEvent.id, { onDelete: 'cascade' }),
  revisionAuthorId: text('revision_author_id').notNull().references(() => user.id),
  previousData: jsonb('previous_data').$type<StoredEventSnapshot>().notNull(),
  newData: jsonb('new_data').$type<StoredEventSnapshot>().notNull(),
  version: integer('version').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique('event_revision_event_version_key').on(table.eventId, table.version),
]);

export const mileageRecord = pgTable('mileage_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  autoId: uuid('auto_id').notNull(),
  ownershipId: uuid('ownership_id').notNull(),
  authorId: text('author_id').notNull(),
  eventId: uuid('event_id').unique(),
  fuelRecordId: uuid('fuel_record_id').unique(),
  mileage: integer('mileage').notNull(),
  recordedAt: date('recorded_at').notNull(),
  source: text('source').$type<MileageSource>().notNull(),
  note: varchar('note', { length: 500 }),
  version: integer('version').default(1).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  foreignKey({
    name: 'mileage_ownership_fk',
    columns: [table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [autoOwnership.id, autoOwnership.autoId, autoOwnership.userId],
  }),
  foreignKey({
    name: 'mileage_event_fk',
    columns: [table.eventId, table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [autoEvent.id, autoEvent.ownershipId, autoEvent.autoId, autoEvent.authorId],
  }).onDelete('cascade'),
  foreignKey({
    name: 'mileage_fuel_fk',
    columns: [table.fuelRecordId, table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [fuelRecord.id, fuelRecord.ownershipId, fuelRecord.autoId, fuelRecord.authorId],
  }).onDelete('cascade'),
  index('mileage_history_idx').on(
    table.ownershipId,
    table.recordedAt,
    sql`(case ${table.source} when 'purchase' then 0 when 'sale' then 2 else 1 end)`,
    table.createdAt,
    table.id,
  ),
  index('mileage_auto_created_idx').on(table.autoId, table.createdAt),
  index('mileage_auto_manual_created_idx').on(table.autoId, table.createdAt).where(sql`${table.source} = 'manual'`),
  index('mileage_author_manual_created_idx').on(table.authorId, table.createdAt).where(sql`${table.source} = 'manual'`),
  uniqueIndex('mileage_ownership_boundary_key').on(table.ownershipId, table.source)
    .where(sql`${table.source} in ('purchase', 'sale')`),
  check('mileage_value_check', sql`${table.mileage} between 0 and 9999999`),
  check('mileage_source_check', sql`
    (${table.source} = 'event' and ${table.eventId} is not null and ${table.fuelRecordId} is null)
    or (${table.source} = 'fuel' and ${table.fuelRecordId} is not null and ${table.eventId} is null)
    or (${table.source} in ('manual', 'purchase', 'sale') and ${table.eventId} is null and ${table.fuelRecordId} is null)
  `),
]);

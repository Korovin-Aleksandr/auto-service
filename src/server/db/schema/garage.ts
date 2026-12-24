import { sql } from 'drizzle-orm';
import {
  bigint, boolean, check, date, foreignKey, index, integer, numeric, pgTable, text, timestamp,
  unique, uniqueIndex, uuid, varchar, type AnyPgColumn,
} from 'drizzle-orm/pg-core';

import { attachment } from './attachments';
import { user } from './auth';

export const autoBrand = pgTable('auto_brands', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 80 }).notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  country: text('country'),
}, (table) => [
  uniqueIndex('auto_brand_name_key').on(sql`lower(${table.name})`),
]);

export const autoModel = pgTable('auto_models', {
  id: uuid('id').defaultRandom().primaryKey(),
  brandId: uuid('brand_id').notNull().references(() => autoBrand.id),
  name: varchar('name', { length: 80 }).notNull(),
  slug: text('slug').notNull(),
}, (table) => [
  unique('auto_model_brand_slug_key').on(table.brandId, table.slug),
  unique('auto_model_brand_id_key').on(table.brandId, table.id),
  uniqueIndex('auto_model_brand_name_key').on(table.brandId, sql`lower(${table.name})`),
]);

export const auto = pgTable('autos', {
  id: uuid('id').defaultRandom().primaryKey(),
  vin: varchar('vin', { length: 17 }).notNull().unique(),
  brandId: uuid('brand_id').notNull(),
  modelId: uuid('model_id').notNull(),
  generation: varchar('generation', { length: 80 }),
  productionYear: integer('production_year'),
  engineCode: varchar('engine_code', { length: 50 }),
  engineVolume: numeric('engine_volume', { precision: 4, scale: 2 }),
  horsepower: integer('horsepower'),
  fuelType: varchar('fuel_type', { length: 50 }).notNull(),
  transmission: varchar('transmission', { length: 50 }),
  driveType: varchar('drive_type', { length: 50 }),
  bodyType: varchar('body_type', { length: 50 }),
  color: varchar('color', { length: 50 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  foreignKey({
    name: 'auto_brand_model_fk',
    columns: [table.brandId, table.modelId],
    foreignColumns: [autoModel.brandId, autoModel.id],
  }),
  index('auto_brand_model_idx').on(table.brandId, table.modelId),
  check('auto_vin_format', sql`${table.vin} ~ '^[A-HJ-NPR-Z0-9]{17}$'`),
  check('auto_production_year_check', sql`${table.productionYear} between 1886 and 2100`),
  check('auto_engine_volume_check', sql`${table.engineVolume} >= 0`),
  check('auto_horsepower_check', sql`${table.horsepower} between 1 and 9999`),
  check('auto_fuel_type_check', sql`${table.fuelType} in ('gasoline', 'diesel')`),
]);

export const autoOwnership = pgTable('auto_ownerships', {
  id: uuid('id').defaultRandom().primaryKey(),
  autoId: uuid('auto_id').notNull().references(() => auto.id),
  userId: text('user_id').notNull().references(() => user.id),
  licensePlate: varchar('license_plate', { length: 9 }).notNull(),
  startedAt: date('started_at').notNull(),
  endedAt: date('ended_at'),
  purchaseMileage: integer('purchase_mileage'),
  saleMileage: integer('sale_mileage'),
  purchasePrice: bigint('purchase_price', { mode: 'number' }),
  salePrice: bigint('sale_price', { mode: 'number' }),
  nickname: varchar('nickname', { length: 80 }),
  description: varchar('description', { length: 1000 }),
  status: text('status', { enum: ['active', 'ended'] }).default('active').notNull(),
  source: text('source', { enum: ['user_declared'] }).default('user_declared').notNull(),
  verificationStatus: text('verification_status', { enum: ['unverified'] }).default('unverified').notNull(),
  isPrimary: boolean('is_primary').default(false).notNull(),
  ratingEnabled: boolean('rating_enabled').default(false).notNull(),
  coverImageId: uuid('cover_image_id').references((): AnyPgColumn => attachment.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  unique('auto_ownership_context_key').on(table.id, table.autoId, table.userId),
  unique('auto_ownership_period_auto_key').on(table.id, table.autoId),
  uniqueIndex('auto_ownership_active_auto_key').on(table.autoId).where(sql`${table.status} = 'active'`),
  uniqueIndex('auto_ownership_active_license_plate_key').on(table.licensePlate).where(sql`${table.status} = 'active'`),
  uniqueIndex('auto_ownership_primary_user_key').on(table.userId).where(sql`${table.isPrimary}`),
  index('auto_ownership_rating_enabled_idx').on(table.autoId).where(sql`${table.status} = 'active' and ${table.ratingEnabled}`),
  index('auto_ownership_user_auto_idx').on(table.userId, table.autoId),
  index('auto_ownership_user_active_idx')
    .on(table.userId, table.isPrimary.desc(), table.startedAt.desc(), table.createdAt.desc())
    .where(sql`${table.status} = 'active'`),
  index('auto_ownership_auto_idx').on(table.autoId),
  index('auto_ownership_plate_idx').on(table.licensePlate, table.startedAt.desc(), table.createdAt.desc()),
  index('auto_ownership_cover_image_idx').on(table.coverImageId),
  check('auto_ownership_status_check', sql`
    (${table.status} = 'active' and ${table.endedAt} is null and ${table.saleMileage} is null and ${table.salePrice} is null)
    or (${table.status} = 'ended' and ${table.endedAt} is not null and ${table.endedAt} >= ${table.startedAt} and not ${table.isPrimary} and not ${table.ratingEnabled})
  `),
  check('auto_ownership_source_check', sql`${table.source} = 'user_declared' and ${table.verificationStatus} = 'unverified'`),
  check('auto_ownership_mileage_check', sql`${table.purchaseMileage} between 0 and 9999999 and ${table.saleMileage} between 0 and 9999999`),
  check('auto_ownership_price_check', sql`${table.purchasePrice} between 0 and 99999999999 and ${table.salePrice} between 0 and 99999999999`),
  check('auto_ownership_license_plate_format', sql`${table.licensePlate} ~ '^[ABEKMHOPCTYX][0-9]{3}[ABEKMHOPCTYX]{2}[0-9]{2,3}$'`),
]);

export const autoLicensePlateHistory = pgTable('auto_license_plate_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  autoId: uuid('auto_id').notNull(),
  ownershipId: uuid('ownership_id').notNull(),
  changedByUserId: text('changed_by_user_id').notNull(),
  licensePlate: varchar('license_plate', { length: 9 }).notNull(),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).defaultNow().notNull(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: 'auto_license_plate_history_ownership_fk',
    columns: [table.ownershipId, table.autoId, table.changedByUserId],
    foreignColumns: [autoOwnership.id, autoOwnership.autoId, autoOwnership.userId],
  }).onDelete('cascade'),
  uniqueIndex('auto_license_plate_history_active_key').on(table.ownershipId).where(sql`${table.effectiveTo} is null`),
  index('auto_license_plate_history_ownership_idx').on(table.ownershipId),
  index('auto_license_plate_history_auto_idx').on(table.autoId, table.effectiveFrom),
  index('auto_license_plate_history_plate_idx').on(table.licensePlate, table.effectiveFrom.desc()),
  check('auto_license_plate_history_format', sql`${table.licensePlate} ~ '^[ABEKMHOPCTYX][0-9]{3}[ABEKMHOPCTYX]{2}[0-9]{2,3}$'`),
  check('auto_license_plate_history_range', sql`${table.effectiveTo} is null or ${table.effectiveTo} >= ${table.effectiveFrom}`),
]);

export const autoAccessMember = pgTable('auto_access_members', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownershipId: uuid('ownership_id').notNull(),
  autoId: uuid('auto_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  status: text('status', { enum: ['active', 'revoked', 'left'] }).default('active').notNull(),
  isPrimary: boolean('is_primary').default(false).notNull(),
  invitedByUserId: text('invited_by_user_id').notNull().references(() => user.id),
  joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  foreignKey({
    name: 'auto_access_member_ownership_fk',
    columns: [table.ownershipId, table.autoId],
    foreignColumns: [autoOwnership.id, autoOwnership.autoId],
  }).onDelete('cascade'),
  uniqueIndex('auto_access_member_active_key')
    .on(table.ownershipId, table.userId)
    .where(sql`${table.status} = 'active'`),
  uniqueIndex('auto_access_member_primary_user_key')
    .on(table.userId)
    .where(sql`${table.isPrimary}`),
  index('auto_access_member_user_active_idx')
    .on(table.userId, table.joinedAt.desc())
    .where(sql`${table.status} = 'active'`),
  index('auto_access_member_ownership_idx').on(table.ownershipId, table.status),
  check('auto_access_member_status_check', sql`
    (${table.status} = 'active' and ${table.endedAt} is null)
    or (${table.status} in ('revoked', 'left') and ${table.endedAt} is not null and not ${table.isPrimary})
  `),
]);

export const autoAccessInvite = pgTable('auto_access_invites', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownershipId: uuid('ownership_id').notNull(),
  autoId: uuid('auto_id').notNull(),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id),
  tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedByUserId: text('used_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  usedAt: timestamp('used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: 'auto_access_invite_ownership_fk',
    columns: [table.ownershipId, table.autoId],
    foreignColumns: [autoOwnership.id, autoOwnership.autoId],
  }).onDelete('cascade'),
  index('auto_access_invite_ownership_idx').on(table.ownershipId, table.createdAt),
  check('auto_access_invite_state_check', sql`
    (${table.usedAt} is null and ${table.usedByUserId} is null)
    or (${table.usedAt} is not null and ${table.usedByUserId} is not null and ${table.revokedAt} is null)
  `),
]);

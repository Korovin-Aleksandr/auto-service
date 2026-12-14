import { sql } from 'drizzle-orm';
import {
  bigint, check, foreignKey, index, integer, numeric, pgTable, text, timestamp, unique, uniqueIndex, uuid, varchar,
} from 'drizzle-orm/pg-core';

import type { FuelType } from '@/entities/fuel';

import { expense } from './expenses';
import { autoOwnership } from './garage';

export const fuelRecord = pgTable('fuel_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  autoId: uuid('auto_id').notNull(),
  ownershipId: uuid('ownership_id').notNull(),
  authorId: text('author_id').notNull(),
  expenseId: uuid('expense_id').notNull().unique(),
  fuelType: text('fuel_type').$type<FuelType>().notNull(),
  liters: numeric('liters', { precision: 10, scale: 3 }).notNull(),
  pricePerLiter: bigint('price_per_liter', { mode: 'bigint' }).notNull(),
  distanceKm: numeric('distance_km', { precision: 10, scale: 1 }),
  odometer: integer('odometer'),
  gasStation: varchar('gas_station', { length: 150 }),
  description: varchar('description', { length: 500 }),
  refueledAt: timestamp('refueled_at', { withTimezone: true }).notNull(),
  version: integer('version').default(1).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  foreignKey({
    name: 'fuel_record_ownership_fk',
    columns: [table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [autoOwnership.id, autoOwnership.autoId, autoOwnership.userId],
  }),
  foreignKey({
    name: 'fuel_record_expense_fk',
    columns: [table.expenseId, table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [expense.id, expense.ownershipId, expense.autoId, expense.authorId],
  }),
  unique('fuel_record_context_key').on(table.id, table.ownershipId, table.autoId, table.authorId),
  uniqueIndex('fuel_record_ownership_time_key').on(table.ownershipId, table.refueledAt),
  index('fuel_record_auto_created_idx').on(table.autoId, table.createdAt),
  index('fuel_record_author_created_idx').on(table.authorId, table.createdAt),
  check('fuel_record_type_check', sql`${table.fuelType} in ('ai92', 'ai95', 'ai98', 'ai100', 'diesel')`),
  check('fuel_record_liters_check', sql`${table.liters} > 0 and ${table.liters} <> 'NaN'::numeric`),
  check('fuel_record_price_check', sql`${table.pricePerLiter} > 0`),
  check('fuel_record_distance_check', sql`${table.distanceKm} > 0 and ${table.distanceKm} <> 'NaN'::numeric`),
  check('fuel_record_odometer_check', sql`${table.odometer} between 0 and 9999999`),
]);

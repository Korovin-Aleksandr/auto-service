import { sql } from 'drizzle-orm';
import { bigint, check, date, foreignKey, index, integer, pgTable, text, timestamp, unique, uuid, varchar } from 'drizzle-orm/pg-core';

import type { ExpenseCategoryId, ExpenseSource } from '@/entities/expense';

import { autoOwnership } from './garage';
import { autoEvent } from './journal';

export const expense = pgTable('expenses', {
  id: uuid('id').defaultRandom().primaryKey(),
  autoId: uuid('auto_id').notNull(),
  ownershipId: uuid('ownership_id').notNull(),
  authorId: text('author_id').notNull(),
  eventId: uuid('event_id').unique(),
  source: text('source').$type<ExpenseSource>().notNull(),
  categoryId: text('category_id').$type<ExpenseCategoryId>().notNull(),
  title: varchar('title', { length: 150 }).notNull(),
  description: varchar('description', { length: 500 }),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  expenseDate: date('expense_date').notNull(),
  version: integer('version').default(1).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  foreignKey({
    name: 'expense_ownership_fk',
    columns: [table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [autoOwnership.id, autoOwnership.autoId, autoOwnership.userId],
  }),
  foreignKey({
    name: 'expense_event_context_fk',
    columns: [table.eventId, table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [autoEvent.id, autoEvent.ownershipId, autoEvent.autoId, autoEvent.authorId],
  }).onDelete('cascade'),
  unique('expense_context_key').on(table.id, table.ownershipId, table.autoId, table.authorId),
  index('expense_ownership_date_idx').on(table.ownershipId, table.expenseDate, table.createdAt, table.id),
  index('expense_auto_positive_idx').on(table.autoId).where(sql`${table.amount} > 0`),
  index('expense_auto_manual_created_idx').on(table.autoId, table.createdAt).where(sql`${table.source} = 'manual'`),
  index('expense_author_manual_created_idx').on(table.authorId, table.createdAt).where(sql`${table.source} = 'manual'`),
  check('expense_title_check', sql`length(btrim(${table.title})) > 0`),
  check('expense_amount_check', sql`${table.amount} between 0 and 99999999999`),
  check('expense_category_check', sql`
    ${table.categoryId} in (
      'fuel', 'maintenance', 'repair', 'parts', 'tuning', 'improvement', 'tires', 'detailing',
      'insurance', 'tax', 'parking', 'car_wash', 'toll_road', 'fine', 'other'
    )
  `),
  check('expense_source_check', sql`
    (${table.source} = 'event' and ${table.eventId} is not null and ${table.categoryId} <> 'fuel')
    or (${table.source} = 'manual' and ${table.eventId} is null and ${table.categoryId} <> 'fuel')
    or (${table.source} = 'fuel' and ${table.eventId} is null and ${table.categoryId} = 'fuel')
  `),
]);

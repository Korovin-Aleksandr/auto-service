import { sql } from 'drizzle-orm';
import { bigint, check, date, foreignKey, index, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

import { autoEvent } from './journal';

export const expense = pgTable('expenses', {
  id: uuid('id').defaultRandom().primaryKey(),
  autoId: uuid('auto_id').notNull(),
  ownershipId: uuid('ownership_id').notNull(),
  authorId: text('author_id').notNull(),
  eventId: uuid('event_id').notNull().unique(),
  categoryId: text('category_id').notNull(),
  title: varchar('title', { length: 150 }).notNull(),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  expenseDate: date('expense_date').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  foreignKey({
    name: 'expense_event_context_fk',
    columns: [table.eventId, table.ownershipId, table.autoId, table.authorId],
    foreignColumns: [autoEvent.id, autoEvent.ownershipId, autoEvent.autoId, autoEvent.authorId],
  }).onDelete('cascade'),
  index('expense_ownership_date_idx').on(table.ownershipId, table.expenseDate),
  check('expense_amount_check', sql`${table.amount} between 0 and 99999999999`),
  check('expense_category_check', sql`
    ${table.categoryId} in ('maintenance', 'repair', 'tuning', 'improvement', 'tires', 'detailing', 'other')
  `),
]);

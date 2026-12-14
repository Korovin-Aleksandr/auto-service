import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

import type { AchievementScope, AchievementTier } from '@/entities/gamification';

import { user } from './auth';
import { auto } from './garage';

export const autoAchievement = pgTable('auto_achievements', {
  id: uuid('id').defaultRandom().primaryKey(),
  autoId: uuid('auto_id').notNull().references(() => auto.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 64 }).notNull(),
  tier: text('tier').$type<AchievementTier>(),
  periodYear: integer('period_year'),
  xpAwarded: integer('xp_awarded').notNull(),
  unlockedByUserId: text('unlocked_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('auto_achievement_unique_key').on(
    table.autoId,
    table.code,
    sql`coalesce(${table.tier}, '')`,
    sql`coalesce(${table.periodYear}, 0)`,
  ),
  index('auto_achievement_auto_unlocked_idx').on(table.autoId, table.unlockedAt),
  index('auto_achievement_unlocked_by_idx').on(table.unlockedByUserId).where(sql`${table.unlockedByUserId} is not null`),
  check('auto_achievement_tier_check', sql`${table.tier} is null or ${table.tier} in ('bronze', 'silver', 'gold', 'platinum', 'diamond')`),
  check('auto_achievement_year_check', sql`${table.periodYear} is null or ${table.periodYear} between 2000 and 2100`),
  check('auto_achievement_xp_check', sql`${table.xpAwarded} > 0`),
]);

export const userAchievement = pgTable('user_achievements', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 64 }).notNull(),
  periodYear: integer('period_year'),
  xpAwarded: integer('xp_awarded').notNull(),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('user_achievement_unique_key').on(
    table.userId,
    table.code,
    sql`coalesce(${table.periodYear}, 0)`,
  ),
  index('user_achievement_user_unlocked_idx').on(table.userId, table.unlockedAt),
  check('user_achievement_year_check', sql`${table.periodYear} is null or ${table.periodYear} between 2000 and 2100`),
  check('user_achievement_xp_check', sql`${table.xpAwarded} > 0`),
]);

export type XpLedgerReason = 'achievement_unlock' | 'moderation_revoke';

export const xpLedger = pgTable('xp_ledger', {
  id: uuid('id').defaultRandom().primaryKey(),
  subjectType: text('subject_type').$type<AchievementScope>().notNull(),
  autoId: uuid('auto_id').references(() => auto.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  amount: integer('amount').notNull(),
  reason: text('reason').$type<XpLedgerReason>().notNull(),
  achievementCode: varchar('achievement_code', { length: 64 }).notNull(),
  tier: text('tier').$type<AchievementTier>(),
  periodYear: integer('period_year'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('xp_ledger_auto_idx').on(table.autoId, table.createdAt),
  index('xp_ledger_user_idx').on(table.userId, table.createdAt),
  check('xp_ledger_subject_check', sql`
    (${table.subjectType} = 'auto' and ${table.autoId} is not null and ${table.userId} is null)
    or (${table.subjectType} = 'user' and ${table.userId} is not null and ${table.autoId} is null)
  `),
  check('xp_ledger_reason_check', sql`${table.reason} in ('achievement_unlock', 'moderation_revoke')`),
  check('xp_ledger_amount_check', sql`${table.amount} <> 0`),
  check('xp_ledger_tier_check', sql`${table.tier} is null or ${table.tier} in ('bronze', 'silver', 'gold', 'platinum', 'diamond')`),
]);

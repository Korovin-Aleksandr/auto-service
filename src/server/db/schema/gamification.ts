import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

import type { AchievementScope, AchievementTier, SeasonAwardCode, SeasonBreakdownDto } from '@/entities/gamification';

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

export const gamificationSeason = pgTable('gamification_seasons', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 16 }).notNull().unique(),
  title: varchar('title', { length: 64 }).notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  targetPoints: integer('target_points').default(100).notNull(),
  rulesVersion: integer('rules_version').default(1).notNull(),
  status: text('status', { enum: ['active', 'closed'] }).default('active').notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('gamification_season_status_ends_idx').on(table.status, table.endsAt),
  index('gamification_season_range_idx').on(table.startsAt, table.endsAt),
  check('gamification_season_range_check', sql`${table.endsAt} > ${table.startsAt}`),
  check('gamification_season_target_check', sql`${table.targetPoints} > 0`),
  check('gamification_season_status_check', sql`${table.status} in ('active', 'closed')`),
]);

export const gamificationSeasonScore = pgTable('gamification_season_scores', {
  id: uuid('id').defaultRandom().primaryKey(),
  seasonId: uuid('season_id').notNull().references(() => gamificationSeason.id, { onDelete: 'cascade' }),
  autoId: uuid('auto_id').notNull().references(() => auto.id, { onDelete: 'cascade' }),
  eligible: boolean('eligible').default(false).notNull(),
  rawScoreTenths: integer('raw_score_tenths').default(0).notNull(),
  seasonScore: integer('season_score').default(0).notNull(),
  breakdown: jsonb('breakdown').$type<SeasonBreakdownDto>().notNull(),
  finalGlobalRank: integer('final_global_rank'),
  finalBrandRank: integer('final_brand_rank'),
  finalModelRank: integer('final_model_rank'),
  finalPercentile: integer('final_percentile'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
  uniqueIndex('gamification_season_score_unique_key').on(table.seasonId, table.autoId),
  index('gamification_season_score_rank_idx').on(table.seasonId, table.eligible, table.rawScoreTenths, table.autoId),
  check('gamification_season_score_raw_check', sql`${table.rawScoreTenths} >= 0`),
  check('gamification_season_score_norm_check', sql`${table.seasonScore} between 0 and 100`),
]);

export const gamificationSeasonAward = pgTable('gamification_season_awards', {
  id: uuid('id').defaultRandom().primaryKey(),
  seasonId: uuid('season_id').notNull().references(() => gamificationSeason.id, { onDelete: 'cascade' }),
  autoId: uuid('auto_id').notNull().references(() => auto.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 64 }).$type<SeasonAwardCode>().notNull(),
  xpAwarded: integer('xp_awarded').notNull(),
  rank: integer('rank'),
  awardedAt: timestamp('awarded_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('gamification_season_award_unique_key').on(table.seasonId, table.autoId, table.code),
  index('gamification_season_award_auto_idx').on(table.autoId, table.awardedAt),
  check('gamification_season_award_xp_check', sql`${table.xpAwarded} > 0`),
]);

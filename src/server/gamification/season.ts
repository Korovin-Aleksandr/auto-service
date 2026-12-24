import 'server-only';

import { and, desc, eq, gt, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';

import {
  achievementTitleByCode,
  calculateSeasonScore,
  getLevelInfo,
  getMoscowCalendarQuarter,
  seasonAwardDefinitions,
  seasonAwardTitle,
  seasonScoreLabel,
  type LeaderboardEntryDto,
  type RatingParticipantAchievementDto,
  type RatingParticipantCardDto,
  type SeasonAwardCode,
  type SeasonBreakdownDto,
  type SeasonIneligibleReason,
  type SeasonLeaderboardPageDto,
  type SeasonSummaryDto,
  type SeasonTrophyDto,
} from '@/entities/gamification';
import { getDb, type Transaction } from '@/server/db';
import {
  auto,
  autoAccessMember,
  autoAchievement,
  autoBrand,
  autoModel,
  autoOwnership,
  gamificationSeason,
  gamificationSeasonAward,
  gamificationSeasonScore,
  user,
  xpLedger,
} from '@/server/db/schema';
import { inaccessible } from '@/server/garage/access';

type DbExecutor = ReturnType<typeof getDb> | Transaction;

const BRAND_AWARD_MIN_PARTICIPANTS = 20;
const MODEL_AWARD_MIN_PARTICIPANTS = 20;
const TOP_10_MIN_PARTICIPANTS = 10;
const TOP_1_MIN_PARTICIPANTS = 50;
const CHAMPION_MIN_PARTICIPANTS = 2;

const awardXpByCode = new Map<SeasonAwardCode, number>(
  seasonAwardDefinitions.map((def) => [def.code, def.xp]),
);

function daysBetween(now: Date, endsAt: Date): number {
  const diffMs = endsAt.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 86_400_000);
}

function emptyBreakdown(): SeasonBreakdownDto {
  return calculateSeasonScore({
    targetPoints: 100,
    fuelRecords: [],
    manualExpenses: [],
    events: [],
    manualMileageDays: [],
  }).breakdown;
}

export async function ensureCurrentSeason(db: DbExecutor, now = new Date()) {
  const [existing] = await db
    .select()
    .from(gamificationSeason)
    .where(and(
      eq(gamificationSeason.status, 'active'),
      lte(gamificationSeason.startsAt, now),
      gt(gamificationSeason.endsAt, now),
    ))
    .orderBy(desc(gamificationSeason.startsAt))
    .limit(1);

  if (existing) return existing;

  const quarter = getMoscowCalendarQuarter(now);
  await db
    .insert(gamificationSeason)
    .values({
      code: quarter.code,
      title: quarter.title,
      startsAt: quarter.startsAt,
      endsAt: quarter.endsAt,
      targetPoints: 100,
      rulesVersion: 1,
      status: 'active',
    })
    .onConflictDoNothing({ target: gamificationSeason.code });

  const [created] = await db
    .select()
    .from(gamificationSeason)
    .where(eq(gamificationSeason.code, quarter.code))
    .limit(1);

  if (!created) {
    throw new Error('Failed to initialize current gamification season.');
  }
  return created;
}

type ScoreComputeResult = {
  eligible: boolean;
  ratingEnabled: boolean;
  hasActiveOwnership: boolean;
  autoCreatedAt: Date | null;
  rawScoreTenths: number;
  seasonScore: number;
  breakdown: SeasonBreakdownDto;
};

async function computeAutoScoreForSeason(
  db: DbExecutor,
  season: { id: string; startsAt: Date; endsAt: Date; targetPoints: number },
  autoId: string,
): Promise<ScoreComputeResult> {
  const [context] = await db
    .select({
      autoCreatedAt: auto.createdAt,
      ownershipId: autoOwnership.id,
      ratingEnabled: autoOwnership.ratingEnabled,
      ownerCreatedAt: user.createdAt,
    })
    .from(auto)
    .leftJoin(autoOwnership, and(eq(autoOwnership.autoId, auto.id), eq(autoOwnership.status, 'active')))
    .leftJoin(user, eq(user.id, autoOwnership.userId))
    .where(eq(auto.id, autoId))
    .limit(1);

  if (!context) {
    return {
      eligible: false,
      ratingEnabled: false,
      hasActiveOwnership: false,
      autoCreatedAt: null,
      rawScoreTenths: 0,
      seasonScore: 0,
      breakdown: emptyBreakdown(),
    };
  }

  const hasActiveOwnership = Boolean(context.ownershipId);
  const eligible =
    hasActiveOwnership &&
    context.ownerCreatedAt !== null &&
    context.autoCreatedAt < season.startsAt &&
    context.ownerCreatedAt < season.startsAt;

  const startsIso = season.startsAt.toISOString();
  const endsIso = season.endsAt.toISOString();

  const [fuelRes, expenseRes, eventRes, mileageRes, preRes] = await Promise.all([
    db.execute<{ day: string; has_attachment: boolean }>(sql`
      SELECT
        to_char(f.created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
        EXISTS(SELECT 1 FROM attachments a WHERE a.fuel_record_id = f.id) AS has_attachment
      FROM fuel_records f
      WHERE f.auto_id = ${autoId}
        AND f.created_at >= ${startsIso}::timestamptz
        AND f.created_at < ${endsIso}::timestamptz
      ORDER BY f.created_at ASC, f.id ASC
    `),
    db.execute<{ day: string; has_attachment: boolean }>(sql`
      SELECT
        to_char(e.created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
        EXISTS(SELECT 1 FROM attachments a WHERE a.expense_id = e.id) AS has_attachment
      FROM expenses e
      WHERE e.auto_id = ${autoId}
        AND e.source = 'manual'
        AND e.created_at >= ${startsIso}::timestamptz
        AND e.created_at < ${endsIso}::timestamptz
      ORDER BY e.created_at ASC, e.id ASC
    `),
    db.execute<{ day: string; category_id: string; has_attachment: boolean }>(sql`
      SELECT
        to_char(ev.created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day,
        ev.category_id AS category_id,
        EXISTS(SELECT 1 FROM attachments a WHERE a.event_id = ev.id) AS has_attachment
      FROM auto_events ev
      WHERE ev.auto_id = ${autoId}
        AND ev.created_at >= ${startsIso}::timestamptz
        AND ev.created_at < ${endsIso}::timestamptz
      ORDER BY ev.created_at ASC, ev.id ASC
    `),
    db.execute<{ day: string }>(sql`
      SELECT DISTINCT to_char(m.created_at AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD') AS day
      FROM mileage_records m
      WHERE m.auto_id = ${autoId}
        AND m.source = 'manual'
        AND m.created_at >= ${startsIso}::timestamptz
        AND m.created_at < ${endsIso}::timestamptz
    `),
    db.execute<{
      last_fuel_day: string | null;
      last_expense_day: string | null;
      last_additional_day: string | null;
      last_other_day: string | null;
    }>(sql`
      SELECT
        (
          SELECT to_char(max(created_at) AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD')
          FROM fuel_records
          WHERE auto_id = ${autoId}
            AND created_at >= (${startsIso}::timestamptz - interval '3 days')
            AND created_at < ${startsIso}::timestamptz
        ) AS last_fuel_day,
        (
          SELECT to_char(max(created_at) AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD')
          FROM expenses
          WHERE auto_id = ${autoId}
            AND source = 'manual'
            AND created_at >= (${startsIso}::timestamptz - interval '7 days')
            AND created_at < ${startsIso}::timestamptz
        ) AS last_expense_day,
        (
          SELECT to_char(max(created_at) AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD')
          FROM auto_events
          WHERE auto_id = ${autoId}
            AND category_id IN ('diagnostics', 'tires', 'improvement', 'tuning', 'detailing')
            AND created_at >= (${startsIso}::timestamptz - interval '14 days')
            AND created_at < ${startsIso}::timestamptz
        ) AS last_additional_day,
        (
          SELECT to_char(max(created_at) AT TIME ZONE 'Europe/Moscow', 'YYYY-MM-DD')
          FROM auto_events
          WHERE auto_id = ${autoId}
            AND category_id IN ('documents', 'travel', 'photoshoot', 'milestone', 'other')
            AND created_at >= (${startsIso}::timestamptz - interval '14 days')
            AND created_at < ${startsIso}::timestamptz
        ) AS last_other_day
    `),
  ]);

  const preRow = preRes.rows[0];
  const calculated = calculateSeasonScore({
    targetPoints: season.targetPoints,
    fuelRecords: fuelRes.rows.map((r) => ({ day: r.day, hasAttachment: Boolean(r.has_attachment) })),
    manualExpenses: expenseRes.rows.map((r) => ({ day: r.day, hasAttachment: Boolean(r.has_attachment) })),
    events: eventRes.rows.map((r) => ({
      day: r.day,
      categoryId: r.category_id,
      hasAttachment: Boolean(r.has_attachment),
    })),
    manualMileageDays: mileageRes.rows.map((r) => r.day),
    lastCreditedDaysBeforeSeason: {
      fuel: preRow?.last_fuel_day ?? null,
      expenses: preRow?.last_expense_day ?? null,
      additionalWork: preRow?.last_additional_day ?? null,
      otherEvents: preRow?.last_other_day ?? null,
    },
  });

  return {
    eligible,
    ratingEnabled: Boolean(context.ratingEnabled),
    hasActiveOwnership,
    autoCreatedAt: context.autoCreatedAt,
    ...calculated,
  };
}

async function upsertAutoSeasonScore(
  db: DbExecutor,
  season: { id: string; startsAt: Date; endsAt: Date; targetPoints: number },
  autoId: string,
) {
  const computed = await computeAutoScoreForSeason(db, season, autoId);
  await db
    .insert(gamificationSeasonScore)
    .values({
      seasonId: season.id,
      autoId,
      eligible: computed.eligible,
      rawScoreTenths: computed.rawScoreTenths,
      seasonScore: computed.seasonScore,
      breakdown: computed.breakdown,
    })
    .onConflictDoUpdate({
      target: [gamificationSeasonScore.seasonId, gamificationSeasonScore.autoId],
      set: {
        eligible: computed.eligible,
        rawScoreTenths: computed.rawScoreTenths,
        seasonScore: computed.seasonScore,
        breakdown: computed.breakdown,
        updatedAt: new Date(),
      },
    });
  return computed;
}

export async function syncAutoCurrentSeasonScore(tx: Transaction, autoId: string, now = new Date()) {
  const season = await ensureCurrentSeason(tx, now);
  return upsertAutoSeasonScore(tx, season, autoId);
}

type RankedParticipant = {
  autoId: string;
  brandId: string;
  modelId: string;
  rawScoreTenths: number;
  globalRank: number;
  brandRank: number;
  modelRank: number;
  percentile: number;
};

function assignCompetitionRanks<T extends { rawScoreTenths: number }>(rows: readonly T[]): number[] {
  const ranks: number[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    if (i > 0 && rows[i].rawScoreTenths === rows[i - 1].rawScoreTenths) {
      ranks.push(ranks[i - 1]);
    } else {
      ranks.push(i + 1);
    }
  }
  return ranks;
}

/**
 * Automatically closes any active seasons whose calendar end date has been reached.
 * Safe under concurrency via row locking (`FOR UPDATE SKIP LOCKED`) and idempotent unique keys.
 */
export async function closeEndedSeasons(now = new Date()): Promise<number> {
  const db = getDb();
  const ended = await db
    .select({ id: gamificationSeason.id })
    .from(gamificationSeason)
    .where(and(eq(gamificationSeason.status, 'active'), lte(gamificationSeason.endsAt, now)));

  if (ended.length === 0) return 0;

  let closedCount = 0;

  for (const { id: seasonId } of ended) {
    const didClose = await db.transaction(async (tx) => {
      const lockedRes = await tx.execute<{
        id: string;
        code: string;
        starts_at: Date;
        ends_at: Date;
        target_points: number;
      }>(sql`
        SELECT id, code, starts_at, ends_at, target_points
        FROM gamification_seasons
        WHERE id = ${seasonId} AND status = 'active' AND ends_at <= ${now.toISOString()}::timestamptz
        FOR UPDATE SKIP LOCKED
      `);
      const locked = lockedRes.rows[0];
      if (!locked) return false;

      const season = {
        id: locked.id,
        startsAt: new Date(locked.starts_at),
        endsAt: new Date(locked.ends_at),
        targetPoints: Number(locked.target_points),
      };

      const eligibleAutos = await tx
        .select({
          autoId: auto.id,
          brandId: auto.brandId,
          modelId: auto.modelId,
          autoCreatedAt: auto.createdAt,
        })
        .from(autoOwnership)
        .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
        .innerJoin(user, eq(user.id, autoOwnership.userId))
        .where(and(
          eq(autoOwnership.status, 'active'),
          eq(autoOwnership.ratingEnabled, true),
          lt(auto.createdAt, season.startsAt),
          lt(user.createdAt, season.startsAt),
        ));

      const scored: Array<{
        autoId: string;
        brandId: string;
        modelId: string;
        autoCreatedAt: Date;
        rawScoreTenths: number;
      }> = [];

      for (const participant of eligibleAutos) {
        const res = await upsertAutoSeasonScore(tx, season, participant.autoId);
        scored.push({
          autoId: participant.autoId,
          brandId: participant.brandId,
          modelId: participant.modelId,
          autoCreatedAt: participant.autoCreatedAt,
          rawScoreTenths: res.rawScoreTenths,
        });
      }

      scored.sort(
        (a, b) =>
          b.rawScoreTenths - a.rawScoreTenths ||
          a.autoCreatedAt.getTime() - b.autoCreatedAt.getTime() ||
          a.autoId.localeCompare(b.autoId),
      );

      const globalRanks = assignCompetitionRanks(scored);
      const totalParticipants = scored.length;

      const byBrand = new Map<string, typeof scored>();
      const byModel = new Map<string, typeof scored>();
      for (const entry of scored) {
        const bList = byBrand.get(entry.brandId) ?? [];
        bList.push(entry);
        byBrand.set(entry.brandId, bList);

        const mList = byModel.get(entry.modelId) ?? [];
        mList.push(entry);
        byModel.set(entry.modelId, mList);
      }

      const brandRankByAuto = new Map<string, { rank: number; total: number }>();
      for (const list of byBrand.values()) {
        const ranks = assignCompetitionRanks(list);
        list.forEach((entry, idx) => brandRankByAuto.set(entry.autoId, { rank: ranks[idx], total: list.length }));
      }

      const modelRankByAuto = new Map<string, { rank: number; total: number }>();
      for (const list of byModel.values()) {
        const ranks = assignCompetitionRanks(list);
        list.forEach((entry, idx) => modelRankByAuto.set(entry.autoId, { rank: ranks[idx], total: list.length }));
      }

      const ranked: RankedParticipant[] = scored.map((entry, idx) => {
        const globalRank = globalRanks[idx];
        const percentile = totalParticipants > 0
          ? Math.max(1, Math.min(100, Math.ceil((globalRank / totalParticipants) * 100)))
          : 100;
        return {
          autoId: entry.autoId,
          brandId: entry.brandId,
          modelId: entry.modelId,
          rawScoreTenths: entry.rawScoreTenths,
          globalRank,
          brandRank: brandRankByAuto.get(entry.autoId)?.rank ?? 1,
          modelRank: modelRankByAuto.get(entry.autoId)?.rank ?? 1,
          percentile,
        };
      });

      for (const item of ranked) {
        await tx
          .update(gamificationSeasonScore)
          .set({
            finalGlobalRank: item.globalRank,
            finalBrandRank: item.brandRank,
            finalModelRank: item.modelRank,
            finalPercentile: item.percentile,
          })
          .where(and(
            eq(gamificationSeasonScore.seasonId, season.id),
            eq(gamificationSeasonScore.autoId, item.autoId),
          ));

        const awards: Array<{ code: SeasonAwardCode; rank: number | null }> = [];
        if (item.rawScoreTenths >= 300) awards.push({ code: 'season_participant', rank: null });
        if (item.rawScoreTenths >= 600) awards.push({ code: 'season_active', rank: null });
        if (item.rawScoreTenths >= 1000) awards.push({ code: 'season_strong', rank: null });

        if (item.rawScoreTenths > 0) {
          if (totalParticipants >= TOP_10_MIN_PARTICIPANTS && item.percentile <= 10) {
            awards.push({ code: 'season_top_10', rank: item.globalRank });
          }
          if (totalParticipants >= TOP_1_MIN_PARTICIPANTS && item.percentile <= 1) {
            awards.push({ code: 'season_top_1', rank: item.globalRank });
          }
          if (totalParticipants >= CHAMPION_MIN_PARTICIPANTS && item.globalRank === 1) {
            awards.push({ code: 'season_champion', rank: 1 });
          }
          const brandTotal = brandRankByAuto.get(item.autoId)?.total ?? 0;
          if (brandTotal >= BRAND_AWARD_MIN_PARTICIPANTS && item.brandRank === 1) {
            awards.push({ code: 'season_brand_pride', rank: 1 });
          }
          const modelTotal = modelRankByAuto.get(item.autoId)?.total ?? 0;
          if (modelTotal >= MODEL_AWARD_MIN_PARTICIPANTS && item.modelRank === 1) {
            awards.push({ code: 'season_model_legend', rank: 1 });
          }
        }

        if (awards.length > 0) {
          const insertedAwards = await tx
            .insert(gamificationSeasonAward)
            .values(awards.map((award) => ({
              seasonId: season.id,
              autoId: item.autoId,
              code: award.code,
              xpAwarded: awardXpByCode.get(award.code) ?? 25,
              rank: award.rank,
            })))
            .onConflictDoNothing()
            .returning({
              code: gamificationSeasonAward.code,
              xpAwarded: gamificationSeasonAward.xpAwarded,
            });

          if (insertedAwards.length > 0) {
            await tx.insert(xpLedger).values(insertedAwards.map((award) => ({
              subjectType: 'auto' as const,
              autoId: item.autoId,
              userId: null,
              amount: award.xpAwarded,
              reason: 'achievement_unlock' as const,
              achievementCode: award.code,
              tier: null,
              periodYear: null,
            })));
          }
        }
      }

      await tx
        .update(gamificationSeason)
        .set({ status: 'closed', closedAt: now })
        .where(eq(gamificationSeason.id, season.id));

      return true;
    });

    if (didClose) closedCount += 1;
  }

  return closedCount;
}

async function assertUserHasAutoAccess(userId: string, autoId: string) {
  const [ownership] = await getDb()
    .select({ id: autoOwnership.id })
    .from(autoOwnership)
    .leftJoin(
      autoAccessMember,
      and(
        eq(autoAccessMember.ownershipId, autoOwnership.id),
        eq(autoAccessMember.userId, userId),
        eq(autoAccessMember.status, 'active'),
      ),
    )
    .where(and(
      eq(autoOwnership.autoId, autoId),
      or(
        eq(autoOwnership.userId, userId),
        and(eq(autoOwnership.status, 'active'), isNotNull(autoAccessMember.id)),
      ),
    ))
    .limit(1);
  if (!ownership) throw inaccessible();
}

async function ensureEligibleParticipantsHaveScores(
  db: ReturnType<typeof getDb>,
  season: { id: string; startsAt: Date; endsAt: Date; targetPoints: number },
) {
  const missing = await db
    .select({ autoId: auto.id })
    .from(autoOwnership)
    .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
    .innerJoin(user, eq(user.id, autoOwnership.userId))
    .leftJoin(
      gamificationSeasonScore,
      and(
        eq(gamificationSeasonScore.seasonId, season.id),
        eq(gamificationSeasonScore.autoId, auto.id),
      ),
    )
    .where(and(
      eq(autoOwnership.status, 'active'),
      eq(autoOwnership.ratingEnabled, true),
      lt(auto.createdAt, season.startsAt),
      lt(user.createdAt, season.startsAt),
      sql`${gamificationSeasonScore.id} is null`,
    ));

  for (const row of missing) {
    await upsertAutoSeasonScore(db, season, row.autoId);
  }
}

type RawLeaderboardRow = {
  autoId: string;
  brandId: string;
  brandName: string;
  modelId: string;
  modelName: string;
  productionYear: number | null;
  licensePlate: string;
  hasCover: boolean;
  rawScoreTenths: number;
  seasonScore: number;
  carXp: number;
  autoCreatedAt: Date;
};

async function loadActiveLeaderboardRows(
  db: ReturnType<typeof getDb>,
  season: { id: string; startsAt: Date; endsAt: Date; targetPoints: number },
): Promise<RawLeaderboardRow[]> {
  await ensureEligibleParticipantsHaveScores(db, season);

  const rows = await db
    .select({
      autoId: auto.id,
      brandId: auto.brandId,
      brandName: autoBrand.name,
      modelId: auto.modelId,
      modelName: autoModel.name,
      productionYear: auto.productionYear,
      licensePlate: autoOwnership.licensePlate,
      hasCover: sql<boolean>`${autoOwnership.coverImageId} is not null`,
      rawScoreTenths: gamificationSeasonScore.rawScoreTenths,
      seasonScore: gamificationSeasonScore.seasonScore,
      autoCreatedAt: auto.createdAt,
      carXp: sql<number>`
        coalesce((SELECT sum(${autoAchievement.xpAwarded}) FROM ${autoAchievement} WHERE ${autoAchievement.autoId} = ${auto.id} AND ${autoAchievement.revokedAt} IS NULL), 0)::int
        + coalesce((SELECT sum(${gamificationSeasonAward.xpAwarded}) FROM ${gamificationSeasonAward} WHERE ${gamificationSeasonAward.autoId} = ${auto.id}), 0)::int
      `,
    })
    .from(autoOwnership)
    .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
    .innerJoin(user, eq(user.id, autoOwnership.userId))
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
    .innerJoin(
      gamificationSeasonScore,
      and(
        eq(gamificationSeasonScore.seasonId, season.id),
        eq(gamificationSeasonScore.autoId, auto.id),
      ),
    )
    .where(and(
      eq(autoOwnership.status, 'active'),
      eq(autoOwnership.ratingEnabled, true),
      lt(auto.createdAt, season.startsAt),
      lt(user.createdAt, season.startsAt),
    ))
    .orderBy(desc(gamificationSeasonScore.rawScoreTenths), auto.createdAt, auto.id);

  return rows.map((row) => ({
    ...row,
    carXp: Number(row.carXp ?? 0),
  }));
}

function toLeaderboardEntries(rows: readonly RawLeaderboardRow[], currentAutoId: string): LeaderboardEntryDto[] {
  const ranks = assignCompetitionRanks(rows);
  return rows.map((row, idx) => {
    const level = getLevelInfo(row.carXp, 'auto');
    return {
      autoId: row.autoId,
      rank: ranks[idx],
      brand: row.brandName,
      model: row.modelName,
      productionYear: row.productionYear,
      licensePlate: row.licensePlate,
      hasCover: Boolean(row.hasCover),
      carLevel: level.level,
      carTitle: level.title,
      seasonScore: row.seasonScore,
      rawScoreTenths: row.rawScoreTenths,
      isCurrentAuto: row.autoId === currentAutoId,
    };
  });
}

function computeProjectedRank(
  rows: readonly Pick<RawLeaderboardRow, 'autoId' | 'rawScoreTenths' | 'autoCreatedAt'>[],
  candidate: { autoId: string; rawScoreTenths: number; autoCreatedAt: Date },
): { rank: number; total: number } {
  const combined = [...rows.filter((row) => row.autoId !== candidate.autoId), candidate];
  combined.sort(
    (a, b) =>
      b.rawScoreTenths - a.rawScoreTenths ||
      a.autoCreatedAt.getTime() - b.autoCreatedAt.getTime() ||
      a.autoId.localeCompare(b.autoId),
  );
  const ranks = assignCompetitionRanks(combined);
  const idx = combined.findIndex((row) => row.autoId === candidate.autoId);
  return {
    rank: idx >= 0 ? ranks[idx] : combined.length,
    total: combined.length,
  };
}

function buildSeasonSummary(
  season: { id: string; code: string; title: string; startsAt: Date; endsAt: Date; targetPoints: number },
  score: ScoreComputeResult,
  autoId: string,
  brandId: string,
  modelId: string,
  leaderboardRows: readonly RawLeaderboardRow[],
  now: Date,
): SeasonSummaryDto {
  const nextQuarter = getMoscowCalendarQuarter(new Date(season.endsAt.getTime() + 1000));

  const brandRows = leaderboardRows.filter((r) => r.brandId === brandId);
  const modelRows = leaderboardRows.filter((r) => r.modelId === modelId);

  const globalEntries = toLeaderboardEntries(leaderboardRows, autoId);
  const brandEntries = toLeaderboardEntries(brandRows, autoId);
  const modelEntries = toLeaderboardEntries(modelRows, autoId);

  const currentGlobal = globalEntries.find((e) => e.isCurrentAuto) ?? null;
  const currentBrand = brandEntries.find((e) => e.isCurrentAuto) ?? null;
  const currentModel = modelEntries.find((e) => e.isCurrentAuto) ?? null;

  const percentile = currentGlobal && globalEntries.length > 0
    ? Math.max(1, Math.min(100, Math.ceil((currentGlobal.rank / globalEntries.length) * 100)))
    : null;

  let projectedGlobalRank: number | null = null;
  let projectedBrandRank: number | null = null;
  let projectedModelRank: number | null = null;
  let projectedPercentile: number | null = null;

  if (score.hasActiveOwnership && score.eligible && !score.ratingEnabled && currentGlobal === null) {
    const candidate = {
      autoId,
      rawScoreTenths: score.rawScoreTenths,
      autoCreatedAt: score.autoCreatedAt ?? now,
    };
    const projectedGlobal = computeProjectedRank(leaderboardRows, candidate);
    const projectedBrand = computeProjectedRank(brandRows, candidate);
    const projectedModel = computeProjectedRank(modelRows, candidate);
    projectedGlobalRank = projectedGlobal.rank;
    projectedBrandRank = projectedBrand.rank;
    projectedModelRank = projectedModel.rank;
    projectedPercentile = projectedGlobal.total > 0
      ? Math.max(1, Math.min(100, Math.ceil((projectedGlobal.rank / projectedGlobal.total) * 100)))
      : null;
  }

  let ineligibleReason: SeasonIneligibleReason = null;
  if (!score.hasActiveOwnership) {
    ineligibleReason = 'archived';
  } else if (!score.eligible) {
    ineligibleReason = 'registered_after_start';
  }

  return {
    seasonId: season.id,
    code: season.code,
    title: season.title,
    startsAt: season.startsAt.toISOString(),
    endsAt: season.endsAt.toISOString(),
    daysRemaining: daysBetween(now, season.endsAt),
    targetPoints: season.targetPoints,
    rawScoreTenths: score.rawScoreTenths,
    seasonScore: score.seasonScore,
    statusLabel: seasonScoreLabel(score.seasonScore),
    ratingEnabled: score.ratingEnabled,
    eligible: score.eligible,
    ineligibleReason,
    nextSeasonTitle: nextQuarter.title,
    nextSeasonStartsAt: nextQuarter.startsAt.toISOString(),
    globalRank: currentGlobal?.rank ?? null,
    globalParticipants: globalEntries.length,
    brandRank: currentBrand?.rank ?? null,
    brandParticipants: brandEntries.length,
    modelRank: currentModel?.rank ?? null,
    modelParticipants: modelEntries.length,
    percentile,
    projectedGlobalRank,
    projectedBrandRank,
    projectedModelRank,
    projectedPercentile,
    breakdown: score.breakdown,
  };
}

export async function getAutoSeasonSummary(userId: string, autoId: string): Promise<SeasonSummaryDto> {
  await assertUserHasAutoAccess(userId, autoId);
  const now = new Date();
  await closeEndedSeasons(now);

  const db = getDb();
  const season = await ensureCurrentSeason(db, now);
  const [autoMeta] = await db
    .select({ brandId: auto.brandId, modelId: auto.modelId })
    .from(auto)
    .where(eq(auto.id, autoId))
    .limit(1);
  if (!autoMeta) throw inaccessible();

  const score = await upsertAutoSeasonScore(db, season, autoId);
  const leaderboardRows = await loadActiveLeaderboardRows(db, season);

  return buildSeasonSummary(season, score, autoId, autoMeta.brandId, autoMeta.modelId, leaderboardRows, now);
}

export async function getSeasonLeaderboardPage(userId: string, autoId: string): Promise<SeasonLeaderboardPageDto> {
  await assertUserHasAutoAccess(userId, autoId);
  const now = new Date();
  await closeEndedSeasons(now);

  const db = getDb();
  const season = await ensureCurrentSeason(db, now);

  const [autoMeta] = await db
    .select({
      brandId: auto.brandId,
      brandName: autoBrand.name,
      modelId: auto.modelId,
      modelName: autoModel.name,
    })
    .from(auto)
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
    .where(eq(auto.id, autoId))
    .limit(1);
  if (!autoMeta) throw inaccessible();

  const score = await upsertAutoSeasonScore(db, season, autoId);
  const [leaderboardRows, trophyRows] = await Promise.all([
    loadActiveLeaderboardRows(db, season),
    db
      .select({
        seasonCode: gamificationSeason.code,
        seasonTitle: gamificationSeason.title,
        code: gamificationSeasonAward.code,
        xpAwarded: gamificationSeasonAward.xpAwarded,
        rank: gamificationSeasonAward.rank,
        awardedAt: gamificationSeasonAward.awardedAt,
      })
      .from(gamificationSeasonAward)
      .innerJoin(gamificationSeason, eq(gamificationSeason.id, gamificationSeasonAward.seasonId))
      .where(eq(gamificationSeasonAward.autoId, autoId))
      .orderBy(desc(gamificationSeason.endsAt), desc(gamificationSeasonAward.xpAwarded)),
  ]);

  const summary = buildSeasonSummary(season, score, autoId, autoMeta.brandId, autoMeta.modelId, leaderboardRows, now);
  const global = toLeaderboardEntries(leaderboardRows, autoId);
  const brand = toLeaderboardEntries(
    leaderboardRows.filter((r) => r.brandId === autoMeta.brandId),
    autoId,
  );
  const model = toLeaderboardEntries(
    leaderboardRows.filter((r) => r.modelId === autoMeta.modelId),
    autoId,
  );

  const trophies: SeasonTrophyDto[] = trophyRows.map((row) => ({
    seasonCode: row.seasonCode,
    seasonTitle: row.seasonTitle,
    code: row.code,
    title: seasonAwardTitle(row.code),
    xpAwarded: row.xpAwarded,
    rank: row.rank,
    awardedAt: row.awardedAt.toISOString(),
  }));

  return {
    season: summary,
    brandName: autoMeta.brandName,
    modelName: autoMeta.modelName,
    global,
    brand,
    model,
    trophies,
  };
}

/**
 * Публичная карточка участника квартального рейтинга.
 * Доступна только для автомобилей с включённым opt-in (`ratingEnabled = true`).
 * Не возвращает VIN, конкретные работы/записи, суммы расходов или чеки.
 */
export async function getRatingParticipantCard(targetAutoId: string): Promise<RatingParticipantCardDto> {
  const now = new Date();
  await closeEndedSeasons(now);

  const db = getDb();
  const [target] = await db
    .select({
      autoId: auto.id,
      ownershipId: autoOwnership.id,
      brand: autoBrand.name,
      model: autoModel.name,
      productionYear: auto.productionYear,
      licensePlate: autoOwnership.licensePlate,
      hasCover: sql<boolean>`${autoOwnership.coverImageId} is not null`,
      startedAt: autoOwnership.startedAt,
      createdAt: auto.createdAt,
    })
    .from(autoOwnership)
    .innerJoin(auto, eq(auto.id, autoOwnership.autoId))
    .innerJoin(autoBrand, eq(autoBrand.id, auto.brandId))
    .innerJoin(autoModel, eq(autoModel.id, auto.modelId))
    .where(and(
      eq(autoOwnership.autoId, targetAutoId),
      eq(autoOwnership.status, 'active'),
      eq(autoOwnership.ratingEnabled, true),
    ))
    .limit(1);

  if (!target) throw inaccessible();

  const season = await ensureCurrentSeason(db, now);
  const [existingScore] = await db
    .select({
      seasonScore: gamificationSeasonScore.seasonScore,
      rawScoreTenths: gamificationSeasonScore.rawScoreTenths,
    })
    .from(gamificationSeasonScore)
    .where(and(
      eq(gamificationSeasonScore.seasonId, season.id),
      eq(gamificationSeasonScore.autoId, targetAutoId),
    ))
    .limit(1);

  const score = existingScore ?? await upsertAutoSeasonScore(db, season, targetAutoId);

  const [leaderboardRows, statsRes, achievementRows, trophyRows] = await Promise.all([
    loadActiveLeaderboardRows(db, season),
    db.execute<{
      events_count: number;
      fuel_count: number;
      manual_expenses_count: number;
      manual_mileage_count: number;
      earliest_date: string | null;
    }>(sql`
      SELECT
        (SELECT count(*)::int FROM auto_events WHERE ownership_id = ${target.ownershipId}) AS events_count,
        (SELECT count(*)::int FROM fuel_records WHERE ownership_id = ${target.ownershipId}) AS fuel_count,
        (SELECT count(*)::int FROM expenses WHERE ownership_id = ${target.ownershipId} AND source = 'manual') AS manual_expenses_count,
        (SELECT count(*)::int FROM mileage_records WHERE ownership_id = ${target.ownershipId} AND source = 'manual') AS manual_mileage_count,
        (
          SELECT min(d)::text
          FROM (
            SELECT ${target.startedAt}::date AS d
            UNION ALL
            SELECT min(event_date) AS d FROM auto_events WHERE ownership_id = ${target.ownershipId}
            UNION ALL
            SELECT min((refueled_at AT TIME ZONE 'Europe/Moscow')::date) AS d FROM fuel_records WHERE ownership_id = ${target.ownershipId}
            UNION ALL
            SELECT min(expense_date) AS d FROM expenses WHERE ownership_id = ${target.ownershipId}
            UNION ALL
            SELECT min(recorded_at) AS d FROM mileage_records WHERE ownership_id = ${target.ownershipId}
          ) dates
          WHERE d IS NOT NULL
        ) AS earliest_date
    `),
    db
      .select({
        code: autoAchievement.code,
        tier: autoAchievement.tier,
        periodYear: autoAchievement.periodYear,
        xpAwarded: autoAchievement.xpAwarded,
        unlockedAt: autoAchievement.unlockedAt,
      })
      .from(autoAchievement)
      .where(and(
        eq(autoAchievement.autoId, targetAutoId),
        isNull(autoAchievement.revokedAt),
      ))
      .orderBy(desc(autoAchievement.unlockedAt)),
    db
      .select({
        seasonCode: gamificationSeason.code,
        seasonTitle: gamificationSeason.title,
        code: gamificationSeasonAward.code,
        xpAwarded: gamificationSeasonAward.xpAwarded,
        rank: gamificationSeasonAward.rank,
        awardedAt: gamificationSeasonAward.awardedAt,
      })
      .from(gamificationSeasonAward)
      .innerJoin(gamificationSeason, eq(gamificationSeason.id, gamificationSeasonAward.seasonId))
      .where(eq(gamificationSeasonAward.autoId, targetAutoId))
      .orderBy(desc(gamificationSeason.endsAt), desc(gamificationSeasonAward.xpAwarded)),
  ]);

  const globalEntries = toLeaderboardEntries(leaderboardRows, targetAutoId);
  const currentRank = globalEntries.find((entry) => entry.isCurrentAuto)?.rank ?? null;

  const stats = statsRes.rows[0];
  const totalRecordsCount =
    Number(stats?.events_count ?? 0) +
    Number(stats?.fuel_count ?? 0) +
    Number(stats?.manual_expenses_count ?? 0) +
    Number(stats?.manual_mileage_count ?? 0);

  const journalStartedAt = stats?.earliest_date ?? target.startedAt ?? null;
  const startDateMs = journalStartedAt ? Date.parse(`${journalStartedAt}T00:00:00Z`) : target.createdAt.getTime();
  const daysTracked = Number.isFinite(startDateMs)
    ? Math.max(1, Math.floor((now.getTime() - startDateMs) / 86_400_000) + 1)
    : 1;

  const carXp =
    achievementRows.reduce((acc, row) => acc + Number(row.xpAwarded ?? 0), 0) +
    trophyRows.reduce((acc, row) => acc + Number(row.xpAwarded ?? 0), 0);
  const level = getLevelInfo(carXp, 'auto');

  const unlockedAchievements: RatingParticipantAchievementDto[] = achievementRows.map((row) => ({
    code: row.code,
    title: achievementTitleByCode(row.code),
    tier: row.tier ?? null,
    periodYear: row.periodYear ?? null,
    xpAwarded: row.xpAwarded,
    unlockedAt: row.unlockedAt.toISOString(),
  }));

  const seasonTrophies: SeasonTrophyDto[] = trophyRows.map((row) => ({
    seasonCode: row.seasonCode,
    seasonTitle: row.seasonTitle,
    code: row.code,
    title: seasonAwardTitle(row.code),
    xpAwarded: row.xpAwarded,
    rank: row.rank,
    awardedAt: row.awardedAt.toISOString(),
  }));

  return {
    autoId: target.autoId,
    brand: target.brand,
    model: target.model,
    productionYear: target.productionYear,
    licensePlate: target.licensePlate,
    hasCover: Boolean(target.hasCover),
    carLevel: level.level,
    carTitle: level.title,
    carXp,
    seasonTitle: season.title,
    seasonScore: score.seasonScore,
    rawScoreTenths: score.rawScoreTenths,
    globalRank: currentRank,
    totalRecordsCount,
    journalStartedAt,
    daysTracked,
    unlockedAchievements,
    seasonTrophies,
  };
}

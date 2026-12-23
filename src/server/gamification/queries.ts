import 'server-only';

import { and, desc, eq, isNotNull, isNull, or } from 'drizzle-orm';

import {
  achievementTierLabels,
  achievementTitleByCode,
  autoPeriodicAchievements,
  autoTieredAchievements,
  autoUniqueAchievements,
  getLevelInfo,
  rarityForXp,
  userPeriodicAchievements,
  userUniqueAchievements,
  type AchievementItemDto,
  type AchievementTier,
  type GamificationCollectionDto,
  type GamificationSummaryDto,
} from '@/entities/gamification';
import { getDb } from '@/server/db';
import { autoAccessMember, autoAchievement, autoOwnership, gamificationSeasonAward, userAchievement } from '@/server/db/schema';
import { inaccessible } from '@/server/garage/access';
import { moscowTimeZone } from '@/shared/lib/calendar-date';

import { autoTieredProgress, autoUniqueProgress, userUniqueProgress } from './evaluator';
import {
  getAutoGamificationMetrics,
  getUserGamificationMetrics,
  type AutoDetailsForGamification,
  type AutoGamificationMetrics,
  type UserGamificationMetrics,
} from './metrics';

function currentMoscowYear() {
  return Number(new Intl.DateTimeFormat('en-CA', { timeZone: moscowTimeZone, year: 'numeric' }).format(new Date()));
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

type StoredAutoUnlock = {
  code: string;
  tier: AchievementTier | null;
  periodYear: number | null;
  xpAwarded: number;
  unlockedAt: Date;
};

type StoredUserUnlock = {
  code: string;
  periodYear: number | null;
  xpAwarded: number;
  unlockedAt: Date;
};

function formatUnlockTitle(code: string, tier: AchievementTier | null, periodYear: number | null) {
  const base = achievementTitleByCode(code);
  if (tier) return `${base} (${achievementTierLabels[tier]})`;
  if (periodYear) return `${base} (${periodYear})`;
  return base;
}

function pickNextUp(items: readonly AchievementItemDto[]): GamificationSummaryDto['nextUp'] {
  const candidates = items
    .filter((item) => (!item.unlocked || item.nextTier !== null) && item.targetValue > 0)
    .map((item) => {
      const clamped = Math.min(item.currentValue, item.targetValue);
      const ratio = clamped / item.targetValue;
      return { item, ratio };
    })
    .sort((a, b) => b.ratio - a.ratio || a.item.targetValue - b.item.targetValue);

  const top = candidates[0]?.item;
  if (!top) return null;
  return {
    code: top.code,
    title: top.nextTier ? `${top.title} (${achievementTierLabels[top.nextTier]})` : top.title,
    currentValue: Math.min(top.currentValue, top.targetValue),
    targetValue: top.targetValue,
    unitLabel: top.unitLabel,
    xp: top.xp,
  };
}

function buildAutoItems(
  metrics: AutoGamificationMetrics,
  unlocks: readonly StoredAutoUnlock[],
  year: number,
): { items: AchievementItemDto[]; unlockedCount: number; totalCount: number } {
  const uniqueMap = new Map<string, StoredAutoUnlock>();
  const tieredMap = new Map<string, StoredAutoUnlock>();
  const periodicByCode = new Map<string, StoredAutoUnlock[]>();

  for (const row of unlocks) {
    if (row.tier) {
      tieredMap.set(`${row.code}:${row.tier}`, row);
    } else if (row.periodYear) {
      const arr = periodicByCode.get(row.code) ?? [];
      arr.push(row);
      periodicByCode.set(row.code, arr);
    } else {
      uniqueMap.set(row.code, row);
    }
  }

  const items: AchievementItemDto[] = [];
  let totalCount = 0;
  let unlockedCount = 0;

  for (const def of autoUniqueAchievements) {
    totalCount += 1;
    const unlock = uniqueMap.get(def.code);
    if (unlock) unlockedCount += 1;
    const rawValue = autoUniqueProgress(def.code, metrics);
    items.push({
      scope: 'auto',
      kind: 'unique',
      code: def.code,
      title: def.title,
      description: def.description,
      rarity: def.rarity,
      xp: def.xp,
      unlocked: Boolean(unlock),
      unlockedAt: unlock ? unlock.unlockedAt.toISOString() : null,
      currentValue: unlock ? def.target : Math.min(rawValue, def.target),
      targetValue: def.target,
      unitLabel: def.unitLabel,
      currentTier: null,
      nextTier: null,
    });
  }

  for (const def of autoTieredAchievements) {
    totalCount += def.tiers.length;
    const rawValue = autoTieredProgress(def.code, metrics);
    const tiers = def.tiers.map((tierDef) => {
      const unlock = tieredMap.get(`${def.code}:${tierDef.tier}`);
      if (unlock) unlockedCount += 1;
      return {
        tier: tierDef.tier,
        target: tierDef.target,
        xp: tierDef.xp,
        unlocked: Boolean(unlock),
        unlockedAt: unlock ? unlock.unlockedAt.toISOString() : null,
      };
    });

    const highestUnlocked = [...tiers].reverse().find((t) => t.unlocked) ?? null;
    const nextTierEntry = tiers.find((t) => !t.unlocked) ?? null;
    const activeTarget = nextTierEntry ?? tiers[tiers.length - 1];

    items.push({
      scope: 'auto',
      kind: 'tiered',
      code: def.code,
      title: def.title,
      description: def.description,
      rarity: rarityForXp(activeTarget.xp),
      xp: activeTarget.xp,
      unlocked: Boolean(highestUnlocked),
      unlockedAt: highestUnlocked?.unlockedAt ?? null,
      currentValue: rawValue,
      targetValue: activeTarget.target,
      unitLabel: def.unitLabel,
      currentTier: highestUnlocked?.tier ?? null,
      nextTier: nextTierEntry?.tier ?? null,
      tiers,
    });
  }

  const currentYearMonths = metrics.activeMonthsByYear[year] ?? 0;
  for (const def of autoPeriodicAchievements) {
    totalCount += 1;
    const rows = periodicByCode.get(def.code) ?? [];
    const currentYearUnlock = rows.find((r) => r.periodYear === year) ?? null;
    if (currentYearUnlock) unlockedCount += 1;
    const unlockedYears = rows
      .map((r) => r.periodYear)
      .filter((y): y is number => y !== null)
      .sort((a, b) => b - a);

    items.push({
      scope: 'auto',
      kind: 'periodic',
      code: def.code,
      title: def.title,
      description: def.description,
      rarity: def.rarity,
      xp: def.xp,
      unlocked: Boolean(currentYearUnlock),
      unlockedAt: currentYearUnlock ? currentYearUnlock.unlockedAt.toISOString() : null,
      currentValue: currentYearUnlock ? def.targetMonths : Math.min(currentYearMonths, def.targetMonths),
      targetValue: def.targetMonths,
      unitLabel: def.unitLabel,
      currentTier: null,
      nextTier: null,
      unlockedYears,
      currentYear: year,
    });
  }

  return { items, unlockedCount, totalCount };
}

function buildUserItems(
  metrics: UserGamificationMetrics,
  unlocks: readonly StoredUserUnlock[],
  year: number,
): { items: AchievementItemDto[]; unlockedCount: number; totalCount: number } {
  const uniqueMap = new Map<string, StoredUserUnlock>();
  const periodicByCode = new Map<string, StoredUserUnlock[]>();

  for (const row of unlocks) {
    if (row.periodYear) {
      const arr = periodicByCode.get(row.code) ?? [];
      arr.push(row);
      periodicByCode.set(row.code, arr);
    } else {
      uniqueMap.set(row.code, row);
    }
  }

  const items: AchievementItemDto[] = [];
  let totalCount = 0;
  let unlockedCount = 0;

  for (const def of userUniqueAchievements) {
    totalCount += 1;
    const unlock = uniqueMap.get(def.code);
    if (unlock) unlockedCount += 1;
    const rawValue = userUniqueProgress(def.code, metrics);
    items.push({
      scope: 'user',
      kind: 'unique',
      code: def.code,
      title: def.title,
      description: def.description,
      rarity: def.rarity,
      xp: def.xp,
      unlocked: Boolean(unlock),
      unlockedAt: unlock ? unlock.unlockedAt.toISOString() : null,
      currentValue: unlock ? def.target : Math.min(rawValue, def.target),
      targetValue: def.target,
      unitLabel: def.unitLabel,
      currentTier: null,
      nextTier: null,
    });
  }

  const currentYearMonths = metrics.activeMonthsByYear[year] ?? 0;
  for (const def of userPeriodicAchievements) {
    totalCount += 1;
    const rows = periodicByCode.get(def.code) ?? [];
    const currentYearUnlock = rows.find((r) => r.periodYear === year) ?? null;
    if (currentYearUnlock) unlockedCount += 1;
    const unlockedYears = rows
      .map((r) => r.periodYear)
      .filter((y): y is number => y !== null)
      .sort((a, b) => b - a);

    items.push({
      scope: 'user',
      kind: 'periodic',
      code: def.code,
      title: def.title,
      description: def.description,
      rarity: def.rarity,
      xp: def.xp,
      unlocked: Boolean(currentYearUnlock),
      unlockedAt: currentYearUnlock ? currentYearUnlock.unlockedAt.toISOString() : null,
      currentValue: currentYearUnlock ? def.targetMonths : Math.min(currentYearMonths, def.targetMonths),
      targetValue: def.targetMonths,
      unitLabel: def.unitLabel,
      currentTier: null,
      nextTier: null,
      unlockedYears,
      currentYear: year,
    });
  }

  return { items, unlockedCount, totalCount };
}

async function loadAutoGamificationData(autoId: string, preloadedAuto?: AutoDetailsForGamification) {
  const db = getDb();
  const [metrics, unlocks, seasonAwardRows] = await Promise.all([
    getAutoGamificationMetrics(db, autoId, preloadedAuto),
    db.select({
      code: autoAchievement.code,
      tier: autoAchievement.tier,
      periodYear: autoAchievement.periodYear,
      xpAwarded: autoAchievement.xpAwarded,
      unlockedAt: autoAchievement.unlockedAt,
    })
      .from(autoAchievement)
      .where(and(eq(autoAchievement.autoId, autoId), isNull(autoAchievement.revokedAt)))
      .orderBy(desc(autoAchievement.unlockedAt)),
    db.select({ xpAwarded: gamificationSeasonAward.xpAwarded })
      .from(gamificationSeasonAward)
      .where(eq(gamificationSeasonAward.autoId, autoId)),
  ]);

  const totalXp =
    unlocks.reduce((sum, row) => sum + row.xpAwarded, 0) +
    seasonAwardRows.reduce((sum, row) => sum + row.xpAwarded, 0);
  const year = currentMoscowYear();
  const { items, unlockedCount, totalCount } = buildAutoItems(metrics, unlocks, year);

  const summary: GamificationSummaryDto = {
    level: getLevelInfo(totalXp, 'auto'),
    unlockedCount,
    totalCount,
    recentUnlocks: unlocks.slice(0, 3).map((row) => ({
      code: row.code,
      tier: row.tier,
      periodYear: row.periodYear,
      title: formatUnlockTitle(row.code, row.tier, row.periodYear),
      xp: row.xpAwarded,
      unlockedAt: row.unlockedAt.toISOString(),
    })),
    nextUp: pickNextUp(items),
  };

  return { summary, items };
}

async function loadUserGamificationData(userId: string) {
  const db = getDb();
  const [metrics, unlocks] = await Promise.all([
    getUserGamificationMetrics(db, userId),
    db.select({
      code: userAchievement.code,
      periodYear: userAchievement.periodYear,
      xpAwarded: userAchievement.xpAwarded,
      unlockedAt: userAchievement.unlockedAt,
    })
      .from(userAchievement)
      .where(and(eq(userAchievement.userId, userId), isNull(userAchievement.revokedAt)))
      .orderBy(desc(userAchievement.unlockedAt)),
  ]);

  const totalXp = unlocks.reduce((sum, row) => sum + row.xpAwarded, 0);
  const year = currentMoscowYear();
  const { items, unlockedCount, totalCount } = buildUserItems(metrics, unlocks, year);

  const summary: GamificationSummaryDto = {
    level: getLevelInfo(totalXp, 'user'),
    unlockedCount,
    totalCount,
    recentUnlocks: unlocks.slice(0, 3).map((row) => ({
      code: row.code,
      tier: null,
      periodYear: row.periodYear,
      title: formatUnlockTitle(row.code, null, row.periodYear),
      xp: row.xpAwarded,
      unlockedAt: row.unlockedAt.toISOString(),
    })),
    nextUp: pickNextUp(items),
  };

  return { summary, items };
}

export async function getAutoGamificationSummary(
  userId: string,
  autoId: string,
  verifiedAuto?: AutoDetailsForGamification,
): Promise<GamificationSummaryDto> {
  if (!verifiedAuto) await assertUserHasAutoAccess(userId, autoId);
  const { summary } = await loadAutoGamificationData(autoId, verifiedAuto);
  return summary;
}

export async function getUserGamificationSummary(userId: string): Promise<GamificationSummaryDto> {
  const { summary } = await loadUserGamificationData(userId);
  return summary;
}

export async function getGamificationCollection(
  userId: string,
  autoId: string,
  verifiedAuto?: AutoDetailsForGamification,
): Promise<GamificationCollectionDto> {
  if (!verifiedAuto) await assertUserHasAutoAccess(userId, autoId);
  const [autoData, userData] = await Promise.all([
    loadAutoGamificationData(autoId, verifiedAuto),
    loadUserGamificationData(userId),
  ]);
  return { auto: autoData, user: userData };
}

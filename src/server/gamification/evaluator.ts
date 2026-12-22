import 'server-only';

import {
  achievementTierLabels,
  autoPeriodicAchievements,
  autoTieredAchievements,
  autoUniqueAchievements,
  userPeriodicAchievements,
  userUniqueAchievements,
  type AchievementTier,
  type AutoTieredAchievementCode,
  type AutoUniqueAchievementCode,
  type UnlockedAchievementDto,
  type UserUniqueAchievementCode,
} from '@/entities/gamification';
import type { Transaction } from '@/server/db';
import { autoAchievement, userAchievement, xpLedger } from '@/server/db/schema';

import {
  getAutoGamificationMetrics,
  getUserGamificationMetrics,
  type AutoGamificationMetrics,
  type UserGamificationMetrics,
} from './metrics';
import { syncAutoCurrentSeasonScore } from './season';

export function autoUniqueProgress(code: AutoUniqueAchievementCode, m: AutoGamificationMetrics): number {
  switch (code) {
    case 'auto_registered': return m.hasAuto ? 1 : 0;
    case 'first_event': return m.eventDays > 0 ? 1 : 0;
    case 'first_fuel': return m.fuelDays > 0 ? 1 : 0;
    case 'first_manual_expense': return m.manualExpenseDays > 0 ? 1 : 0;
    case 'all_four_sources': return m.sourcesUsedCount;
    case 'auto_in_details': return m.detailsFilledCount;
    case 'first_maintenance': return m.maintenanceDays > 0 ? 1 : 0;
    case 'first_self_service': return m.hasSelfService ? 1 : 0;
    case 'first_detailed_event': return m.detailedEventDays > 0 ? 1 : 0;
    case 'first_fuel_calculation': return m.hasFuelCalculation ? 1 : 0;
    case 'first_cost_per_km': return m.hasCostPerKm ? 1 : 0;
  }
}

export function autoTieredProgress(code: AutoTieredAchievementCode, m: AutoGamificationMetrics): number {
  switch (code) {
    case 'history_keeper': return m.activeMonthsCount;
    case 'consistency': return m.maxConsecutiveMonths;
    case 'chronicler': return m.eventDays;
    case 'fuel_diary': return m.fuelDays;
    case 'financial_control': return m.manualExpenseDays;
    case 'odometer_control': return m.odometerMonths;
    case 'service_chronicle': return m.maintenanceDays;
    case 'detail_master': return m.detailedEventDays;
    case 'diverse_history': return m.distinctCategoriesExclOther;
    case 'active_auto': return m.activeDays;
  }
}

export function userUniqueProgress(code: UserUniqueAchievementCode, m: UserGamificationMetrics): number {
  switch (code) {
    case 'user_first_auto': return m.autoCount > 0 ? 1 : 0;
    case 'user_first_record': return m.activeDays > 0 ? 1 : 0;
    case 'user_all_four_sources': return m.sourcesUsedCount;
    case 'user_two_autos': return m.activeAutosWith3Days;
    case 'user_three_autos': return m.activeAutosWith3Days;
    case 'user_active_1m':
    case 'user_active_3m':
    case 'user_active_6m':
    case 'user_active_12m':
    case 'user_active_24m':
    case 'user_active_60m':
      return m.activeMonthsCount;
    case 'user_active_100d':
    case 'user_active_365d':
      return m.activeDays;
    case 'user_service_10d': return m.serviceDays;
    case 'user_long_term_auto': return m.maxActiveMonthsSingleAuto;
  }
}

type AutoUnlockCandidate = {
  code: string;
  tier: AchievementTier | null;
  periodYear: number | null;
  xp: number;
  title: string;
};

type UserUnlockCandidate = {
  code: string;
  periodYear: number | null;
  xp: number;
  title: string;
};

function collectAutoCandidates(m: AutoGamificationMetrics): AutoUnlockCandidate[] {
  if (!m.hasAuto) return [];
  const list: AutoUnlockCandidate[] = [];

  for (const def of autoUniqueAchievements) {
    if (autoUniqueProgress(def.code, m) >= def.target) {
      list.push({ code: def.code, tier: null, periodYear: null, xp: def.xp, title: def.title });
    }
  }

  for (const def of autoTieredAchievements) {
    const value = autoTieredProgress(def.code, m);
    for (const tierDef of def.tiers) {
      if (value >= tierDef.target) {
        list.push({
          code: def.code,
          tier: tierDef.tier,
          periodYear: null,
          xp: tierDef.xp,
          title: `${def.title} (${achievementTierLabels[tierDef.tier]})`,
        });
      }
    }
  }

  for (const [yearStr, monthsCount] of Object.entries(m.activeMonthsByYear)) {
    const year = Number(yearStr);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) continue;
    for (const def of autoPeriodicAchievements) {
      if (monthsCount >= def.targetMonths) {
        list.push({
          code: def.code,
          tier: null,
          periodYear: year,
          xp: def.xp,
          title: `${def.title} (${year})`,
        });
      }
    }
  }

  return list;
}

function collectUserCandidates(m: UserGamificationMetrics): UserUnlockCandidate[] {
  const list: UserUnlockCandidate[] = [];

  for (const def of userUniqueAchievements) {
    if (userUniqueProgress(def.code, m) >= def.target) {
      list.push({ code: def.code, periodYear: null, xp: def.xp, title: def.title });
    }
  }

  for (const [yearStr, monthsCount] of Object.entries(m.activeMonthsByYear)) {
    const year = Number(yearStr);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) continue;
    for (const def of userPeriodicAchievements) {
      if (monthsCount >= def.targetMonths) {
        list.push({
          code: def.code,
          periodYear: year,
          xp: def.xp,
          title: `${def.title} (${year})`,
        });
      }
    }
  }

  return list;
}

export async function evaluateGamification(
  tx: Transaction,
  { userId, autoId }: { userId: string; autoId: string },
): Promise<UnlockedAchievementDto[]> {
  const autoMetrics = await getAutoGamificationMetrics(tx, autoId);
  const userMetrics = await getUserGamificationMetrics(tx, userId);

  const autoCandidates = collectAutoCandidates(autoMetrics);
  const userCandidates = collectUserCandidates(userMetrics);
  const unlocked: UnlockedAchievementDto[] = [];

  if (autoCandidates.length > 0) {
    const titleByKey = new Map(
      autoCandidates.map((c) => [`${c.code}:${c.tier ?? ''}:${c.periodYear ?? 0}`, c.title]),
    );
    const inserted = await tx.insert(autoAchievement)
      .values(autoCandidates.map((c) => ({
        autoId,
        code: c.code,
        tier: c.tier,
        periodYear: c.periodYear,
        xpAwarded: c.xp,
        unlockedByUserId: userId,
      })))
      .onConflictDoNothing()
      .returning({
        code: autoAchievement.code,
        tier: autoAchievement.tier,
        periodYear: autoAchievement.periodYear,
        xpAwarded: autoAchievement.xpAwarded,
      });

    if (inserted.length > 0) {
      await tx.insert(xpLedger).values(inserted.map((row) => ({
        subjectType: 'auto' as const,
        autoId,
        userId: null,
        amount: row.xpAwarded,
        reason: 'achievement_unlock' as const,
        achievementCode: row.code,
        tier: row.tier,
        periodYear: row.periodYear,
      })));

      for (const row of inserted) {
        const key = `${row.code}:${row.tier ?? ''}:${row.periodYear ?? 0}`;
        unlocked.push({
          scope: 'auto',
          code: row.code,
          tier: row.tier,
          periodYear: row.periodYear,
          title: titleByKey.get(key) ?? row.code,
          xp: row.xpAwarded,
        });
      }
    }
  }

  if (userCandidates.length > 0) {
    const titleByKey = new Map(
      userCandidates.map((c) => [`${c.code}:${c.periodYear ?? 0}`, c.title]),
    );
    const inserted = await tx.insert(userAchievement)
      .values(userCandidates.map((c) => ({
        userId,
        code: c.code,
        periodYear: c.periodYear,
        xpAwarded: c.xp,
      })))
      .onConflictDoNothing()
      .returning({
        code: userAchievement.code,
        periodYear: userAchievement.periodYear,
        xpAwarded: userAchievement.xpAwarded,
      });

    if (inserted.length > 0) {
      await tx.insert(xpLedger).values(inserted.map((row) => ({
        subjectType: 'user' as const,
        autoId: null,
        userId,
        amount: row.xpAwarded,
        reason: 'achievement_unlock' as const,
        achievementCode: row.code,
        tier: null,
        periodYear: row.periodYear,
      })));

      for (const row of inserted) {
        const key = `${row.code}:${row.periodYear ?? 0}`;
        unlocked.push({
          scope: 'user',
          code: row.code,
          tier: null,
          periodYear: row.periodYear,
          title: titleByKey.get(key) ?? row.code,
          xp: row.xpAwarded,
        });
      }
    }
  }

  await syncAutoCurrentSeasonScore(tx, autoId);

  return unlocked;
}

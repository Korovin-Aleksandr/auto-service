import { z } from 'zod';

import type { AchievementScope, LevelInfo } from './levels';

export const achievementTierIds = ['bronze', 'silver', 'gold', 'platinum', 'diamond'] as const;
export type AchievementTier = typeof achievementTierIds[number];

export const achievementTierLabels: Record<AchievementTier, string> = {
  bronze: 'Бронза',
  silver: 'Серебро',
  gold: 'Золото',
  platinum: 'Платина',
  diamond: 'Бриллиант',
};

export const achievementRarityIds = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
export type AchievementRarity = typeof achievementRarityIds[number];

export const achievementRarityLabels: Record<AchievementRarity, string> = {
  common: 'Обычная',
  uncommon: 'Необычная',
  rare: 'Редкая',
  epic: 'Эпическая',
  legendary: 'Легендарная',
};

export type AchievementKind = 'unique' | 'tiered' | 'periodic';

export const unlockedAchievementSchema = z.object({
  scope: z.enum(['auto', 'user']),
  code: z.string(),
  tier: z.enum(achievementTierIds).nullable(),
  periodYear: z.number().int().nullable(),
  title: z.string(),
  xp: z.number().int().positive(),
});

export type UnlockedAchievementDto = z.output<typeof unlockedAchievementSchema>;

export const unlockedAchievementsListSchema = z.array(unlockedAchievementSchema);

export type AchievementTierProgressDto = {
  tier: AchievementTier;
  target: number;
  xp: number;
  unlocked: boolean;
  unlockedAt: string | null;
};

export type AchievementItemDto = {
  scope: AchievementScope;
  kind: AchievementKind;
  code: string;
  title: string;
  description: string;
  rarity: AchievementRarity;
  xp: number;
  unlocked: boolean;
  unlockedAt: string | null;
  currentValue: number;
  targetValue: number;
  unitLabel: string;
  currentTier: AchievementTier | null;
  nextTier: AchievementTier | null;
  tiers?: AchievementTierProgressDto[];
  unlockedYears?: number[];
  currentYear?: number;
};

export type GamificationSummaryDto = {
  level: LevelInfo;
  unlockedCount: number;
  totalCount: number;
  recentUnlocks: Array<{
    code: string;
    tier: AchievementTier | null;
    periodYear: number | null;
    title: string;
    xp: number;
    unlockedAt: string;
  }>;
  nextUp: {
    code: string;
    title: string;
    currentValue: number;
    targetValue: number;
    unitLabel: string;
    xp: number;
  } | null;
};

export type GamificationCollectionDto = {
  auto: {
    summary: GamificationSummaryDto;
    items: AchievementItemDto[];
  };
  user: {
    summary: GamificationSummaryDto;
    items: AchievementItemDto[];
  };
};

/**
 * Calculates the longest streak of consecutive calendar months (`YYYY-MM`).
 */
export function longestConsecutiveMonthStreak(months: readonly string[]): number {
  const uniqueMonths = Array.from(new Set(months))
    .map((value) => {
      const match = /^(\d{4})-(\d{2})$/.exec(value);
      if (!match) return null;
      return Number(match[1]) * 12 + (Number(match[2]) - 1);
    })
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b);

  if (uniqueMonths.length === 0) return 0;

  let best = 1;
  let current = 1;
  for (let i = 1; i < uniqueMonths.length; i += 1) {
    if (uniqueMonths[i] === uniqueMonths[i - 1] + 1) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

export function rarityForXp(xp: number): AchievementRarity {
  if (xp >= 500) return 'legendary';
  if (xp >= 250) return 'epic';
  if (xp >= 100) return 'rare';
  if (xp >= 50) return 'uncommon';
  return 'common';
}

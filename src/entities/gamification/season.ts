import { z } from 'zod';

import { achievementTierIds, type AchievementTier } from './model';

export const seasonGroupIds = [
  'maintenance',
  'fuel',
  'regularity',
  'expenses',
  'additional_work',
  'other_events',
  'repair',
] as const;

export type SeasonGroupId = typeof seasonGroupIds[number];

export const seasonAwardCodes = [
  'season_participant',
  'season_active',
  'season_strong',
  'season_top_10',
  'season_top_1',
  'season_champion',
  'season_brand_pride',
  'season_model_legend',
] as const;

export type SeasonAwardCode = typeof seasonAwardCodes[number];

export type SeasonAwardDef = {
  code: SeasonAwardCode;
  title: string;
  description: string;
  xp: number;
};

export const seasonAwardDefinitions: readonly SeasonAwardDef[] = [
  { code: 'season_participant', title: 'Участник сезона', description: '30 и более баллов за сезон.', xp: 25 },
  { code: 'season_active', title: 'Активный участник', description: '60 и более баллов за сезон.', xp: 50 },
  { code: 'season_strong', title: 'Сильный результат', description: '100 и более баллов за сезон.', xp: 100 },
  { code: 'season_top_10', title: 'Среди лучших', description: 'Вхождение в Топ 10% сезона.', xp: 150 },
  { code: 'season_top_1', title: 'Элита дорог', description: 'Вхождение в Топ 1% сезона.', xp: 250 },
  { code: 'season_champion', title: 'Чемпион сезона', description: 'Первое место в общем рейтинге сезона.', xp: 500 },
  { code: 'season_brand_pride', title: 'Гордость марки', description: 'Первое место среди автомобилей марки.', xp: 250 },
  { code: 'season_model_legend', title: 'Легенда модели', description: 'Первое место среди автомобилей модели.', xp: 150 },
];

export function seasonAwardTitle(code: string): string {
  return seasonAwardDefinitions.find((item) => item.code === code)?.title ?? code;
}

export const ratingVisibilitySchema = z.strictObject({
  ratingEnabled: z.boolean(),
});

export type RatingVisibilityInput = z.output<typeof ratingVisibilitySchema>;

export type SeasonGroupBreakdownDto = {
  id: SeasonGroupId;
  label: string;
  pointsTenths: number;
  creditedCount: number;
  totalCount: number;
  withAttachmentCount: number;
  limitLabel: string;
  maxReferenceTenths: number;
};

export type SeasonBreakdownDto = {
  groups: SeasonGroupBreakdownDto[];
  activeDaysCount: number;
  attachmentBoostedCount: number;
};

export type SeasonIneligibleReason = 'registered_after_start' | 'archived' | null;

export type SeasonSummaryDto = {
  seasonId: string;
  code: string;
  title: string;
  startsAt: string;
  endsAt: string;
  daysRemaining: number;
  targetPoints: number;
  rawScoreTenths: number;
  seasonScore: number;
  statusLabel: string;
  ratingEnabled: boolean;
  eligible: boolean;
  ineligibleReason: SeasonIneligibleReason;
  nextSeasonTitle: string;
  nextSeasonStartsAt: string;
  globalRank: number | null;
  globalParticipants: number;
  brandRank: number | null;
  brandParticipants: number;
  modelRank: number | null;
  modelParticipants: number;
  percentile: number | null;
  projectedGlobalRank: number | null;
  projectedBrandRank: number | null;
  projectedModelRank: number | null;
  projectedPercentile: number | null;
  breakdown: SeasonBreakdownDto;
};

export type RatingParticipantAchievementDto = {
  code: string;
  title: string;
  tier: AchievementTier | null;
  periodYear: number | null;
  xpAwarded: number;
  unlockedAt: string;
};

export type RatingParticipantCardDto = {
  autoId: string;
  brand: string;
  model: string;
  productionYear: number | null;
  licensePlate: string;
  hasCover: boolean;
  carLevel: number;
  carTitle: string;
  carXp: number;
  seasonTitle: string;
  seasonScore: number;
  rawScoreTenths: number;
  globalRank: number | null;
  totalRecordsCount: number;
  journalStartedAt: string | null;
  daysTracked: number;
  unlockedAchievements: RatingParticipantAchievementDto[];
  seasonTrophies: SeasonTrophyDto[];
};

const ratingParticipantAchievementSchema = z.object({
  code: z.string(),
  title: z.string(),
  tier: z.enum(achievementTierIds).nullable(),
  periodYear: z.number().int().nullable(),
  xpAwarded: z.number().int(),
  unlockedAt: z.string(),
});

const seasonTrophySchema = z.object({
  seasonCode: z.string(),
  seasonTitle: z.string(),
  code: z.enum(seasonAwardCodes),
  title: z.string(),
  xpAwarded: z.number().int(),
  rank: z.number().int().nullable(),
  awardedAt: z.string(),
});

export const ratingParticipantCardResponseSchema = z.object({
  card: z.object({
    autoId: z.string(),
    brand: z.string(),
    model: z.string(),
    productionYear: z.number().int().nullable(),
    licensePlate: z.string(),
    hasCover: z.boolean(),
    carLevel: z.number().int(),
    carTitle: z.string(),
    carXp: z.number().int(),
    seasonTitle: z.string(),
    seasonScore: z.number(),
    rawScoreTenths: z.number(),
    globalRank: z.number().int().nullable(),
    totalRecordsCount: z.number().int(),
    journalStartedAt: z.string().nullable(),
    daysTracked: z.number().int(),
    unlockedAchievements: z.array(ratingParticipantAchievementSchema),
    seasonTrophies: z.array(seasonTrophySchema),
  }),
});

export type LeaderboardSegment = 'global' | 'brand' | 'model';

export type LeaderboardEntryDto = {
  autoId: string;
  rank: number;
  brand: string;
  model: string;
  productionYear: number | null;
  licensePlate: string;
  hasCover: boolean;
  carLevel: number;
  carTitle: string;
  seasonScore: number;
  rawScoreTenths: number;
  isCurrentAuto: boolean;
};

export type SeasonTrophyDto = {
  seasonCode: string;
  seasonTitle: string;
  code: SeasonAwardCode;
  title: string;
  xpAwarded: number;
  rank: number | null;
  awardedAt: string;
};

export type SeasonLeaderboardPageDto = {
  season: SeasonSummaryDto;
  brandName: string;
  modelName: string;
  global: LeaderboardEntryDto[];
  brand: LeaderboardEntryDto[];
  model: LeaderboardEntryDto[];
  trophies: SeasonTrophyDto[];
};

export type CalendarQuarterSpec = {
  code: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  nextCode: string;
  nextTitle: string;
  nextStartsAt: Date;
};

const moscowPartsFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Moscow',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function moscowYearMonth(date: Date): { year: number; month: number } {
  const parts = moscowPartsFormat.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? (date.getUTCMonth() + 1));
  return { year, month };
}

function moscowMidnightUtc(year: number, month: number, day: number): Date {
  // Europe/Moscow is permanently UTC+3 (no DST since 2014).
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0) - 3 * 60 * 60 * 1000);
}

/**
 * Returns the calendar quarter (starting from January: Q1=Jan-Mar, Q2=Apr-Jun, Q3=Jul-Sep, Q4=Oct-Dec)
 * in Europe/Moscow time for the given timestamp.
 */
export function getMoscowCalendarQuarter(now: Date): CalendarQuarterSpec {
  const { year, month } = moscowYearMonth(now);
  const quarter = Math.floor((month - 1) / 3) + 1;
  const startMonth = (quarter - 1) * 3 + 1;
  const nextQuarter = quarter === 4 ? 1 : quarter + 1;
  const nextYear = quarter === 4 ? year + 1 : year;
  const nextStartMonth = (nextQuarter - 1) * 3 + 1;

  const startsAt = moscowMidnightUtc(year, startMonth, 1);
  const endsAt = moscowMidnightUtc(nextYear, nextStartMonth, 1);

  return {
    code: `${year}-Q${quarter}`,
    title: `Q${quarter} ${year}`,
    startsAt,
    endsAt,
    nextCode: `${nextYear}-Q${nextQuarter}`,
    nextTitle: `Q${nextQuarter} ${nextYear}`,
    nextStartsAt: endsAt,
  };
}

export function seasonScoreLabel(score: number): string {
  if (score >= 80) return 'Отличный результат';
  if (score >= 60) return 'Хороший результат';
  if (score >= 40) return 'Активное ведение истории';
  if (score >= 20) return 'Начальный результат';
  return 'История формируется';
}

export function seasonScoreColor(score: number): string {
  if (score >= 80) return '#10B981';
  if (score >= 60) return '#22C55E';
  if (score >= 40) return '#EAB308';
  if (score >= 20) return '#F97316';
  return '#94A3B8';
}

export function formatSeasonPoints(tenths: number): string {
  const rounded = Math.round(tenths);
  if (rounded % 10 === 0) return String(rounded / 10);
  return (rounded / 10).toFixed(1).replace('.', ',');
}

export type SeasonRecordInput = {
  /** Moscow calendar day YYYY-MM-DD derived from server createdAt. */
  day: string;
  hasAttachment: boolean;
};

export type SeasonEventRecordInput = SeasonRecordInput & {
  categoryId: string;
};

export type SeasonCalculationInput = {
  targetPoints: number;
  fuelRecords: readonly SeasonRecordInput[];
  manualExpenses: readonly SeasonRecordInput[];
  events: readonly SeasonEventRecordInput[];
  manualMileageDays: readonly string[];
  lastCreditedDaysBeforeSeason?: {
    fuel?: string | null;
    expenses?: string | null;
    additionalWork?: string | null;
    otherEvents?: string | null;
  };
};

function dayToEpochDays(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
}

const additionalWorkBaseTenths: Record<string, number> = {
  diagnostics: 50,
  tires: 50,
  improvement: 40,
  tuning: 40,
  detailing: 30,
};

const otherEventBaseTenths: Record<string, number> = {
  documents: 20,
  travel: 20,
  photoshoot: 10,
  milestone: 10,
  other: 10,
};

function applyAttachmentMultiplier(baseTenths: number, hasAttachment: boolean): number {
  return hasAttachment ? Math.round((baseTenths * 3) / 2) : baseTenths;
}

/**
 * Pure deterministic calculation of quarterly season points (in exact integer tenths)
 * according to docs/12-gamification-concept.md v1.1.
 */
export function calculateSeasonScore(input: SeasonCalculationInput): {
  rawScoreTenths: number;
  seasonScore: number;
  breakdown: SeasonBreakdownDto;
} {
  const pre = input.lastCreditedDaysBeforeSeason ?? {};
  const allActiveDays = new Set<string>();

  // 1. Fuel (base 1.0, ×1.5 with attachment, sliding 3-day cooldown)
  let fuelPoints = 0;
  let fuelCredited = 0;
  let fuelWithAttachment = 0;
  let lastFuelEpoch = pre.fuel ? dayToEpochDays(pre.fuel) : null;
  for (const rec of input.fuelRecords) {
    allActiveDays.add(rec.day);
    const epoch = dayToEpochDays(rec.day);
    if (lastFuelEpoch === null || epoch - lastFuelEpoch >= 3) {
      fuelPoints += applyAttachmentMultiplier(10, rec.hasAttachment);
      fuelCredited += 1;
      if (rec.hasAttachment) fuelWithAttachment += 1;
      lastFuelEpoch = epoch;
    }
  }

  // 2. Manual expenses (base 2.0, ×1.5 with attachment, sliding 7-day cooldown)
  let expensePoints = 0;
  let expenseCredited = 0;
  let expenseWithAttachment = 0;
  let lastExpenseEpoch = pre.expenses ? dayToEpochDays(pre.expenses) : null;
  for (const rec of input.manualExpenses) {
    allActiveDays.add(rec.day);
    const epoch = dayToEpochDays(rec.day);
    if (lastExpenseEpoch === null || epoch - lastExpenseEpoch >= 7) {
      expensePoints += applyAttachmentMultiplier(20, rec.hasAttachment);
      expenseCredited += 1;
      if (rec.hasAttachment) expenseWithAttachment += 1;
      lastExpenseEpoch = epoch;
    }
  }

  // 3. Events (Maintenance 1/qtr, Repair 1/qtr, Additional work 14d, Other 14d, Accident 0)
  let maintenancePoints = 0;
  let maintenanceCredited = 0;
  let maintenanceTotal = 0;
  let maintenanceWithAttachment = 0;

  let repairPoints = 0;
  let repairCredited = 0;
  let repairTotal = 0;
  let repairWithAttachment = 0;

  let additionalPoints = 0;
  let additionalCredited = 0;
  let additionalTotal = 0;
  let additionalWithAttachment = 0;
  let lastAdditionalEpoch = pre.additionalWork ? dayToEpochDays(pre.additionalWork) : null;

  let otherPoints = 0;
  let otherCredited = 0;
  let otherTotal = 0;
  let otherWithAttachment = 0;
  let lastOtherEpoch = pre.otherEvents ? dayToEpochDays(pre.otherEvents) : null;

  for (const ev of input.events) {
    allActiveDays.add(ev.day);
    const epoch = dayToEpochDays(ev.day);

    if (ev.categoryId === 'maintenance') {
      maintenanceTotal += 1;
      if (maintenanceCredited < 1) {
        maintenancePoints += applyAttachmentMultiplier(150, ev.hasAttachment);
        maintenanceCredited += 1;
        if (ev.hasAttachment) maintenanceWithAttachment += 1;
      }
      continue;
    }

    if (ev.categoryId === 'repair' || ev.categoryId === 'bodywork') {
      repairTotal += 1;
      if (repairCredited < 1) {
        repairPoints += applyAttachmentMultiplier(80, ev.hasAttachment);
        repairCredited += 1;
        if (ev.hasAttachment) repairWithAttachment += 1;
      }
      continue;
    }

    if (ev.categoryId in additionalWorkBaseTenths) {
      additionalTotal += 1;
      if (lastAdditionalEpoch === null || epoch - lastAdditionalEpoch >= 14) {
        additionalPoints += applyAttachmentMultiplier(additionalWorkBaseTenths[ev.categoryId], ev.hasAttachment);
        additionalCredited += 1;
        if (ev.hasAttachment) additionalWithAttachment += 1;
        lastAdditionalEpoch = epoch;
      }
      continue;
    }

    if (ev.categoryId in otherEventBaseTenths) {
      otherTotal += 1;
      if (lastOtherEpoch === null || epoch - lastOtherEpoch >= 14) {
        otherPoints += applyAttachmentMultiplier(otherEventBaseTenths[ev.categoryId], ev.hasAttachment);
        otherCredited += 1;
        if (ev.hasAttachment) otherWithAttachment += 1;
        lastOtherEpoch = epoch;
      }
    }
    // accident_damage contributes only to allActiveDays (0 direct points)
  }

  // 4. Manual mileage contributes to regularity active days
  for (const day of input.manualMileageDays) {
    allActiveDays.add(day);
  }

  // 5. Regularity bonus: per calendar month (3 pts first active day + 2 pts if span >= 7 days, max 15 pts/quarter)
  const daysByMonth = new Map<string, number[]>();
  for (const day of allActiveDays) {
    const month = day.slice(0, 7);
    const list = daysByMonth.get(month) ?? [];
    list.push(dayToEpochDays(day));
    daysByMonth.set(month, list);
  }

  let regularityPoints = 0;
  let regularityMonths = 0;
  for (const epochs of daysByMonth.values()) {
    if (epochs.length === 0) continue;
    regularityMonths += 1;
    let monthBonus = 30;
    const minDay = Math.min(...epochs);
    const maxDay = Math.max(...epochs);
    if (maxDay - minDay >= 7) {
      monthBonus += 20;
    }
    regularityPoints += monthBonus;
  }
  regularityPoints = Math.min(150, regularityPoints);

  const rawScoreTenths =
    maintenancePoints +
    fuelPoints +
    regularityPoints +
    expensePoints +
    additionalPoints +
    otherPoints +
    repairPoints;

  const target = Math.max(1, input.targetPoints);
  const seasonScore = Math.min(100, Math.round(((rawScoreTenths / 10) / target) * 100));

  const attachmentBoostedCount =
    maintenanceWithAttachment +
    fuelWithAttachment +
    expenseWithAttachment +
    additionalWithAttachment +
    otherWithAttachment +
    repairWithAttachment;

  const groups: SeasonGroupBreakdownDto[] = [
    {
      id: 'maintenance',
      label: 'Техническое обслуживание (ТО)',
      pointsTenths: maintenancePoints,
      creditedCount: maintenanceCredited,
      totalCount: maintenanceTotal,
      withAttachmentCount: maintenanceWithAttachment,
      limitLabel: maintenanceCredited > 0
        ? `1 раз/кв · зачтено${maintenanceWithAttachment > 0 ? ' · с фото ×1,5' : ''}`
        : '1 раз/кв · до 22,5 б. с фото',
      maxReferenceTenths: 225,
    },
    {
      id: 'fuel',
      label: 'Заправки',
      pointsTenths: fuelPoints,
      creditedCount: fuelCredited,
      totalCount: input.fuelRecords.length,
      withAttachmentCount: fuelWithAttachment,
      limitLabel: fuelCredited > 0
        ? `Раз в 3 дня · зачтено ${fuelCredited}${fuelWithAttachment > 0 ? ` (${fuelWithAttachment} с фото)` : ''}`
        : 'Раз в 3 дня · 1–1,5 б. за запись',
      maxReferenceTenths: 200,
    },
    {
      id: 'regularity',
      label: 'Бонус регулярности',
      pointsTenths: regularityPoints,
      creditedCount: regularityMonths,
      totalCount: allActiveDays.size,
      withAttachmentCount: 0,
      limitLabel: regularityPoints >= 150
        ? 'Максимум за квартал · 15 / 15 б.'
        : '3 б. за 1-й день мес. + 2 б. через 7+ дн. (до 15 б.)',
      maxReferenceTenths: 150,
    },
    {
      id: 'expenses',
      label: 'Обычные расходы',
      pointsTenths: expensePoints,
      creditedCount: expenseCredited,
      totalCount: input.manualExpenses.length,
      withAttachmentCount: expenseWithAttachment,
      limitLabel: expenseCredited > 0
        ? `Раз в 7 дней · зачтено ${expenseCredited}${expenseWithAttachment > 0 ? ` (${expenseWithAttachment} с фото)` : ''}`
        : 'Раз в 7 дней · 2–3 б. за запись',
      maxReferenceTenths: 180,
    },
    {
      id: 'additional_work',
      label: 'Доп. работы (шиномонтаж, диагностика, тюнинг)',
      pointsTenths: additionalPoints,
      creditedCount: additionalCredited,
      totalCount: additionalTotal,
      withAttachmentCount: additionalWithAttachment,
      limitLabel: additionalCredited > 0
        ? `Раз в 14 дней · зачтено ${additionalCredited}${additionalWithAttachment > 0 ? ` (${additionalWithAttachment} с фото)` : ''}`
        : 'Раз в 14 дней · 3–7,5 б. за запись',
      maxReferenceTenths: 150,
    },
    {
      id: 'other_events',
      label: 'Прочие события (документы, поездки)',
      pointsTenths: otherPoints,
      creditedCount: otherCredited,
      totalCount: otherTotal,
      withAttachmentCount: otherWithAttachment,
      limitLabel: otherCredited > 0
        ? `Раз в 14 дней · зачтено ${otherCredited}${otherWithAttachment > 0 ? ` (${otherWithAttachment} с фото)` : ''}`
        : 'Раз в 14 дней · 1–3 б. за запись',
      maxReferenceTenths: 60,
    },
    {
      id: 'repair',
      label: 'Ремонт и кузовные работы',
      pointsTenths: repairPoints,
      creditedCount: repairCredited,
      totalCount: repairTotal,
      withAttachmentCount: repairWithAttachment,
      limitLabel: repairCredited > 0
        ? `1 раз/кв · зачтено${repairWithAttachment > 0 ? ' · с фото ×1,5' : ''}`
        : '1 раз/кв · до 12 б. с фото (без штрафов)',
      maxReferenceTenths: 120,
    },
  ];

  return {
    rawScoreTenths,
    seasonScore,
    breakdown: {
      groups,
      activeDaysCount: allActiveDays.size,
      attachmentBoostedCount,
    },
  };
}

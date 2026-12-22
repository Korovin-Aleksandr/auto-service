import assert from 'node:assert/strict';
import test from 'node:test';

import { licensePlatePattern, normalizeLicensePlate } from '../src/entities/auto/license-plate.ts';
import { getLevelInfo, requiredXpForLevel } from '../src/entities/gamification/levels.ts';
import { longestConsecutiveMonthStreak } from '../src/entities/gamification/model.ts';
import { calculateSeasonScore, getMoscowCalendarQuarter } from '../src/entities/gamification/season.ts';

test('license plate normalization converts Cyrillic homoglyphs to uppercase Latin and validates format', () => {
  assert.equal(normalizeLicensePlate('т 828 тр 189'), 'T828TP189');
  assert.equal(normalizeLicensePlate('  а123вс-98 '), 'A123BC98');
  assert.equal(licensePlatePattern.test(normalizeLicensePlate('Т828ТР189')), true);
  assert.equal(licensePlatePattern.test(normalizeLicensePlate('Т828ТР98')), true);
  assert.equal(licensePlatePattern.test(normalizeLicensePlate('Q123BC98')), false);
  assert.equal(licensePlatePattern.test(normalizeLicensePlate('Ф123ВС98')), false);
  assert.equal(licensePlatePattern.test(normalizeLicensePlate('A12BC98')), false);
  assert.equal(licensePlatePattern.test(normalizeLicensePlate('A123BC1234')), false);
});

test('stepped XP level curve matches calibrated thresholds', () => {
  assert.equal(requiredXpForLevel(1), 0);
  assert.equal(requiredXpForLevel(2), 50);
  assert.equal(requiredXpForLevel(5), 350);
  assert.equal(requiredXpForLevel(10), 1100);
  assert.equal(requiredXpForLevel(15), 1850);
  assert.equal(requiredXpForLevel(25), 4100);
  assert.equal(requiredXpForLevel(40), 9350);
  assert.equal(requiredXpForLevel(50), 14350);
  assert.equal(requiredXpForLevel(51), 14950);
});

test('getLevelInfo computes level, title, and progress between thresholds', () => {
  const start = getLevelInfo(0, 'auto');
  assert.equal(start.level, 1);
  assert.equal(start.title, 'Начало истории');
  assert.equal(start.progressXp, 0);
  assert.equal(start.requiredForNext, 50);

  const mid = getLevelInfo(4100, 'user');
  assert.equal(mid.level, 25);
  assert.equal(mid.title, 'Мастер гаража');
  assert.equal(mid.currentLevelXp, 4100);
  assert.equal(mid.nextLevelXp, 4450);

  const legend = getLevelInfo(14350, 'auto');
  assert.equal(legend.level, 50);
  assert.equal(legend.title, 'Бессмертная легенда');
});

test('longestConsecutiveMonthStreak handles gaps, duplicates, and year boundaries', () => {
  assert.equal(longestConsecutiveMonthStreak([]), 0);
  assert.equal(longestConsecutiveMonthStreak(['2026-01']), 1);
  assert.equal(
    longestConsecutiveMonthStreak(['2025-11', '2025-12', '2025-12', '2026-01', '2026-02', '2026-05']),
    4,
  );
  assert.equal(
    longestConsecutiveMonthStreak(['2026-01', '2026-03', '2026-04', '2026-05']),
    3,
  );
});

test('getMoscowCalendarQuarter aligns quarters to January in Europe/Moscow', () => {
  const q1 = getMoscowCalendarQuarter(new Date('2027-01-15T10:00:00Z'));
  assert.equal(q1.code, '2027-Q1');
  assert.equal(q1.title, 'Q1 2027');
  assert.equal(q1.startsAt.toISOString(), '2026-12-31T21:00:00.000Z');
  assert.equal(q1.endsAt.toISOString(), '2027-03-31T21:00:00.000Z');
  assert.equal(q1.nextTitle, 'Q2 2027');

  const q4 = getMoscowCalendarQuarter(new Date('2026-12-15T06:00:00Z'));
  assert.equal(q4.code, '2026-Q4');
  assert.equal(q4.startsAt.toISOString(), '2026-09-30T21:00:00.000Z');
  assert.equal(q4.endsAt.toISOString(), '2026-12-31T21:00:00.000Z');
  assert.equal(q4.nextTitle, 'Q1 2027');
});

test('calculateSeasonScore enforces cooldowns, attachment x1.5, quarterly limits, and regularity', () => {
  const result = calculateSeasonScore({
    targetPoints: 100,
    fuelRecords: [
      { day: '2026-12-01', hasAttachment: false }, // +1.0 (10)
      { day: '2026-12-02', hasAttachment: true },  // skipped (< 3d)
      { day: '2026-12-03', hasAttachment: true },  // skipped (< 3d)
      { day: '2026-12-04', hasAttachment: true },  // +1.5 (15)
      { day: '2026-12-07', hasAttachment: false }, // +1.0 (10)
    ],
    manualExpenses: [
      { day: '2026-12-01', hasAttachment: true },  // +3.0 (30)
      { day: '2026-12-05', hasAttachment: true },  // skipped (< 7d)
      { day: '2026-12-08', hasAttachment: false }, // +2.0 (20)
    ],
    events: [
      { day: '2026-12-02', categoryId: 'maintenance', hasAttachment: true }, // +22.5 (225)
      { day: '2026-12-20', categoryId: 'maintenance', hasAttachment: true }, // skipped (1/quarter)
      { day: '2026-12-03', categoryId: 'repair', hasAttachment: false },     // +8.0 (80)
      { day: '2026-12-15', categoryId: 'bodywork', hasAttachment: true },    // skipped (1/quarter, no penalty)
      { day: '2026-12-01', categoryId: 'tires', hasAttachment: false },      // +5.0 (50)
      { day: '2026-12-10', categoryId: 'tuning', hasAttachment: true },      // skipped (< 14d)
      { day: '2026-12-15', categoryId: 'detailing', hasAttachment: true },   // +4.5 (45)
      { day: '2026-12-05', categoryId: 'accident_damage', hasAttachment: true }, // 0 pts
    ],
    manualMileageDays: ['2026-12-09'],
  });

  // Fuel: 35, Expenses: 50, Maint: 225, Repair: 80, AddWork: 95, Regularity (Dec span 1..20 >= 7): 50
  // Total = 535 tenths = 53.5 -> rounds to 54 / 100
  assert.equal(result.rawScoreTenths, 535);
  assert.equal(result.seasonScore, 54);
});

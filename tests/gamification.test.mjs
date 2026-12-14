import assert from 'node:assert/strict';
import test from 'node:test';

import { licensePlatePattern, normalizeLicensePlate } from '../src/entities/auto/license-plate.ts';
import { getLevelInfo, requiredXpForLevel } from '../src/entities/gamification/levels.ts';
import { longestConsecutiveMonthStreak } from '../src/entities/gamification/model.ts';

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

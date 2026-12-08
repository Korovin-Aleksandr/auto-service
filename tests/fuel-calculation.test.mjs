import assert from 'node:assert/strict';
import test from 'node:test';

import { calculateRefueling, calculateRefuelingCost, summarizeFuel } from '../src/entities/fuel/calculation.ts';

test('a single refueling uses its own liters, distance and price', () => {
  const record = { liters: '40.000', pricePerLiter: 6500, distanceKm: '500.0' };

  assert.deepEqual(calculateRefueling(record), {
    estimatedConsumptionPer100Km: 8,
    estimatedCostPerKm: 520,
    estimatedCostPer100Km: 52000,
  });
  assert.equal(summarizeFuel([record]).estimatedConsumptionPer100Km, 8);
});

test('the average uses total liters and distance to weight the records', () => {
  const summary = summarizeFuel([
    { liters: '40', pricePerLiter: 6500, distanceKm: '500' },
    { liters: '30', pricePerLiter: 7000, distanceKm: '250' },
  ]);

  assert.equal(summary.estimatedConsumptionPer100Km, 28 / 3);
  assert.equal(summary.calculatedIntervalCount, 2);
});

test('legacy odometer-only records count as purchases and have no consumption', () => {
  const legacy = { liters: '40', pricePerLiter: 6500, distanceKm: null, odometer: 120000 };
  const withDistance = { liters: '30', pricePerLiter: 7000, distanceKm: '250' };

  assert.equal(calculateRefueling(legacy), null);
  assert.equal(calculateRefueling({ ...legacy, distanceKm: '0.0' }), null);
  assert.equal(summarizeFuel([legacy]).estimatedConsumptionPer100Km, null);
  const summary = summarizeFuel([legacy, withDistance]);
  assert.equal(summary.totalLiters, '70.000');
  assert.equal(summary.totalExpenses, '470000');
  assert.equal(summary.estimatedConsumptionPer100Km, 12);
});

test('fuel payments round fractional kopecks to the nearest kopeck', () => {
  assert.equal(calculateRefuelingCost('0.005', 100), 1n);
  assert.equal(calculateRefuelingCost('0.004', 100), 0n);
});

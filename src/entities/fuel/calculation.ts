import type { FuelCalculationDto, FuelSummaryDto } from './model';

const zero = BigInt(0);
const tenthsPerKilometer = BigInt(10);
const millilitersPerLiter = BigInt(1000);

export type FuelCalculationRecord = {
  liters: string;
  pricePerLiter: bigint | number;
  distanceKm: string | null;
};

function toScaledInteger(decimal: string, scale: number) {
  const [whole, fraction = ''] = decimal.split('.');
  return BigInt(whole + fraction.padEnd(scale, '0'));
}

function roundDivision(numerator: bigint, denominator: bigint) {
  // Doubling keeps the half-up threshold exact for odd denominators as well.
  return (numerator * BigInt(2) + denominator) / (denominator * BigInt(2));
}

export function calculateRefuelingCost(liters: string, pricePerLiter: bigint | number) {
  const milliliters = toScaledInteger(liters, 3);
  return roundDivision(milliliters * BigInt(pricePerLiter), millilitersPerLiter);
}

function distanceInTenths(distanceKm: string | null) {
  return distanceKm === null ? zero : toScaledInteger(distanceKm, 1);
}

function consumptionPer100Km(milliliters: bigint, distanceTenths: bigint) {
  // Milliliters divided by tenths of a kilometer are numerically equal to liters per 100 km.
  return Number(milliliters) / Number(distanceTenths);
}

function costPerKm(kopecks: bigint, distanceTenths: bigint) {
  return Number(kopecks * tenthsPerKilometer) / Number(distanceTenths);
}

export function calculateRefueling(record: FuelCalculationRecord): FuelCalculationDto | null {
  const distanceTenths = distanceInTenths(record.distanceKm);
  if (distanceTenths <= zero) return null;

  const cost = calculateRefuelingCost(record.liters, record.pricePerLiter);
  return {
    estimatedConsumptionPer100Km: consumptionPer100Km(toScaledInteger(record.liters, 3), distanceTenths),
    estimatedCostPerKm: costPerKm(cost, distanceTenths),
    estimatedCostPer100Km: costPerKm(cost * BigInt(100), distanceTenths),
  };
}

export type FuelSumValues = {
  purchasedMilliliters: bigint;
  paidKopecks: bigint;
  distanceTenths: bigint;
  millilitersWithDistance: bigint;
  costWithDistance: bigint;
  intervalCount: number;
};

export const emptyFuelSums: FuelSumValues = {
  purchasedMilliliters: zero,
  paidKopecks: zero,
  distanceTenths: zero,
  millilitersWithDistance: zero,
  costWithDistance: zero,
  intervalCount: 0,
};

export function summarizeFuelSums({
  purchasedMilliliters, paidKopecks, distanceTenths, millilitersWithDistance, costWithDistance, intervalCount,
}: FuelSumValues): FuelSummaryDto {
  const liters = purchasedMilliliters / millilitersPerLiter;
  const remainder = purchasedMilliliters % millilitersPerLiter;
  const distanceWhole = distanceTenths / tenthsPerKilometer;
  const distanceRem = distanceTenths % tenthsPerKilometer;
  const hasDistance = distanceTenths > zero;
  return {
    totalLiters: `${liters}.${remainder.toString().padStart(3, '0')}`,
    totalDistanceKm: `${distanceWhole}.${distanceRem}`,
    totalExpenses: paidKopecks.toString(),
    averagePricePerLiter: purchasedMilliliters > zero
      ? Number(roundDivision(paidKopecks * millilitersPerLiter, purchasedMilliliters)) : null,
    calculatedIntervalCount: intervalCount,
    estimatedIntervalCost: hasDistance ? costWithDistance.toString() : null,
    estimatedConsumptionPer100Km: hasDistance ? consumptionPer100Km(millilitersWithDistance, distanceTenths) : null,
    estimatedCostPerKm: hasDistance ? costPerKm(costWithDistance, distanceTenths) : null,
  };
}

export function summarizeFuel(records: Iterable<FuelCalculationRecord>): FuelSummaryDto {
  const sums = { ...emptyFuelSums };

  for (const record of records) {
    const milliliters = toScaledInteger(record.liters, 3);
    const cost = calculateRefuelingCost(record.liters, record.pricePerLiter);
    sums.purchasedMilliliters += milliliters;
    sums.paidKopecks += cost;

    const distance = distanceInTenths(record.distanceKm);
    if (distance <= zero) continue;

    sums.distanceTenths += distance;
    sums.millilitersWithDistance += milliliters;
    sums.costWithDistance += cost;
    sums.intervalCount += 1;
  }

  return summarizeFuelSums(sums);
}

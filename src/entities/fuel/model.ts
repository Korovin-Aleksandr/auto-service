export const gasolineGradeIds = ['ai92', 'ai95', 'ai98', 'ai100'] as const;
export const fuelTypeIds = [...gasolineGradeIds, 'diesel'] as const;
export const autoFuelTypeIds = ['gasoline', 'diesel'] as const;

export type FuelType = typeof fuelTypeIds[number];
export type AutoFuelType = typeof autoFuelTypeIds[number];

export const fuelTypeNames: Record<FuelType, string> = {
  ai92: 'АИ-92',
  ai95: 'АИ-95',
  ai98: 'АИ-98',
  ai100: 'АИ-100',
  diesel: 'Дизель',
};

export const autoFuelTypeNames: Record<AutoFuelType, string> = { gasoline: 'Бензин', diesel: 'Дизель' };

export function profileFuelType(value: string | null | undefined): AutoFuelType | undefined {
  const name = value?.toLowerCase().replace(/[^\p{L}\d]/gu, '') ?? '';
  if (['diesel', 'дизель', 'дизельноетопливо', 'дт'].includes(name)) return 'diesel';
  if (['gasoline', 'petrol', 'бензин'].includes(name)) return 'gasoline';
  const code = name.replace(/^бензин/, '').replace(/^аи/, 'ai');
  if (gasolineGradeIds.some((grade) => code === grade || 'ai' + code === grade)) return 'gasoline';
}

const fuelConsumptionFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

export function formatFuelConsumption(value: number) {
  return fuelConsumptionFormat.format(value) + ' л/100 км';
}

export type FuelCalculationDto = {
  estimatedConsumptionPer100Km: number;
  /** Fractional kopecks per kilometer. */
  estimatedCostPerKm: number;
  /** Fractional kopecks per 100 kilometers. */
  estimatedCostPer100Km: number;
};

export type FuelRecordDto = {
  id: string;
  expenseId: string;
  fuelType: FuelType;
  liters: string;
  pricePerLiter: number;
  distanceKm: string | null;
  odometer: number | null;
  gasStation: string | null;
  description: string | null;
  refueledAt: string;
  refuelingCost: number;
  calculation: FuelCalculationDto | null;
  version: number;
  authorName?: string;
  canEdit?: boolean;
};

export type FuelSummaryDto = {
  totalLiters: string;
  /** Total distance in km with 1 decimal place. */
  totalDistanceKm: string;
  /** Whole kopecks as a decimal integer string. */
  totalExpenses: string;
  averagePricePerLiter: number | null;
  calculatedIntervalCount: number;
  estimatedIntervalCost: string | null;
  estimatedConsumptionPer100Km: number | null;
  /** Fractional kopecks per kilometer. */
  estimatedCostPerKm: number | null;
};

export type FuelListDto = {
  records: FuelRecordDto[];
  summary: FuelSummaryDto;
  months: FuelMonthDto[];
  hasNext: boolean;
};

export type FuelMonthDto = { month: string; summary: FuelSummaryDto };

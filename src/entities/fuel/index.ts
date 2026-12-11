import { z } from 'zod';

import { calendarDateSchema } from '@/shared/lib/calendar-date';
import { maxRubleAmountKopecks } from '@/shared/lib/ruble-amount';

import { calculateRefuelingCost } from './calculation';
import { fuelTypeIds } from './model';

export { calculateRefueling, calculateRefuelingCost, emptyFuelSums, summarizeFuel, summarizeFuelSums } from './calculation';
export type { FuelCalculationRecord, FuelSumValues } from './calculation';
export { autoFuelTypeIds, autoFuelTypeNames, fuelTypeIds, fuelTypeNames, formatFuelConsumption, gasolineGradeIds, profileFuelType } from './model';
export type {
  AutoFuelType, FuelCalculationDto, FuelListDto, FuelMonthDto, FuelRecordDto, FuelSummaryDto, FuelType,
} from './model';

const decimal = z.string().trim().transform((value) => value.replace(',', '.'));
const optionalText = (limit: number) => z.string().trim().max(limit).nullable().transform((value) => value || null).optional();

const earliestRefuelingTime = Date.parse('0001-01-01T00:00:00.000Z');
export const refueledAtSchema = z.iso.datetime({ offset: true, error: 'Укажите дату и время заправки с часовым поясом.' })
  .refine((value) => !/\.\d{4,}/.test(value), 'Укажите время с точностью до миллисекунд.')
  .refine((value) => Date.parse(value) >= earliestRefuelingTime, 'Укажите корректную дату.')
  .refine((value) => Date.parse(value) <= Date.now(), 'Укажите дату и время не позднее текущих.')
  .transform((value) => new Date(value).toISOString());

export const fuelSchema = z.strictObject({
  refueledAt: refueledAtSchema,
  fuelType: z.enum(fuelTypeIds, { error: 'Выберите тип топлива.' }).optional(),
  liters: decimal.pipe(z.string().regex(/^\d{1,7}(?:\.\d{1,3})?$/, {
    error: 'Укажите литры с точностью до трёх знаков.', abort: true,
  }))
    .refine((value) => /[1-9]/.test(value), 'Количество топлива должно быть больше нуля.'),
  pricePerLiter: z.number({ error: 'Укажите цену за литр в копейках.' })
    .int({ error: 'Укажите цену в целых копейках.', abort: true })
    .positive('Цена должна быть больше нуля.')
    .max(maxRubleAmountKopecks, 'Цена за литр слишком велика.'),
  distanceKm: decimal.pipe(z.string().regex(/^\d{1,9}(?:\.\d)?$/, 'Укажите пройденное расстояние с точностью до одного знака.'))
    .refine((value) => /[1-9]/.test(value), 'Расстояние должно быть больше нуля.'),
  odometer: z.number().int().min(0).max(9_999_999).nullish(),
  gasStation: optionalText(150),
  description: optionalText(500),
  confirmMileage: z.boolean().optional(),
}).refine(({ liters, pricePerLiter }) => calculateRefuelingCost(liters, pricePerLiter) <= BigInt(maxRubleAmountKopecks), {
  path: ['pricePerLiter'], error: 'Итоговая стоимость заправки слишком велика.',
});

const version = { version: z.number().int().positive().max(2_147_483_647) };
export const createFuelSchema = fuelSchema.safeExtend({ requestId: z.uuid().toLowerCase() });
export const editFuelSchema = fuelSchema.safeExtend(version);
export const deleteFuelSchema = z.strictObject(version);

export const fuelFiltersSchema = z.strictObject({
  from: calendarDateSchema.optional(),
  to: calendarDateSchema.optional(),
  page: z.string().regex(/^[1-9]\d{0,4}$/, 'Номер страницы указан неверно.').transform(Number).prefault('1'),
}).refine(({ from, to }) => !from || !to || from <= to, {
  path: ['to'], error: 'Конец периода раньше начала.',
});

export type FuelInput = z.input<typeof fuelSchema>;
export type FuelValues = z.output<typeof fuelSchema>;
export type CreateFuel = z.output<typeof createFuelSchema>;
export type EditFuel = z.output<typeof editFuelSchema>;
export type DeleteFuel = z.output<typeof deleteFuelSchema>;
export type FuelFilters = z.output<typeof fuelFiltersSchema>;

export function fuelUrl(autoId: string, ownershipId?: string, params: Record<string, string | number | undefined> = {}) {
  const search = new URLSearchParams(ownershipId ? { ownershipId } : undefined);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  return `/garage/${autoId}/fuel${search.size ? `?${search}` : ''}`;
}

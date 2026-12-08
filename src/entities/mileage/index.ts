import { z } from 'zod';

import { calendarDateSchema } from '@/shared/lib/calendar-date';

export const mileageSources = {
  manual: 'Вручную',
  event: 'Из журнала',
  fuel: 'Из заправки',
  purchase: 'При покупке',
  sale: 'При завершении владения',
} as const;

export type MileageSource = keyof typeof mileageSources;

export const mileageSchema = z.strictObject({
  recordedAt: calendarDateSchema,
  mileage: z.string().trim().regex(/^\d+$/, 'Введите целое число километров.')
    .transform(Number).pipe(z.number().int().min(0).max(9_999_999, 'Укажите не больше 9 999 999 км.')),
  note: z.string().trim().max(500).prefault('').transform((value) => value || null),
});

export const createMileageSchema = mileageSchema.extend({
  requestId: z.uuid().toLowerCase(),
  confirmMileage: z.boolean().optional(),
});
export const mileageVersionSchema = z.strictObject({ version: z.number().int().positive() });
export const editMileageSchema = mileageSchema.merge(mileageVersionSchema).extend({
  confirmMileage: z.boolean().optional(),
});

export const mileagePageSchema = z.string().regex(/^[1-9]\d{0,4}$/).transform(Number).prefault('1');

export type MileageInput = z.input<typeof mileageSchema>;
export type CreateMileage = z.output<typeof createMileageSchema>;
export type EditMileage = z.output<typeof editMileageSchema>;
export type MileageReading = {
  id: string;
  eventId: string | null;
  fuelRecordId: string | null;
  mileage: number;
  recordedAt: string;
  createdAt: string;
  source: MileageSource;
  note: string | null;
  version: number;
  lowerThanPrevious: boolean;
};

export function mileageUrl(autoId: string, ownershipId: string) {
  return `/garage/${autoId}/mileage?ownershipId=${ownershipId}`;
}

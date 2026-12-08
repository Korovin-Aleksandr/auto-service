import { z } from 'zod';

import { fuelSchema, gasolineGradeIds } from '@/entities/fuel';
import { calendarDateSchema } from '@/shared/lib/calendar-date';
import { rubleAmountSchema } from '@/shared/lib/ruble-amount';

import { resolveMoscowTime } from './date-time';

const draftSchema = z.strictObject({
  date: calendarDateSchema,
  time: z.string(),
  fuelType: z.string(),
  liters: z.string(),
  pricePerLiter: z.string(),
  distanceKm: z.string(),
});

const gasolineGradeSchema = z.enum(gasolineGradeIds);

export type FuelDraft = z.input<typeof draftSchema>;

export function fuelFormSchema(original: string, showGasolineGrades: boolean) {
  return draftSchema.transform((values, ctx) => {
    const refueledAt = resolveMoscowTime(values.date, values.time, original);
    const price = rubleAmountSchema.safeParse(values.pricePerLiter);
    const fuelGrade = showGasolineGrades ? gasolineGradeSchema.safeParse(values.fuelType) : undefined;
    if (fuelGrade && !fuelGrade.success) ctx.addIssue({ code: 'custom', path: ['fuelType'], message: 'Выберите марку бензина.' });
    if (!refueledAt) ctx.addIssue({ code: 'custom', path: ['time'], message: 'Укажите корректное время по Москве.' });
    if (!price.success || price.data === null) ctx.addIssue({
      code: 'custom', path: ['pricePerLiter'], message: price.success ? 'Укажите цену за литр.' : price.error.issues[0].message,
    });
    if (!refueledAt || !price.success || price.data === null || fuelGrade?.success === false) return z.NEVER;

    const result = fuelSchema.safeParse({
      refueledAt,
      fuelType: fuelGrade?.data,
      liters: values.liters,
      pricePerLiter: price.data,
      distanceKm: values.distanceKm,
    });
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: issue.path[0] === 'refueledAt' ? ['time'] : issue.path, message: issue.message });
    }
    return z.NEVER;
  });
}

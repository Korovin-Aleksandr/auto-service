import { z } from 'zod';

export const maxRubleAmountKopecks = 99_999_999_999;

export const rubleAmountSchema = z.string().trim().transform((value) => value.replace(',', '.'))
  .pipe(z.string().regex(/^(?:\d+(?:\.\d{1,2})?)?$/, 'Введите число с точностью до 2 знаков.'))
  .transform((value) => {
    if (!value) return null;
    const [rubles, kopecks = ''] = value.split('.');
    return Number(rubles) * 100 + Number(kopecks.padEnd(2, '0'));
  })
  .refine((value) => value === null || value <= maxRubleAmountKopecks, 'Значение слишком велико.');

const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0 });

export function formatRubles(kopecks: number | bigint) {
  if (typeof kopecks === 'number') return rubles.format(kopecks / 100);
  // A decimal string lets Intl format the kopecks without converting the total to a float.
  return rubles.format(`${kopecks}e-2` as `${number}`);
}

export function formatPriceInput(kopecks: number | null) {
  return kopecks === null ? '' : (kopecks / 100).toFixed(2);
}

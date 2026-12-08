import { z } from 'zod';

import { calendarDateSchema } from '@/shared/lib/calendar-date';
import { rubleAmountSchema } from '@/shared/lib/ruble-amount';

export const expenseCategoryIds = [
  'fuel', 'maintenance', 'repair', 'parts', 'tuning', 'improvement', 'tires', 'detailing',
  'insurance', 'tax', 'parking', 'car_wash', 'toll_road', 'fine', 'other',
] as const;

export type ExpenseCategoryId = typeof expenseCategoryIds[number];

export const expenseCategoryNames: Record<ExpenseCategoryId, string> = {
  fuel: 'Топливо',
  maintenance: 'ТО',
  repair: 'Ремонт',
  parts: 'Запчасти',
  tuning: 'Тюнинг',
  improvement: 'Улучшения',
  tires: 'Шины и диски',
  detailing: 'Детейлинг',
  insurance: 'Страхование',
  tax: 'Налоги',
  parking: 'Парковки',
  car_wash: 'Мойка',
  toll_road: 'Платные дороги',
  fine: 'Штрафы',
  other: 'Прочее',
};

export const expenseSources = ['manual', 'event', 'fuel'] as const;
export type ExpenseSource = typeof expenseSources[number];

export const expenseSourceNames: Record<ExpenseSource, string> = {
  manual: 'Вручную',
  event: 'Журнал',
  fuel: 'Заправка',
};

const categorySchema = z.enum(expenseCategoryIds, { error: 'Выберите категорию.' });

export const expenseSchema = z.strictObject({
  categoryId: categorySchema.refine((id) => id !== 'fuel', 'Топливо учитывается через заправки.'),
  title: z.string().trim().min(1, 'Введите название расхода.').max(150),
  description: z.string().trim().max(500).nullish().transform((value) => value || null),
  amount: rubleAmountSchema.refine((value): value is number => value !== null, 'Укажите сумму.'),
  expenseDate: calendarDateSchema,
});

export const expenseVersionSchema = z.strictObject({ version: z.number().int().positive().max(2_147_483_647) });
export const createExpenseSchema = expenseSchema.extend({ requestId: z.uuid().toLowerCase() });
export const editExpenseSchema = expenseSchema.extend(expenseVersionSchema.shape);

export const expenseFiltersSchema = z.strictObject({
  category: categorySchema.optional(),
  source: z.enum(expenseSources, { error: 'Выберите источник расходов.' }).optional(),
  from: calendarDateSchema.optional(),
  to: calendarDateSchema.optional(),
  page: z.string().regex(/^[1-9]\d{0,4}$/, 'Номер страницы указан неверно.').transform(Number).prefault('1'),
}).refine(({ from, to }) => !from || !to || from <= to, {
  path: ['to'], error: 'Конец периода раньше начала.',
});

export type ExpenseInput = z.input<typeof expenseSchema>;
export type CreateExpense = z.output<typeof createExpenseSchema>;
export type EditExpense = z.output<typeof editExpenseSchema>;
export type ExpenseFilters = z.output<typeof expenseFiltersSchema>;

export type ExpenseDto = {
  id: string;
  categoryId: ExpenseCategoryId;
  title: string;
  description: string | null;
  amount: number;
  expenseDate: string;
  source: ExpenseSource;
  sourceUrl: string | null;
  version: number;
};

export type ExpenseListDto = {
  expenses: ExpenseDto[];
  /** Total for all matching records in whole kopecks, including other pages. */
  totalAmount: string;
  hasNext: boolean;
};

export function expensesUrl(autoId: string, ownershipId: string, params: Record<string, string | number | undefined> = {}) {
  const search = new URLSearchParams({ ownershipId });
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  return `/garage/${autoId}/expenses?${search}`;
}

import { z } from 'zod';

import { calendarDateSchema } from '@/shared/lib/calendar-date';
import { rubleAmountSchema } from '@/shared/lib/ruble-amount';

export const eventCategories = {
  maintenance: 'ТО',
  repair: 'Ремонт',
  tuning: 'Тюнинг',
  improvement: 'Улучшения',
  tires: 'Колёса',
  detailing: 'Детейлинг',
  diagnostics: 'Диагностика',
  bodywork: 'Кузовные работы',
  accident_damage: 'ДТП и повреждения',
  travel: 'Путешествия',
  photoshoot: 'Фотосессии',
  milestone: 'Важные события',
  documents: 'Документы',
  other: 'Прочее',
} as const;

export const executionTypes = {
  unspecified: 'Не указан',
  self: 'Самостоятельно',
  service: 'Автосервис',
  dealer: 'Дилер',
} as const;

export const eventItemTypes = { work: 'Работа', part: 'Запчасть', material: 'Материал' } as const;

export type EventCategoryId = keyof typeof eventCategories;
export type ExecutionType = keyof typeof executionTypes;
export type EventItemType = keyof typeof eventItemTypes;

const itemId = z.uuid().toLowerCase();
const textField = (max: number) => z.string().trim().max(max).prefault('').transform((value) => value || null);

const itemSchema = z.strictObject({
  itemId: itemId.optional(),
  type: z.enum(Object.keys(eventItemTypes) as EventItemType[]),
  name: z.string().trim().min(1, 'Введите название позиции.').max(150),
  manufacturer: textField(120),
  partNumber: textField(80),
  quantity: z.string().trim().prefault('').transform((value) => value.replace(',', '.'))
    .pipe(z.string().regex(/^(?:\d{1,7}(?:\.\d{1,3})?)?$/, 'Введите число с точностью до 3 знаков.'))
    .refine((value) => value === '' || Number(value) > 0, 'Количество должно быть больше нуля.')
    .transform((value) => {
      if (!value) return null;
      const [whole, fraction = ''] = value.split('.');
      return Number(whole) + '.' + fraction.padEnd(3, '0');
    }),
  description: textField(500),
});

const category = z.enum(Object.keys(eventCategories) as EventCategoryId[], { error: 'Выберите категорию.' });
const execution = z.enum(Object.keys(executionTypes) as ExecutionType[]);
const mileage = z.string().trim().regex(/^\d*$/, 'Введите целое число.')
  .transform((value) => value === '' ? null : Number(value))
  .pipe(z.number().int().min(0).max(9_999_999, 'Укажите не больше 9 999 999 км.').nullable());

export const eventSchema = z.strictObject({
  categoryId: category,
  title: z.string().trim().min(1, 'Введите название записи.').max(150),
  description: textField(500),
  eventDate: calendarDateSchema,
  mileage: mileage.prefault(''),
  workCost: rubleAmountSchema.optional(),
  executionType: execution.prefault('unspecified'),
  serviceCenterName: textField(150),
  items: z.array(itemSchema).max(50, 'В записи может быть не более 50 позиций.').default([])
    .refine((items) => {
      const ids = items.flatMap((item) => item.itemId ? [item.itemId] : []);
      return ids.length === new Set(ids).size;
    }, 'Позиции не должны повторяться.'),
});

export const createEventSchema = eventSchema.extend({
  requestId: itemId,
  confirmMileage: z.boolean().optional(),
});

const version = z.number().int().positive();
export const editEventSchema = eventSchema.extend({ version, confirmMileage: z.boolean().optional() });
export const eventVersionSchema = z.strictObject({ version });

const queryMileage = z.string().regex(/^\d{1,7}$/, 'Введите пробег от 0 до 9 999 999 км.')
  .transform(Number).optional();

const historyFiltersSchema = z.strictObject({
  from: calendarDateSchema.optional(),
  to: calendarDateSchema.optional(),
  minMileage: queryMileage,
  maxMileage: queryMileage,
  q: z.string().trim().max(150).optional(),
  page: z.string().regex(/^[1-9]\d{0,4}$/).transform(Number).prefault('1'),
}).refine((filters) => !filters.from || !filters.to || filters.from <= filters.to, {
  path: ['to'], error: 'Конец периода раньше начала.',
}).refine((filters) => filters.minMileage === undefined || filters.maxMileage === undefined
  || filters.minMileage <= filters.maxMileage, {
  path: ['maxMileage'], error: 'Максимальный пробег меньше минимального.',
});

const eventFilterCategory = category.or(z.literal('more'));
export const eventFiltersSchema = historyFiltersSchema.safeExtend({ category: eventFilterCategory.optional() });
export const journalFiltersSchema = historyFiltersSchema.safeExtend({
  category: eventFilterCategory.or(z.enum(['fuel', 'expenses'])).optional(),
});

export type JournalFilters = z.output<typeof journalFiltersSchema>;
export type JournalEntry = {
  id: string;
  kind: 'event' | 'fuel' | 'expense';
  categoryId: EventCategoryId | null;
  title: string;
  date: string;
  mileage: number | null;
  amount: number | null;
  historical: boolean;
  authorName?: string;
};

export const mainEventCategories = ['maintenance', 'repair', 'tuning'] as const;

export type EventInput = z.input<typeof eventSchema>;
export type EventFilters = z.output<typeof eventFiltersSchema>;
export type CreateEvent = z.output<typeof createEventSchema>;
export type EditEvent = z.output<typeof editEventSchema>;
export type EventItem = Omit<z.output<typeof itemSchema>, 'itemId'> & { itemId: string };

export type EventSummary = {
  id: string;
  categoryId: EventCategoryId;
  title: string;
  eventDate: string;
  mileage: number | null;
  workCost: number | null;
  historical: boolean;
  authorName?: string;
};

export type EventSnapshot = Omit<EventSummary, 'id' | 'historical' | 'authorName'> & {
  description: string | null;
  executionType: ExecutionType;
  serviceCenterName: string | null;
  items: EventItem[];
};

export type EventRevision = {
  id: string;
  createdAt: string;
  revisionAuthorName?: string;
  previousData: EventSnapshot;
  newData: EventSnapshot;
};

export type EventDetails = EventSummary & EventSnapshot & {
  version: number;
  createdAt: string;
  updatedAt: string;
  canEdit?: boolean;
  revisions: EventRevision[];
};

export function eventUrl(autoId: string, ownershipId: string, destination = '') {
  return `/garage/${autoId}/journal${destination}?ownershipId=${ownershipId}`;
}

export function eventFilterInput(search: Record<string, string | string[] | undefined>) {
  return {
    category: search.category || undefined,
    from: search.from || undefined,
    to: search.to || undefined,
    minMileage: search.minMileage || undefined,
    maxMileage: search.maxMileage || undefined,
    q: search.q || undefined,
    page: search.page || undefined,
  };
}

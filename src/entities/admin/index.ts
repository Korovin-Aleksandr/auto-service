import { z } from 'zod';

import type { AttachmentType } from '@/entities/attachment/@x/admin';
import { autoIdSchema, licensePlateSchema } from '@/entities/auto/@x/admin';
import {
  eventCategories, eventItemTypes, executionTypes,
  type EventCategoryId, type EventItemType, type ExecutionType,
} from '@/entities/auto-event/@x/admin';
import {
  expenseCategoryIds, type ExpenseCategoryId, type ExpenseSource,
} from '@/entities/expense/@x/admin';
import {
  autoFuelTypeIds, calculateRefuelingCost, fuelTypeIds, profileFuelType, type FuelType,
} from '@/entities/fuel/@x/admin';
import type { MileageSource } from '@/entities/mileage/@x/admin';
import { calendarDateSchema } from '@/shared/lib/calendar-date';
import { maxRubleAmountKopecks, rubleAmountSchema } from '@/shared/lib/ruble-amount';

export const adminUserIdSchema = z.string().trim().min(1, 'Укажите пользователя.').max(128);
export const adminRoleSchema = z.enum(['user', 'admin']);
export const adminAuditTargetSchema = z.enum(['user', 'auto', 'ownership', 'catalog']);
export const adminUserStatusFilterSchema = z.enum(['all', 'active', 'frozen']);

const emailSchema = z.string().trim().toLowerCase().pipe(z.email({ error: 'Введите корректный email.' }));
const vinSchema = z.string().trim().regex(
  /^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$/,
  'Введите 17 латинских букв и цифр без I, O и Q.',
).toUpperCase();

function textField(max: number) {
  return z.string().trim().max(max, `Максимум ${max} символов.`).transform((value) => value || null);
}

function wholeNumber(min: number, max: number) {
  return z.string().trim().regex(/^\d*$/, 'Введите целое число.')
    .transform((value) => (value === '' ? null : Number(value)))
    .pipe(z.number().int().min(min).max(max).nullable());
}

function decimalField(max: number, scale: number, positive = false) {
  return z.string().trim().transform((value) => value.replace(',', '.'))
    .pipe(z.string().regex(
      new RegExp(`^(?:\\d+(?:\\.\\d{1,${scale}})?)?$`),
      `Введите число с точностью до ${scale} знаков.`,
    ))
    .refine((value) => value === '' || !positive || Number(value) > 0, 'Значение должно быть больше нуля.')
    .refine((value) => Number(value) <= max, 'Значение слишком велико.')
    .transform((value) => value || null);
}

const optionalCalendarDateSchema = z.string().trim().transform((value) => value || null).pipe(
  calendarDateSchema.nullable(),
);

const optionalNewPasswordSchema = z.string().transform((value) => value === '' ? undefined : value).pipe(
  z.string().min(8, 'Пароль должен содержать минимум 8 символов.').max(128, 'Пароль слишком длинный.').optional(),
);

export const adminCreateUserSchema = z.strictObject({
  name: z.string().trim().min(1, 'Введите имя.').max(128, 'Максимум 128 символов.'),
  email: emailSchema,
  password: z.string().min(8, 'Пароль должен содержать минимум 8 символов.').max(128, 'Пароль слишком длинный.'),
  role: adminRoleSchema,
  emailVerified: z.boolean(),
});

export const adminEditUserSchema = z.strictObject({
  name: z.string().trim().min(1, 'Введите имя.').max(128, 'Максимум 128 символов.'),
  email: emailSchema,
  role: adminRoleSchema,
  emailVerified: z.boolean(),
  newPassword: optionalNewPasswordSchema,
});

export const adminFreezeUserSchema = z.strictObject({
  reason: z.string().trim().min(1, 'Укажите причину заморозки.').max(500, 'Максимум 500 символов.'),
});

const autoCoreFields = {
  vin: vinSchema,
  brandId: z.uuid({ error: 'Выберите марку.' }),
  modelId: z.uuid({ error: 'Выберите модель.' }),
  generation: textField(80),
  productionYear: wholeNumber(1886, 2100),
  engineCode: textField(50),
  engineVolume: decimalField(99.99, 2, true),
  horsepower: wholeNumber(1, 9999),
  fuelType: z.string().transform(profileFuelType).pipe(
    z.enum(autoFuelTypeIds, { error: 'Выберите тип топлива.' }),
  ),
  transmission: textField(50),
  driveType: textField(50),
  bodyType: textField(50),
  color: textField(50),
};

export const adminEditAutoSchema = z.strictObject(autoCoreFields);

export const adminCreateAutoSchema = z.strictObject({
  ...autoCoreFields,
  userId: adminUserIdSchema,
  licensePlate: licensePlateSchema,
  startedAt: calendarDateSchema,
  purchaseMileage: wholeNumber(0, 9_999_999),
  purchasePrice: rubleAmountSchema,
  nickname: textField(80),
  description: textField(1000),
  ratingEnabled: z.boolean(),
});

const ownershipBaseSchema = z.strictObject({
  userId: adminUserIdSchema,
  licensePlate: licensePlateSchema,
  status: z.enum(['active', 'ended']),
  startedAt: calendarDateSchema,
  endedAt: optionalCalendarDateSchema,
  purchaseMileage: wholeNumber(0, 9_999_999),
  saleMileage: wholeNumber(0, 9_999_999),
  purchasePrice: rubleAmountSchema,
  salePrice: rubleAmountSchema,
  nickname: textField(80),
  description: textField(1000),
  isPrimary: z.boolean(),
  ratingEnabled: z.boolean(),
});

function validateOwnershipState(
  data: z.output<typeof ownershipBaseSchema>,
  ctx: z.RefinementCtx,
) {
  if (data.status === 'active') {
    if (data.endedAt !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['endedAt'],
        message: 'Для активного владения дата окончания должна быть пустой.',
      });
    }
    if (data.saleMileage !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['saleMileage'],
        message: 'Для активного владения пробег продажи должен быть пустым.',
      });
    }
    if (data.salePrice !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['salePrice'],
        message: 'Для активного владения цена продажи должна быть пустой.',
      });
    }
  } else {
    if (!data.endedAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['endedAt'],
        message: 'Укажите дату окончания владения.',
      });
    } else if (data.endedAt < data.startedAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['endedAt'],
        message: 'Дата окончания не может быть раньше даты начала.',
      });
    }
    if (data.isPrimary) {
      ctx.addIssue({
        code: 'custom',
        path: ['isPrimary'],
        message: 'Завершённое владение не может быть основным.',
      });
    }
    if (data.ratingEnabled) {
      ctx.addIssue({
        code: 'custom',
        path: ['ratingEnabled'],
        message: 'Завершённое владение не участвует в рейтинге.',
      });
    }
  }
}

export const adminOwnershipSchema = ownershipBaseSchema.superRefine(validateOwnershipState);

const eventCategoryKeys = Object.keys(eventCategories) as EventCategoryId[];
const eventItemTypeKeys = Object.keys(eventItemTypes) as EventItemType[];
const executionTypeKeys = Object.keys(executionTypes) as ExecutionType[];

const adminEventItemSchema = z.strictObject({
  itemId: z.uuid().toLowerCase().optional(),
  type: z.enum(eventItemTypeKeys),
  name: z.string().trim().min(1, 'Введите название позиции.').max(150, 'Максимум 150 символов.'),
  manufacturer: textField(120),
  partNumber: textField(80),
  quantity: z.string().trim().transform((value) => value.replace(',', '.'))
    .pipe(z.string().regex(/^(?:\d{1,7}(?:\.\d{1,3})?)?$/, 'Введите число с точностью до 3 знаков.'))
    .refine((value) => value === '' || Number(value) > 0, 'Количество должно быть больше нуля.')
    .transform((value) => {
      if (!value) return null;
      const [whole, fraction = ''] = value.split('.');
      return `${Number(whole)}.${fraction.padEnd(3, '0')}`;
    }),
  description: textField(500),
});

export const adminEventSchema = z.strictObject({
  ownershipId: autoIdSchema,
  categoryId: z.enum(eventCategoryKeys, { error: 'Выберите категорию.' }),
  title: z.string().trim().min(1, 'Введите название события.').max(150, 'Максимум 150 символов.'),
  description: textField(500),
  eventDate: calendarDateSchema,
  mileage: wholeNumber(0, 9_999_999),
  workCost: rubleAmountSchema,
  executionType: z.enum(executionTypeKeys),
  serviceCenterName: textField(150),
  items: z.array(adminEventItemSchema).max(50, 'Не более 50 позиций.').refine((items) => {
    const ids = items.flatMap((item) => (item.itemId ? [item.itemId] : []));
    return ids.length === new Set(ids).size;
  }, 'Позиции не должны повторяться.'),
});

const adminDateTimeSchema = z.string().trim().min(1, 'Укажите дату и время.').transform((value, ctx) => {
  const withZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)
    ? `${value.length === 16 ? `${value}:00` : value}+03:00`
    : value;
  const ms = Date.parse(withZone);
  if (Number.isNaN(ms)) {
    ctx.addIssue({ code: 'custom', message: 'Укажите корректную дату и время.' });
    return z.NEVER;
  }
  return new Date(ms).toISOString();
});

const positiveDecimal = (regex: RegExp, error: string, zeroError: string) =>
  z.string().trim().transform((value) => value.replace(',', '.'))
    .pipe(z.string().regex(regex, error))
    .refine((value) => /[1-9]/.test(value), zeroError);

export const adminFuelSchema = z.strictObject({
  ownershipId: autoIdSchema,
  refueledAt: adminDateTimeSchema,
  fuelType: z.enum(fuelTypeIds, { error: 'Выберите тип топлива.' }),
  liters: positiveDecimal(
    /^\d{1,7}(?:\.\d{1,3})?$/,
    'Укажите литры (до 3 знаков после запятой).',
    'Количество топлива должно быть больше нуля.',
  ),
  pricePerLiter: rubleAmountSchema.refine(
    (value): value is number => value !== null && value > 0,
    'Укажите цену за литр больше нуля.',
  ),
  distanceKm: positiveDecimal(
    /^\d{1,9}(?:\.\d)?$/,
    'Укажите расстояние (до 1 знака после запятой).',
    'Расстояние должно быть больше нуля.',
  ),
  odometer: wholeNumber(0, 9_999_999),
  gasStation: textField(150),
  description: textField(500),
}).refine(
  ({ liters, pricePerLiter }) => calculateRefuelingCost(liters, pricePerLiter) <= BigInt(maxRubleAmountKopecks),
  { path: ['pricePerLiter'], error: 'Итоговая стоимость заправки слишком велика.' },
);

export const adminExpenseSchema = z.strictObject({
  ownershipId: autoIdSchema,
  categoryId: z.enum(expenseCategoryIds, { error: 'Выберите категорию.' }).refine(
    (value) => value !== 'fuel',
    'Топливо учитывается через заправки.',
  ),
  title: z.string().trim().min(1, 'Введите название расхода.').max(150, 'Максимум 150 символов.'),
  description: textField(500),
  amount: rubleAmountSchema.refine((value): value is number => value !== null, 'Укажите сумму расхода.'),
  expenseDate: calendarDateSchema,
});

export const adminMileageSchema = z.strictObject({
  ownershipId: autoIdSchema,
  recordedAt: calendarDateSchema,
  mileage: wholeNumber(0, 9_999_999).refine((value): value is number => value !== null, 'Укажите пробег.'),
  note: textField(500),
});

export type AdminEventInput = z.input<typeof adminEventSchema>;
export type AdminEvent = z.output<typeof adminEventSchema>;
export type AdminFuelInput = z.input<typeof adminFuelSchema>;
export type AdminFuel = z.output<typeof adminFuelSchema>;
export type AdminExpenseInput = z.input<typeof adminExpenseSchema>;
export type AdminExpense = z.output<typeof adminExpenseSchema>;
export type AdminMileageInput = z.input<typeof adminMileageSchema>;
export type AdminMileage = z.output<typeof adminMileageSchema>;

export type AdminRole = z.output<typeof adminRoleSchema>;
export type AdminAuditTargetType = z.output<typeof adminAuditTargetSchema>;
export type AdminCreateUserInput = z.input<typeof adminCreateUserSchema>;
export type AdminCreateUser = z.output<typeof adminCreateUserSchema>;
export type AdminEditUserInput = z.input<typeof adminEditUserSchema>;
export type AdminEditUser = z.output<typeof adminEditUserSchema>;
export type AdminFreezeUserInput = z.input<typeof adminFreezeUserSchema>;
export type AdminCreateAutoInput = z.input<typeof adminCreateAutoSchema>;
export type AdminCreateAuto = z.output<typeof adminCreateAutoSchema>;
export type AdminEditAutoInput = z.input<typeof adminEditAutoSchema>;
export type AdminEditAuto = z.output<typeof adminEditAutoSchema>;
export type AdminOwnershipInput = z.input<typeof adminOwnershipSchema>;
export type AdminOwnership = z.output<typeof adminOwnershipSchema>;

export { autoIdSchema };

export type AdminStatsDto = {
  usersTotal: number;
  usersFrozen: number;
  adminsTotal: number;
  autosTotal: number;
  activeOwnershipsTotal: number;
  eventsTotal: number;
  fuelRecordsTotal: number;
  expensesTotal: number;
  reportsTotal: number;
};

export type AdminUserDto = {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  emailVerified: boolean;
  frozenAt: string | null;
  frozenReason: string | null;
  createdAt: string;
  activeAutosCount: number;
  totalOwnershipsCount: number;
  activeSessionsCount: number;
};

export type AdminUserListResponse = {
  users: AdminUserDto[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminAutoListItemDto = {
  id: string;
  vin: string;
  brandId: string;
  brand: string;
  modelId: string;
  model: string;
  generation: string | null;
  productionYear: number | null;
  fuelType: string;
  color: string | null;
  createdAt: string;
  activeOwnership: {
    id: string;
    userId: string;
    ownerName: string;
    ownerEmail: string;
    licensePlate: string;
    startedAt: string;
    nickname: string | null;
    ratingEnabled: boolean;
  } | null;
  ownershipsCount: number;
  eventsCount: number;
  fuelRecordsCount: number;
  expensesCount: number;
  reportsCount: number;
};

export type AdminAutoListResponse = {
  autos: AdminAutoListItemDto[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminOwnershipDto = {
  id: string;
  autoId: string;
  userId: string;
  ownerName: string;
  ownerEmail: string;
  licensePlate: string;
  status: 'active' | 'ended';
  startedAt: string;
  endedAt: string | null;
  purchaseMileage: number | null;
  saleMileage: number | null;
  purchasePrice: number | null;
  salePrice: number | null;
  nickname: string | null;
  description: string | null;
  isPrimary: boolean;
  ratingEnabled: boolean;
  eventsCount: number;
  fuelRecordsCount: number;
  expensesCount: number;
  mileageRecordsCount: number;
  attachmentsCount: number;
  coauthorsCount: number;
  createdAt: string;
};

export type AdminAutoDetailDto = {
  id: string;
  vin: string;
  brandId: string;
  brand: string;
  modelId: string;
  model: string;
  generation: string | null;
  productionYear: number | null;
  engineCode: string | null;
  engineVolume: string | null;
  horsepower: number | null;
  fuelType: string;
  transmission: string | null;
  driveType: string | null;
  bodyType: string | null;
  color: string | null;
  createdAt: string;
  updatedAt: string;
  reportsCount: number;
  ownerships: AdminOwnershipDto[];
};

export type AdminAuditLogDto = {
  id: string;
  adminUserId: string | null;
  adminEmail: string;
  action: string;
  targetType: AdminAuditTargetType;
  targetId: string | null;
  summary: string;
  details: Record<string, unknown> | null;
  createdAt: string;
};

export type AdminAuditListResponse = {
  logs: AdminAuditLogDto[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminDeleteResultDto = {
  success: true;
  deletedAutos?: number;
  deletedS3Objects: number;
  s3CleanupWarning?: string;
};

export type AdminEventItemDto = {
  itemId: string;
  type: EventItemType;
  name: string;
  manufacturer: string | null;
  partNumber: string | null;
  quantity: string | null;
  description: string | null;
};

export type AdminEventDto = {
  id: string;
  ownershipId: string;
  authorId: string;
  authorName: string;
  categoryId: EventCategoryId;
  title: string;
  description: string | null;
  eventDate: string;
  mileage: number | null;
  workCost: number | null;
  executionType: ExecutionType;
  serviceCenterName: string | null;
  version: number;
  items: AdminEventItemDto[];
  attachmentsCount: number;
  createdAt: string;
};

export type AdminFuelRecordDto = {
  id: string;
  ownershipId: string;
  expenseId: string;
  authorId: string;
  authorName: string;
  fuelType: FuelType;
  liters: string;
  pricePerLiter: number;
  totalAmount: number;
  distanceKm: string | null;
  consumptionPer100Km: number | null;
  odometer: number | null;
  gasStation: string | null;
  description: string | null;
  refueledAt: string;
  version: number;
  attachmentsCount: number;
  createdAt: string;
};

export type AdminExpenseDto = {
  id: string;
  ownershipId: string;
  eventId: string | null;
  authorId: string;
  authorName: string;
  source: ExpenseSource;
  categoryId: ExpenseCategoryId;
  title: string;
  description: string | null;
  amount: number;
  expenseDate: string;
  version: number;
  attachmentsCount: number;
  createdAt: string;
};

export type AdminMileageRecordDto = {
  id: string;
  ownershipId: string;
  eventId: string | null;
  fuelRecordId: string | null;
  authorId: string;
  authorName: string;
  mileage: number;
  recordedAt: string;
  source: MileageSource;
  note: string | null;
  version: number;
  createdAt: string;
};

export type AdminAttachmentDto = {
  id: string;
  ownershipId: string | null;
  eventId: string | null;
  fuelRecordId: string | null;
  expenseId: string | null;
  uploadedBy: string;
  uploaderName: string;
  type: AttachmentType;
  fileName: string;
  mimeType: string;
  size: number;
  hasThumbnail: boolean;
  createdAt: string;
};

export type AdminAutoRecordsResponse = {
  events: AdminEventDto[];
  fuelRecords: AdminFuelRecordDto[];
  expenses: AdminExpenseDto[];
  mileageRecords: AdminMileageRecordDto[];
  attachments: AdminAttachmentDto[];
};

const moscowParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Moscow',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatMoscowDateTimeInput(iso: string) {
  const parts = Object.fromEntries(
    moscowParts.formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export const adminAuditTargetLabels: Record<AdminAuditTargetType, string> = {
  user: 'Пользователь',
  auto: 'Автомобиль',
  ownership: 'Владение',
  catalog: 'Справочник',
};

export const adminAuditActionLabels: Record<string, string> = {
  'user.create': 'Создание пользователя',
  'user.update': 'Изменение пользователя',
  'user.freeze': 'Заморозка пользователя',
  'user.unfreeze': 'Разморозка пользователя',
  'user.delete': 'Удаление пользователя',
  'auto.create': 'Добавление авто',
  'auto.update': 'Редактирование авто',
  'auto.delete': 'Удаление авто',
  'ownership.create': 'Добавление владения',
  'ownership.update': 'Редактирование владения',
  'ownership.delete': 'Удаление владения',
  'event.create': 'Добавление события',
  'event.update': 'Редактирование события',
  'event.delete': 'Удаление события',
  'fuel.create': 'Добавление заправки',
  'fuel.update': 'Редактирование заправки',
  'fuel.delete': 'Удаление заправки',
  'expense.create': 'Добавление расхода',
  'expense.update': 'Редактирование расхода',
  'expense.delete': 'Удаление расхода',
  'mileage.create': 'Добавление пробега',
  'mileage.update': 'Редактирование пробега',
  'mileage.delete': 'Удаление пробега',
  'attachment.delete': 'Удаление файла',
  'catalog.create': 'Добавление в справочник',
  'catalog.update': 'Изменение справочника',
};

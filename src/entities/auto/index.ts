import { z } from 'zod';

import { autoFuelTypeIds, profileFuelType } from '@/entities/fuel/@x/auto';
import type { MileageSource } from '@/entities/mileage/@x/auto';
import { calendarDateSchema } from '@/shared/lib/calendar-date';
import { rubleAmountSchema } from '@/shared/lib/ruble-amount';

import { licensePlatePattern, normalizeLicensePlate } from './license-plate';

export { licensePlatePattern, normalizeLicensePlate };

export const autoIdSchema = z.uuid().toLowerCase();
const vinSchema = z.string().trim().regex(
  /^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$/, 'Введите 17 латинских букв и цифр без I, O и Q.',
).toUpperCase();

export const licensePlateSchema = z.string()
  .transform(normalizeLicensePlate)
  .pipe(z.string().regex(
    licensePlatePattern,
    'Введите гос. номер формата A123BC77 или A123BC177 (допустимы 12 букв РФ и цифры).',
  ));

function textField(max: number) {
  return z.string().trim().max(max).transform((value) => value || null);
}

function wholeNumber(min: number, max: number) {
  return z.string().trim().regex(/^\d*$/, 'Введите целое число.')
    .transform((value) => value === '' ? null : Number(value))
    .pipe(z.number().int().min(min).max(max).nullable());
}

function decimalField(max: number, scale: number, positive = false) {
  return z.string().trim().transform((value) => value.replace(',', '.'))
    .pipe(z.string().regex(new RegExp(`^(?:\\d+(?:\\.\\d{1,${scale}})?)?$`), `Введите число с точностью до ${scale} знаков.`))
    .refine((value) => value === '' || !positive || Number(value) > 0, 'Значение должно быть больше нуля.')
    .refine((value) => Number(value) <= max, 'Значение слишком велико.')
    .transform((value) => value || null);
}

const fields = {
  licensePlate: licensePlateSchema,
  brandId: z.uuid({ error: 'Выберите марку.' }),
  modelId: z.uuid({ error: 'Выберите модель.' }),
  generation: textField(80),
  productionYear: wholeNumber(1886, 2100),
  engineCode: textField(50),
  engineVolume: decimalField(99.99, 2, true),
  horsepower: wholeNumber(1, 9999),
  fuelType: z.string().transform(profileFuelType).pipe(z.enum(autoFuelTypeIds, { error: 'Выберите топливо автомобиля.' })),
  transmission: textField(50),
  driveType: textField(50),
  bodyType: textField(50),
  color: textField(50),
  nickname: textField(80),
  description: textField(1000),
  startedAt: calendarDateSchema,
  purchaseMileage: wholeNumber(0, 9_999_999),
  purchasePrice: rubleAmountSchema,
};

const { startedAt, ...editableFields } = fields;

export const createAutoSchema = z.strictObject({ ...editableFields, startedAt, vin: vinSchema });
export const editAutoSchema = z.strictObject({
  ...editableFields,
  confirmedPurchaseMileage: z.number().int().min(0).max(9_999_999).nullish(),
}).partial();
export const finishOwnershipSchema = z.strictObject({
  endedAt: calendarDateSchema,
  saleMileage: wholeNumber(0, 9_999_999),
  salePrice: rubleAmountSchema,
  confirmedSaleMileage: z.number().int().min(0).max(9_999_999).nullish(),
});

export type AutoInput = z.input<typeof createAutoSchema>;
export type EditAuto = z.output<typeof editAutoSchema>;
export type CreateAuto = z.output<typeof createAutoSchema>;
export type FinishOwnership = z.output<typeof finishOwnershipSchema>;
export type AutoAccessRole = 'owner' | 'editor';

export type AutoMemberDto = {
  id: string;
  userId: string;
  name: string;
  email: string;
  joinedAt: string;
};

export type AutoInviteDto = {
  id: string;
  expiresAt: string;
  createdAt: string;
};

export type InvitePreviewDto = {
  status: 'valid' | 'expired' | 'used' | 'revoked' | 'not_found';
  auto?: {
    id: string;
    brand: string;
    model: string;
    productionYear: number | null;
    licensePlate: string;
    inviterName: string;
  };
};

export type ActiveAutoTarget = {
  id: string;
  ownershipId: string;
  isPrimary: boolean;
  label: string;
  licensePlate: string;
  accessRole: AutoAccessRole;
};

export type CatalogItem = { id: string; name: string };
export type CatalogModel = CatalogItem & { brandId: string };

export type OwnedAuto = {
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
  ownershipId: string;
  licensePlate: string;
  startedAt: string;
  endedAt: string | null;
  status: 'active' | 'ended';
  source: 'user_declared';
  verificationStatus: 'unverified';
  nickname: string | null;
  description: string | null;
  purchaseMileage: number | null;
  saleMileage: number | null;
  purchasePrice: number | null;
  salePrice: number | null;
  isPrimary: boolean;
  ratingEnabled: boolean;
  coverImageId: string | null;
  accessRole: AutoAccessRole;
  ownerName: string;
  hasCoauthors: boolean;
  currentMileage: {
    mileage: number;
    recordedAt: string;
    source: MileageSource;
  } | null;
};

export type GarageAuto = OwnedAuto & {
  eventCount: number;
  /** Whole kopecks as a decimal integer string. */
  totalExpenses: string;
};

export function autoUrl(autoId: string, ownershipId: string, screen = '') {
  return `/garage/${autoId}${screen}?ownershipId=${ownershipId}`;
}

export const catalogNameSchema = z.string().trim().min(1, 'Введите название.').max(80)
  .refine((name) => /[\p{L}\p{N}]/u.test(name), 'Название должно содержать букву или цифру.');

const catalogBrandSchema = z.strictObject({ kind: z.literal('brand'), name: catalogNameSchema });
const catalogModelSchema = z.strictObject({
  kind: z.literal('model'), name: catalogNameSchema, brandId: autoIdSchema,
});

export const createCatalogSchema = z.discriminatedUnion('kind', [catalogBrandSchema, catalogModelSchema]);
export const editCatalogSchema = z.discriminatedUnion('kind', [
  catalogBrandSchema.extend({ id: autoIdSchema }),
  catalogModelSchema.omit({ brandId: true }).extend({ id: autoIdSchema }),
]);

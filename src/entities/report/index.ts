import { z } from 'zod';

import type { AttachmentType } from '@/entities/attachment/@x/report';
import { licensePlateSchema, normalizeLicensePlate } from '@/entities/auto/@x/report';
import type { EventCategoryId, EventItemType, ExecutionType } from '@/entities/auto-event/@x/report';
import type { MileageSource } from '@/entities/mileage/@x/report';

export { normalizeLicensePlate };

export const reportAccessModes = ['preview_only', 'test_free', 'paid'] as const;
export type ReportAccessMode = typeof reportAccessModes[number];

export const reportStatuses = ['ready', 'expired'] as const;
export type ReportStatus = typeof reportStatuses[number];

/**
 * Единственные типы вложений, допустимые в публичном отчёте (BR-08):
 * фото работ и запчастей, привязанные к событиям. Чеки, заказ-наряды,
 * диагностика, прочие документы и вложения расходов/заправок строго исключены.
 */
export const publicReportAttachmentTypes = ['work_photo', 'part_photo'] as const satisfies readonly AttachmentType[];
export type PublicReportAttachmentType = typeof publicReportAttachmentTypes[number];

export const publicSearchSchema = z.strictObject({
  licensePlate: licensePlateSchema,
});

export const createPublicReportSchema = z.strictObject({
  licensePlate: licensePlateSchema,
});

export const reportCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^RPT-[A-F0-9]{12}$/, 'Некорректный код отчёта.');

export type PublicSearchInput = z.input<typeof publicSearchSchema>;
export type PublicSearchValues = z.output<typeof publicSearchSchema>;

/**
 * Маскирует VIN так, чтобы полный 17-символьный номер никогда не попадал
 * в публичный предпросмотр или отчёт (например, JTN•••••••48291).
 */
export function maskVin(vin: string): string {
  const clean = vin.trim().toUpperCase();
  if (clean.length <= 6) {
    return '•'.repeat(Math.max(clean.length, 6));
  }
  if (clean.length < 10) {
    return `${clean.slice(0, 2)}•••••${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 3)}•••••••${clean.slice(-5)}`;
}

export function formatLicensePlate(plate: string): string {
  const clean = normalizeLicensePlate(plate);
  const match = clean.match(/^([ABEKMHOPCTYX])(\d{3})([ABEKMHOPCTYX]{2})(\d{2,3})$/);
  if (!match) return clean;
  return `${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
}

export const publicSearchPreviewSchema = z.object({
  brand: z.string(),
  model: z.string(),
  generation: z.string().nullable(),
  productionYear: z.number().int().nullable(),
  licensePlate: z.string(),
  maskedVin: z.string(),
  hasCover: z.boolean(),
  coverToken: z.string().nullable().optional(),
  totalRecordsCount: z.number().int().nonnegative(),
  journalStartedAt: z.string().nullable(),
  ownershipPeriodsCount: z.number().int().nonnegative(),
  hasPhotos: z.boolean(),
  photosCount: z.number().int().nonnegative(),
});

export type PublicSearchPreviewDto = z.infer<typeof publicSearchPreviewSchema>;

export const publicSearchResponseSchema = z.discriminatedUnion('found', [
  z.object({
    found: z.literal(false),
    normalizedPlate: z.string(),
  }),
  z.object({
    found: z.literal(true),
    normalizedPlate: z.string(),
    preview: publicSearchPreviewSchema,
  }),
]);

export type PublicSearchResponseDto = z.infer<typeof publicSearchResponseSchema>;

export const createPublicReportResponseSchema = z.object({
  code: reportCodeSchema,
  url: z.string().startsWith('/reports/'),
  accessMode: z.enum(reportAccessModes),
});

export type CreatePublicReportResponseDto = z.infer<typeof createPublicReportResponseSchema>;

export type ReportMileagePointDto = {
  id: string;
  mileage: number;
  recordedAt: string;
  source: MileageSource;
  lowerThanPrevious: boolean;
};

export type ReportPlateHistoryDto = {
  licensePlate: string;
  /** Московская календарная дата (YYYY-MM-DD). */
  effectiveFrom: string;
  /** Московская календарная дата (YYYY-MM-DD) или null для актуального номера. */
  effectiveTo: string | null;
};

export type ReportAttachmentDto = {
  id: string;
  type: PublicReportAttachmentType;
  mimeType: string;
  fileName: string;
  hasThumbnail: boolean;
  createdAt: string;
};

export type ReportEventItemDto = {
  type: EventItemType;
  name: string;
  manufacturer: string | null;
  partNumber: string | null;
  quantity: string | null;
  description: string | null;
};

export type ReportEventDto = {
  id: string;
  categoryId: EventCategoryId;
  title: string;
  description: string | null;
  eventDate: string;
  mileage: number | null;
  executionType: ExecutionType;
  serviceCenterName: string | null;
  revisionCount: number;
  backdated: boolean;
  createdAt: string;
  items: ReportEventItemDto[];
  attachments: ReportAttachmentDto[];
};

export type ReportOwnerPeriodDto = {
  /** Порядковый номер владельца в хронологии автомобиля (1, 2, ...), без персональных данных. */
  ownerNumber: number;
  startedAt: string;
  endedAt: string | null;
  status: 'active' | 'ended';
  eventsCount: number;
  events: ReportEventDto[];
};

export type ReportFuelSummaryDto = {
  refuelingsCount: number;
  calculatedCount: number;
  totalLiters: string;
  totalDistanceKm: string;
  averageConsumption: number | null;
};

export type FullAutoReportSnapshot = {
  schemaVersion: 2;
  generatedAt: string;
  passport: {
    brand: string;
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
    licensePlate: string;
    maskedVin: string;
    hasCover: boolean;
  };
  summary: {
    latestMileage: number | null;
    latestMileageDate: string | null;
    hasMileageAnomaly: boolean;
    totalRecordsCount: number;
    eventsCount: number;
    fuelCount: number;
    photosCount: number;
    journalStartedAt: string | null;
    ownershipPeriodsCount: number;
  };
  mileageHistory: ReportMileagePointDto[];
  plateHistory: ReportPlateHistoryDto[];
  ownerPeriods: ReportOwnerPeriodDto[];
  fuelSummary: ReportFuelSummaryDto | null;
  attachments: ReportAttachmentDto[];
};

export type ReportEntitlementDto = {
  unlocked: boolean;
  accessMode: ReportAccessMode;
  billingEnabled: boolean;
  canUnlockForTest: boolean;
  priceRubKopecks: number;
};

export type AutoReportPageDto = {
  code: string;
  status: ReportStatus;
  generatedAt: string;
  unlockedAt: string | null;
  preview: PublicSearchPreviewDto;
  entitlement: ReportEntitlementDto;
  snapshot: FullAutoReportSnapshot | null;
};

export function publicSearchCoverUrl(token: string) {
  return `/api/public/reports/cover?token=${encodeURIComponent(token)}`;
}

export function publicReportCoverUrl(code: string) {
  return `/api/public/reports/${encodeURIComponent(code)}/cover`;
}

export function publicReportAttachmentUrl(code: string, attachmentId: string, variant?: 'thumbnail') {
  const base = `/api/public/reports/${encodeURIComponent(code)}/attachments/${encodeURIComponent(attachmentId)}`;
  return variant === 'thumbnail' ? `${base}?variant=thumbnail` : base;
}

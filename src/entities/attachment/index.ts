import { z } from 'zod';

import {
  allowedDocumentMimeTypes, allowedImageMimeTypes, attachmentKindIds, attachmentKindOfMime, attachmentMaxDimensions,
  attachmentQuotas, attachmentThumbnailUrl, attachmentTypeIds, attachmentTypeNames, attachmentUrl, avatarUrl,
  documentTypeIds, isPhotoOnlyAttachmentType, maxAttachmentSizeBytes, photoTypeIds,
} from './model';

export {
  allowedDocumentMimeTypes, allowedImageMimeTypes, attachmentKindIds, attachmentKindOfMime, attachmentMaxDimensions,
  attachmentQuotas, attachmentThumbnailUrl, attachmentTypeIds, attachmentTypeNames, attachmentUrl, avatarUrl,
  documentTypeIds, isPhotoOnlyAttachmentType, maxAttachmentSizeBytes, photoTypeIds,
};
export type {
  AttachmentDto, AttachmentKind, AttachmentType, CropArea, DocumentType, PhotoType,
} from './model';

export const attachmentIdSchema = z.uuid();

export const cropAreaSchema = z.strictObject({
  x: z.number().int().min(0).max(100_000),
  y: z.number().int().min(0).max(100_000),
  width: z.number().int().min(1).max(100_000),
  height: z.number().int().min(1).max(100_000),
});

/** Поле `crop` в multipart-форме: JSON-строка с областью кадрирования. */
export const cropFieldSchema = z.string().max(1000).transform((value, ctx) => {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    ctx.addIssue({ code: 'custom', message: 'Некорректные параметры кадрирования.' });
    return z.NEVER;
  }
}).pipe(cropAreaSchema);

export const attachmentTypeSchema = z.enum(attachmentTypeIds);
export const photoTypeSchema = z.enum(photoTypeIds);
export const documentTypeSchema = z.enum(documentTypeIds);

export const attachmentDtoSchema = z.object({
  id: z.uuid(),
  type: attachmentTypeSchema,
  fileName: z.string(),
  mimeType: z.string(),
  size: z.number().int().nonnegative(),
  eventId: z.uuid().nullable(),
  fuelRecordId: z.uuid().nullable(),
  expenseId: z.uuid().nullable(),
  hasThumbnail: z.boolean(),
  createdAt: z.string(),
});

export const uploadAttachmentResponseSchema = z.object({
  attachment: attachmentDtoSchema,
});

export const listAttachmentsResponseSchema = z.object({
  attachments: z.array(attachmentDtoSchema),
});

export const attachmentFiltersSchema = z.strictObject({
  ownershipId: z.uuid().optional(),
  eventId: z.uuid().optional(),
  fuelRecordId: z.uuid().optional(),
  expenseId: z.uuid().optional(),
  kind: z.enum(attachmentKindIds).optional(),
}).refine((value) => [value.eventId, value.fuelRecordId, value.expenseId].filter(Boolean).length <= 1, {
  error: 'Укажите не более одной записи.',
});

export type AttachmentFilters = z.output<typeof attachmentFiltersSchema>;
export type CropAreaInput = z.output<typeof cropAreaSchema>;

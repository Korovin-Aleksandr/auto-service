export const attachmentTypeIds = [
  'user_avatar', 'auto_photo', 'work_photo', 'part_photo', 'receipt', 'work_order', 'diagnostics', 'other',
] as const;
export type AttachmentType = typeof attachmentTypeIds[number];

export const photoTypeIds = ['auto_photo', 'work_photo', 'part_photo'] as const;
export type PhotoType = typeof photoTypeIds[number];

export const documentTypeIds = ['receipt', 'work_order', 'diagnostics', 'other'] as const;
export type DocumentType = typeof documentTypeIds[number];

export const attachmentTypeNames: Record<AttachmentType, string> = {
  user_avatar: 'Фото профиля',
  auto_photo: 'Фото автомобиля',
  work_photo: 'Фото работ',
  part_photo: 'Фото запчастей',
  receipt: 'Чек',
  work_order: 'Заказ-наряд',
  diagnostics: 'Диагностика',
  other: 'Прочее',
};

export const attachmentKindIds = ['photos', 'documents'] as const;
export type AttachmentKind = typeof attachmentKindIds[number];

/** 25 МБ — согласованный лимит размера загружаемого файла. */
export const maxAttachmentSizeBytes = 26_214_400;

export const attachmentMaxDimensions = { avatar: 512, photo: 1920 } as const;

export const allowedImageMimeTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const allowedDocumentMimeTypes = ['application/pdf'] as const;

export const attachmentQuotas = { fuelRecord: 1, event: 5, expense: 5 } as const;

const photoOnlyTypeSet: ReadonlySet<AttachmentType> = new Set(['user_avatar', 'auto_photo', 'work_photo', 'part_photo']);

export function isPhotoOnlyAttachmentType(type: AttachmentType): boolean {
  return photoOnlyTypeSet.has(type);
}

export type CropArea = { x: number; y: number; width: number; height: number };

export type AttachmentDto = {
  id: string;
  type: AttachmentType;
  fileName: string;
  mimeType: string;
  size: number;
  eventId: string | null;
  fuelRecordId: string | null;
  expenseId: string | null;
  hasThumbnail: boolean;
  createdAt: string;
};

export function attachmentUrl(autoId: string, attachmentId: string, ownershipId?: string) {
  const search = ownershipId ? `?ownershipId=${encodeURIComponent(ownershipId)}` : '';
  return `/api/autos/${autoId}/attachments/${attachmentId}${search}`;
}

export function attachmentThumbnailUrl(autoId: string, attachmentId: string, ownershipId?: string) {
  const search = new URLSearchParams({ variant: 'thumbnail' });
  if (ownershipId) search.set('ownershipId', ownershipId);
  return `/api/autos/${autoId}/attachments/${attachmentId}?${search}`;
}

export const avatarUrl = '/api/profile/avatar';

export function attachmentKindOfMime(mimeType: string): AttachmentKind {
  return mimeType.startsWith('image/') ? 'photos' : 'documents';
}

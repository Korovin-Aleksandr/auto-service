import 'server-only';

import { fileTypeFromBuffer } from 'file-type';
import sharp, { type Metadata } from 'sharp';

import type { CropArea } from '@/entities/attachment';
import { attachmentMaxDimensions, maxAttachmentSizeBytes } from '@/entities/attachment';
import { GarageError } from '@/server/garage/access';

const imageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const documentMimeTypes = new Set(['application/pdf']);

/** Ограничение на число пикселей защищает от decompression bomb (~40 МП). */
const maxInputPixels = 40_000_000;
const maxConcurrentImages = 4;

sharp.concurrency(2);
sharp.cache(false);

let activeImages = 0;
const imageQueue: Array<() => void> = [];

async function withImageSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeImages >= maxConcurrentImages) {
    await new Promise<void>((resolve) => {
      imageQueue.push(resolve);
    });
  }
  activeImages += 1;
  try {
    return await task();
  } finally {
    activeImages -= 1;
    imageQueue.shift()?.();
  }
}

type AttachmentFileKind = 'image' | 'document';

type ProcessedImage = {
  data: Buffer;
  thumbnail: Buffer;
  mimeType: 'image/webp';
};

export function validationError(message: string) {
  return new GarageError(400, 'VALIDATION_ERROR', message, { file: [message] });
}

/** Определяет реальный тип файла по сигнатуре байтов, а не по заголовкам клиента. */
export async function detectFileKind(buffer: Buffer): Promise<{ kind: AttachmentFileKind; mimeType: string }> {
  if (!buffer.length) throw validationError('Файл пустой.');
  if (buffer.length > maxAttachmentSizeBytes) throw validationError('Файл больше 25 МБ.');
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected) throw validationError('Не удалось определить тип файла.');
  if (imageMimeTypes.has(detected.mime)) return { kind: 'image', mimeType: detected.mime };
  if (documentMimeTypes.has(detected.mime)) return { kind: 'document', mimeType: detected.mime };
  throw validationError('Поддерживаются только изображения JPEG, PNG, WebP и документы PDF.');
}

type ProcessedPhotoKind = 'avatar' | 'photo';

/**
 * Кадрирует по выбранной пользователем области, нормализует ориентацию по EXIF,
 * удаляет метаданные/геоданные и сохраняет результат в WebP с миниатюрой.
 * Миниатюра строится из уже уменьшенного основного WebP, чтобы декодировать оригинал один раз.
 */
export function processImage(
  buffer: Buffer,
  crop: CropArea | undefined,
  photoKind: ProcessedPhotoKind,
): Promise<ProcessedImage> {
  return withImageSlot(() => runProcessImage(buffer, crop, photoKind));
}

async function runProcessImage(
  buffer: Buffer,
  crop: CropArea | undefined,
  photoKind: ProcessedPhotoKind,
): Promise<ProcessedImage> {
  const base = sharp(buffer, { failOn: 'error', autoOrient: true, limitInputPixels: maxInputPixels });
  let metadata: Metadata;
  try {
    metadata = await base.metadata();
  } catch {
    throw validationError('Не удалось прочитать изображение. Проверьте файл.');
  }

  const imageWidth = metadata.autoOrient?.width ?? metadata.width ?? 0;
  const imageHeight = metadata.autoOrient?.height ?? metadata.height ?? 0;
  if (!imageWidth || !imageHeight) throw validationError('Не удалось прочитать изображение.');

  let pipeline = base;
  if (crop) {
    if (crop.x + crop.width > imageWidth || crop.y + crop.height > imageHeight) {
      throw validationError('Область кадрирования выходит за границы изображения.');
    }
    pipeline = pipeline.extract({ left: crop.x, top: crop.y, width: crop.width, height: crop.height });
  }

  const isAvatar = photoKind === 'avatar';
  const size = isAvatar ? attachmentMaxDimensions.avatar : attachmentMaxDimensions.photo;
  const thumbnailSize = isAvatar ? 128 : 480;
  const resizeOptions = isAvatar
    ? { width: size, height: size }
    : { width: size, height: size, fit: 'inside' as const, withoutEnlargement: true };

  try {
    const data = await pipeline.resize(resizeOptions).webp({ quality: 82, effort: 2 }).toBuffer();
    const thumbnail = await sharp(data, { failOn: 'error' })
      .resize({ width: thumbnailSize, height: thumbnailSize, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 72, effort: 2 })
      .toBuffer();

    return { data, thumbnail, mimeType: 'image/webp' };
  } catch {
    throw validationError('Не удалось обработать изображение. Проверьте файл.');
  }
}

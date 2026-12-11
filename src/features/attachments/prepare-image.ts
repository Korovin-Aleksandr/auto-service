'use client';

import type { CropArea } from '@/entities/attachment';
import { allowedDocumentMimeTypes, allowedImageMimeTypes } from '@/entities/attachment';

const imageMimeSet: ReadonlySet<string> = new Set(allowedImageMimeTypes);
const documentMimeSet: ReadonlySet<string> = new Set(allowedDocumentMimeTypes);

/** Файлы меньше этого порога и в пределах целевого размера не перекодируются повторно на клиенте. */
const skipResizeSizeBytes = 512_000;

export function isSupportedImageFile(file: File): boolean {
  if (file.type) return imageMimeSet.has(file.type);
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

export function isSupportedAttachmentFile(file: File, photoOnly: boolean): boolean {
  if (isSupportedImageFile(file)) return true;
  if (photoOnly) return false;
  if (file.type) return documentMimeSet.has(file.type);
  return /\.pdf$/i.test(file.name);
}

type DecodedSource = {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
};

async function decodeImage(file: File): Promise<DecodedSource> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Failed to load image'));
      element.src = objectUrl;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function replaceExtension(fileName: string, extension: string) {
  const cleaned = fileName.replace(/\.[^.]+$/, '');
  return `${cleaned || 'image'}${extension}`;
}

type PrepareImageOptions = {
  maxDimension: number;
  crop?: CropArea;
};

export type PreparedImageUpload = {
  file: File;
  crop?: CropArea;
};

/**
 * Уменьшает и при необходимости кадрирует изображение в браузере перед отправкой,
 * сокращая объём трафика и нагрузку на сервер. При любой ошибке откатывается к исходному файлу.
 */
export async function prepareImageForUpload(
  file: File,
  { maxDimension, crop }: PrepareImageOptions,
): Promise<PreparedImageUpload> {
  if (!isSupportedImageFile(file)) return { file };

  let decoded: DecodedSource | null = null;
  try {
    decoded = await decodeImage(file);
    if (!decoded.width || !decoded.height) return { file, crop };

    const sx = crop ? Math.max(0, Math.min(crop.x, decoded.width - 1)) : 0;
    const sy = crop ? Math.max(0, Math.min(crop.y, decoded.height - 1)) : 0;
    const sw = crop ? Math.max(1, Math.min(crop.width, decoded.width - sx)) : decoded.width;
    const sh = crop ? Math.max(1, Math.min(crop.height, decoded.height - sy)) : decoded.height;

    const longestSide = Math.max(sw, sh);
    if (!crop && longestSide <= maxDimension && file.size <= skipResizeSizeBytes) {
      return { file };
    }

    const scale = Math.min(1, maxDimension / longestSide);
    const targetWidth = Math.max(1, Math.round(sw * scale));
    const targetHeight = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext('2d');
    if (!context) return { file, crop };

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(decoded.source, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);

    let blob = await canvasToBlob(canvas, 'image/webp', 0.9);
    let mimeType = 'image/webp';
    let extension = '.webp';
    if (!blob || blob.type !== 'image/webp') {
      const fallbackType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      blob = await canvasToBlob(canvas, fallbackType, 0.9);
      mimeType = fallbackType;
      extension = fallbackType === 'image/png' ? '.png' : '.jpg';
    }
    if (!blob || (!crop && blob.size >= file.size && longestSide <= maxDimension)) {
      return { file, crop };
    }

    return {
      file: new File([blob], replaceExtension(file.name, extension), { type: mimeType }),
    };
  } catch {
    return { file, crop };
  } finally {
    decoded?.cleanup();
  }
}

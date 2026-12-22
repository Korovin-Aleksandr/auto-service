import 'server-only';

import { z } from 'zod';

import {
  attachmentFiltersSchema, attachmentTypeSchema, cropFieldSchema, maxAttachmentSizeBytes,
} from '@/entities/attachment';
import { authJson } from '@/server/auth/responses';
import { GarageError } from '@/server/garage/access';
import { garageId, handleGarageRequest } from '@/server/garage/http';

import { checkUploadRateLimit } from './rate-limit';
import { getObject } from './s3';
import {
  clearCoverImage, deleteAttachment, deleteAvatar, getAttachmentForReadByIds, getAvatar, getRatingCoverThumbnail,
  listAttachments, resolveAttachmentScope, uploadAttachment, uploadAvatar, uploadCoverImage, type ReadableAttachment,
} from './service';

const optionalUuid = z.uuid().optional();

function encodeRfc5987(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function asciiFileName(value: string) {
  const ascii = value.replace(/[^\x20-\x7E]/g, '_').replace(/["\\;]/g, '_').trim();
  return ascii || 'file';
}

function etagMatches(headerValue: string | null, etag: string): boolean {
  if (!headerValue) return false;
  return headerValue.split(',').some((candidate) => {
    const trimmed = candidate.trim();
    return trimmed === '*' || trimmed === etag || trimmed === `W/${etag}`;
  });
}

const maxUploadFormBytes = maxAttachmentSizeBytes + 65_536;

class BodyTooLargeError extends Error {}

async function parseBoundedFormData(request: Request) {
  const rawLength = request.headers.get('content-length');
  if (rawLength !== null) {
    const contentLength = Number(rawLength);
    if (!Number.isFinite(contentLength) || contentLength > maxUploadFormBytes) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Файл больше 25 МБ.', { file: ['Файл больше 25 МБ.'] });
    }
  }
  if (!request.body) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Не удалось прочитать форму загрузки.');
  }

  let totalBytes = 0;
  const limited = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      totalBytes += chunk.byteLength;
      if (totalBytes > maxUploadFormBytes) {
        controller.error(new BodyTooLargeError());
        return;
      }
      controller.enqueue(chunk);
    },
  }));

  try {
    return await new Response(limited, { headers: request.headers }).formData();
  } catch (error) {
    if (error instanceof BodyTooLargeError || totalBytes > maxUploadFormBytes) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Файл больше 25 МБ.', { file: ['Файл больше 25 МБ.'] });
    }
    throw new GarageError(400, 'VALIDATION_ERROR', 'Не удалось прочитать форму загрузки.');
  }
}

async function readUploadForm(request: Request) {
  const form = await parseBoundedFormData(request);
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Выберите файл.', { file: ['Выберите файл.'] });
  }
  if (file.size > maxAttachmentSizeBytes) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Файл больше 25 МБ.', { file: ['Файл больше 25 МБ.'] });
  }

  const typeResult = attachmentTypeSchema.safeParse(form.get('type'));
  if (!typeResult.success) {
    throw new GarageError(400, 'VALIDATION_ERROR', 'Укажите тип вложения.', { type: ['Укажите тип вложения.'] });
  }
  const cropRaw = form.get('crop');
  let crop: z.output<typeof cropFieldSchema> | undefined;
  if (typeof cropRaw === 'string' && cropRaw) {
    const cropResult = cropFieldSchema.safeParse(cropRaw);
    if (!cropResult.success) {
      throw new GarageError(400, 'VALIDATION_ERROR', 'Некорректные параметры кадрирования.', {
        crop: ['Некорректные параметры кадрирования.'],
      });
    }
    crop = cropResult.data;
  }

  const link: { eventId?: string; fuelRecordId?: string; expenseId?: string } = {};
  for (const field of ['eventId', 'fuelRecordId', 'expenseId'] as const) {
    const raw = form.get(field);
    if (typeof raw === 'string' && raw) {
      const parsed = optionalUuid.safeParse(raw);
      if (!parsed.success) throw new GarageError(400, 'VALIDATION_ERROR', 'Некорректная ссылка на запись.');
      link[field] = parsed.data;
    }
  }

  return {
    buffer: Buffer.from(await file.arrayBuffer()),
    fileName: file.name,
    type: typeResult.data,
    crop,
    link,
  };
}

async function fileResponse(
  request: Request,
  target: ReadableAttachment,
  options: { download: boolean; immutable: boolean },
) {
  const etag = `"${target.id}:${target.variant}"`;
  const cacheControl = options.immutable ? 'private, max-age=31536000, immutable' : 'private, no-cache';
  const baseHeaders: Record<string, string> = {
    ETag: etag,
    'Cache-Control': cacheControl,
    Vary: 'Cookie',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': 'sandbox',
  };

  if (!options.download && etagMatches(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers: baseHeaders });
  }

  const { body, contentLength } = await getObject(target.storageKey);
  const headers: Record<string, string> = {
    ...baseHeaders,
    'Content-Type': target.mimeType,
  };
  if (contentLength !== undefined) headers['Content-Length'] = String(contentLength);
  if (options.download) {
    headers['Content-Disposition'] =
      `attachment; filename="${asciiFileName(target.fileName)}"; filename*=UTF-8''${encodeRfc5987(target.fileName)}`;
  }
  return new Response(body, { headers });
}

export function attachmentsHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const search = new URL(request.url).searchParams;
    const scope = await resolveAttachmentScope(actor.id, autoId, search.get('ownershipId') ?? undefined, {
      requireActive: request.method === 'POST',
    });

    if (request.method === 'POST') {
      checkUploadRateLimit(actor.id);
      const input = await readUploadForm(request);
      const created = await uploadAttachment(scope, input, input.link);
      return authJson({ attachment: created }, { status: 201 });
    }

    const filters = attachmentFiltersSchema.safeParse({
      ownershipId: search.get('ownershipId') ?? undefined,
      eventId: search.get('eventId') ?? undefined,
      fuelRecordId: search.get('fuelRecordId') ?? undefined,
      expenseId: search.get('expenseId') ?? undefined,
      kind: search.get('kind') ?? undefined,
    });
    if (!filters.success) throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте параметры запроса.');
    return authJson({ attachments: await listAttachments(scope, filters.data) });
  });
}

export function attachmentHttp(request: Request, autoId: string, attachmentId: string) {
  return handleGarageRequest(request, async (actor) => {
    const search = new URL(request.url).searchParams;
    const id = garageId(attachmentId);
    const ownershipId = search.get('ownershipId') ?? undefined;

    if (request.method === 'DELETE') {
      const scope = await resolveAttachmentScope(actor.id, autoId, ownershipId, { requireActive: true });
      await deleteAttachment(scope, id);
      return authJson({ success: true });
    }

    const target = await getAttachmentForReadByIds(
      actor.id, autoId, id, ownershipId, search.get('variant') ?? undefined,
    );
    return fileResponse(request, target, {
      download: search.get('download') === '1',
      immutable: true,
    });
  });
}

export function coverHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const search = new URL(request.url).searchParams;
    const scope = await resolveAttachmentScope(actor.id, autoId, search.get('ownershipId') ?? undefined, {
      requireActive: true,
    });

    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('multipart/form-data')) {
      checkUploadRateLimit(actor.id);
      const input = await readUploadForm(request);
      if (input.type !== 'auto_photo') {
        throw new GarageError(400, 'VALIDATION_ERROR', 'Обложкой может быть только фото автомобиля.');
      }
      await uploadCoverImage(scope, input);
      return authJson({ success: true });
    }

    const body = z.strictObject({ attachmentId: z.null() }).safeParse(await request.json().catch(() => null));
    if (!body.success) throw new GarageError(400, 'VALIDATION_ERROR', 'Некорректный запрос для обложки.');
    await clearCoverImage(scope);
    return authJson({ success: true });
  });
}

export function avatarHttp(request: Request) {
  return handleGarageRequest(request, async (actor) => {
    if (request.method === 'POST') {
      checkUploadRateLimit(actor.id);
      const input = await readUploadForm(request);
      if (input.type !== 'user_avatar') {
        throw new GarageError(400, 'VALIDATION_ERROR', 'Неподдерживаемый тип вложения.');
      }
      await uploadAvatar(actor, input);
      return authJson({ success: true }, { status: 201 });
    }
    if (request.method === 'DELETE') {
      await deleteAvatar(actor);
      return authJson({ success: true });
    }
    const variant = new URL(request.url).searchParams.get('variant') ?? undefined;
    const target = await getAvatar(actor, variant);
    return fileResponse(request, target, { download: false, immutable: false });
  });
}

export function ratingCoverHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async () => {
    const target = await getRatingCoverThumbnail(autoId);
    return fileResponse(request, target, { download: false, immutable: false });
  });
}

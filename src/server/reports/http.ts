import 'server-only';

import { connection } from 'next/server';
import { z } from 'zod';

import { createPublicReportSchema, publicSearchSchema } from '@/entities/report';
import { streamAttachmentFile } from '@/server/attachments/file-response';
import { getAuth, getAuthOrigin } from '@/server/auth';
import { authJson } from '@/server/auth/responses';
import { GarageError } from '@/server/garage/access';

import {
  createPublicReport,
  getPublicReportAttachment,
  getPublicReportCover,
  getPublicReportPage,
  getPublicSearchCover,
  searchAutoPreviewByPlate,
  unlockPublicReportForTest,
} from './builder';
import { checkPublicMediaRateLimit, checkPublicSearchRateLimit } from './rate-limit';

function assertSameOrigin(request: Request) {
  if (request.headers.get('Origin') !== getAuthOrigin()) {
    throw new GarageError(403, 'FORBIDDEN', 'Действие недоступно.');
  }
}

async function readBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const result = schema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    const { fieldErrors } = z.flattenError(result.error);
    const firstError = result.error.issues[0]?.message ?? 'Проверьте введённые данные.';
    throw new GarageError(400, 'VALIDATION_ERROR', firstError, fieldErrors);
  }
  return result.data;
}

async function optionalUserId(request: Request): Promise<string | null> {
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    return session?.user.id ?? null;
  } catch {
    return null;
  }
}

async function handlePublicRequest(action: () => Promise<Response>) {
  await connection();
  try {
    return await action();
  } catch (error) {
    if (error instanceof GarageError) {
      return authJson(
        {
          code: error.code,
          message: error.message,
          fieldErrors: error.fieldErrors,
          details: error.details,
        },
        { status: error.status },
      );
    }
    console.error('[reports] Ошибка обработки публичного запроса.');
    return authJson({ code: 'INTERNAL_ERROR', message: 'Произошла ошибка. Попробуйте позже.' }, { status: 500 });
  }
}

export function postPublicSearchHttp(request: Request) {
  return handlePublicRequest(async () => {
    assertSameOrigin(request);
    checkPublicSearchRateLimit(request);
    const body = await readBody(request, publicSearchSchema);
    const result = await searchAutoPreviewByPlate(body.licensePlate);
    return authJson(result);
  });
}

export function postPublicReportHttp(request: Request) {
  return handlePublicRequest(async () => {
    assertSameOrigin(request);
    checkPublicSearchRateLimit(request);
    const body = await readBody(request, createPublicReportSchema);
    const userId = await optionalUserId(request);
    const created = await createPublicReport(body.licensePlate, userId);
    return authJson(created, { status: 201 });
  });
}

export function getPublicReportHttp(request: Request, code: string) {
  return handlePublicRequest(async () => {
    checkPublicMediaRateLimit(request);
    const report = await getPublicReportPage(code);
    if (!report) {
      throw new GarageError(404, 'NOT_FOUND', 'Отчёт не найден.');
    }
    return authJson({ report });
  });
}

export function postUnlockReportHttp(request: Request, code: string) {
  return handlePublicRequest(async () => {
    assertSameOrigin(request);
    checkPublicSearchRateLimit(request);
    const result = await unlockPublicReportForTest(code);
    return authJson(result);
  });
}

export function getPublicSearchCoverHttp(request: Request) {
  return handlePublicRequest(async () => {
    checkPublicMediaRateLimit(request);
    const token = new URL(request.url).searchParams.get('token');
    const target = await getPublicSearchCover(token);
    return streamAttachmentFile(request, target, {
      etagPrefix: 'pub',
      cacheControl: 'private, max-age=300',
      download: false,
    });
  });
}

export function getPublicReportCoverHttp(request: Request, code: string) {
  return handlePublicRequest(async () => {
    checkPublicMediaRateLimit(request);
    const target = await getPublicReportCover(code);
    return streamAttachmentFile(request, target, {
      etagPrefix: 'pub',
      cacheControl: 'private, max-age=300',
      download: false,
    });
  });
}

export function getPublicReportAttachmentHttp(request: Request, code: string, attachmentId: string) {
  return handlePublicRequest(async () => {
    checkPublicMediaRateLimit(request);
    const search = new URL(request.url).searchParams;
    const variant = search.get('variant') ?? undefined;
    const target = await getPublicReportAttachment(code, attachmentId, variant);
    return streamAttachmentFile(request, target, {
      etagPrefix: 'pub',
      cacheControl: 'private, max-age=3600',
      download: search.get('download') === '1',
    });
  });
}

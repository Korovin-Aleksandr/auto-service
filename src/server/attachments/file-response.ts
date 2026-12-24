import 'server-only';

import { getObject } from './s3';
import type { ReadableAttachment } from './service';

export function encodeRfc5987(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function asciiFileName(value: string) {
  const ascii = value.replace(/[^\x20-\x7E]/g, '_').replace(/["\\;]/g, '_').trim();
  return ascii || 'file';
}

export function etagMatches(headerValue: string | null, etag: string): boolean {
  if (!headerValue) return false;
  return headerValue.split(',').some((candidate) => {
    const trimmed = candidate.trim();
    return trimmed === '*' || trimmed === etag || trimmed === `W/${etag}`;
  });
}

export async function streamAttachmentFile(
  request: Request,
  target: ReadableAttachment,
  options: {
    etagPrefix?: string;
    cacheControl: string;
    vary?: string;
    download: boolean;
  },
) {
  const prefix = options.etagPrefix ? `${options.etagPrefix}:` : '';
  const etag = `"${prefix}${target.id}:${target.variant}"`;
  const baseHeaders: Record<string, string> = {
    ETag: etag,
    'Cache-Control': options.cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': 'sandbox',
  };
  if (options.vary) {
    baseHeaders.Vary = options.vary;
  }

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

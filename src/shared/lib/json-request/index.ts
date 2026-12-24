import { z } from 'zod';

import { trackRequestLoading } from '@/shared/lib/loading';

const errorSchema = z.object({
  code: z.string().optional(),
  message: z.string(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  details: z.unknown().optional(),
});

export class RequestError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly fieldErrors?: Record<string, string[]>,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

type JsonResponseListener = (payload: unknown) => void;

const responseListeners = new Set<JsonResponseListener>();

export function subscribeJsonResponse(listener: JsonResponseListener) {
  responseListeners.add(listener);
  return () => {
    responseListeners.delete(listener);
  };
}

function notifyJsonResponse(payload: unknown) {
  for (const listener of responseListeners) {
    try {
      listener(payload);
    } catch {
      // Listener errors must never disrupt mutation handling.
    }
  }
}

export function fetchJson(url: string): Promise<unknown> {
  return trackRequestLoading(async () => {
    const response = await fetch(url, { method: 'GET' });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = errorSchema.safeParse(result);
      throw new RequestError(
        error.data?.message ?? 'Не удалось загрузить данные. Попробуйте ещё раз.',
        error.data?.code, error.data?.fieldErrors, error.data?.details,
      );
    }
    return result;
  });
}

export function sendJson(url: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: object): Promise<unknown> {
  return trackRequestLoading(async () => {
    const response = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = errorSchema.safeParse(result);
      throw new RequestError(
        error.data?.message ?? 'Не удалось сохранить данные. Попробуйте ещё раз.',
        error.data?.code, error.data?.fieldErrors, error.data?.details,
      );
    }
    notifyJsonResponse(result);
    return result;
  });
}

export function sendForm(url: string, method: 'POST' | 'PATCH', form: FormData): Promise<unknown> {
  return trackRequestLoading(async () => {
    const response = await fetch(url, { method, body: form });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = errorSchema.safeParse(result);
      throw new RequestError(
        error.data?.message ?? 'Не удалось загрузить файл. Попробуйте ещё раз.',
        error.data?.code, error.data?.fieldErrors, error.data?.details,
      );
    }
    return result;
  });
}

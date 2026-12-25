import 'server-only';

import { redirect } from 'next/navigation';
import { z } from 'zod';

import { getAuth, getAuthSession } from '@/server/auth';

export class GarageError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors?: Record<string, string[] | undefined>,
    public readonly details?: object,
  ) {
    super(message);
  }
}

export function inaccessible() {
  return new GarageError(404, 'NOT_FOUND', 'Данные не найдены.');
}

export async function garageActor(request?: Request) {
  const current = request
    ? await getAuth().api.getSession({ headers: request.headers })
    : await getAuthSession();
  if (!current?.user.emailVerified) {
    if (!request) redirect('/login');
    throw new GarageError(401, 'UNAUTHENTICATED', 'Войдите в аккаунт.');
  }
  if (current.user.frozenAt) {
    if (!request) redirect('/login?error=frozen');
    throw new GarageError(403, 'ACCOUNT_FROZEN', 'Аккаунт заморожен. Обратитесь в поддержку.');
  }
  return current.user;
}

export type GarageActor = Awaited<ReturnType<typeof garageActor>>;

export function requireAdmin(actor: GarageActor) {
  if (actor.role !== 'admin') throw inaccessible();
}

export function getSupportEmail() {
  return z.email().safeParse(process.env.SUPPORT_EMAIL?.trim()).data;
}

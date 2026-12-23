import 'server-only';

import { connection } from 'next/server';
import { z } from 'zod';

import {
  autoIdSchema, createAutoSchema, createCatalogSchema, editAutoSchema, editCatalogSchema, finishOwnershipSchema,
} from '@/entities/auto';
import { ratingVisibilitySchema } from '@/entities/gamification';
import { editProfileSchema } from '@/entities/profile';
import { getAuth, getAuthOrigin } from '@/server/auth';
import { adaptAuthResponse, authJson } from '@/server/auth/responses';

import { GarageError, garageActor, inaccessible, requireAdmin, type GarageActor } from './access';
import {
  createAuto, editAuto, finishOwnership, listAutos, listOwnerships, selectPrimaryAuto, setAutoRatingVisibility,
} from './autos';
import { listBrands, listModels, saveCatalogItem } from './catalog';
import {
  acceptInvite, createAutoInvite, leaveSharedAuto, listAutoCoauthors, previewInvite,
  revokeAutoInvite, revokeAutoMember,
} from './coauthors';
import { checkInvitePreviewRateLimit } from './invite-rate-limit';
import { getProfile } from './profile';

const clearInviteCookieHeader = 'auto_invite_token=; Path=/; Max-Age=0; SameSite=Lax';

export async function handleGarageRequest(request: Request, action: (actor: GarageActor) => Promise<Response>) {
  await connection();
  try {
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.get('Origin') !== getAuthOrigin()) {
      throw new GarageError(403, 'FORBIDDEN', 'Действие недоступно.');
    }
    return await action(await garageActor(request));
  } catch (error) {
    if (error instanceof GarageError) {
      return authJson({
        code: error.code, message: error.message, fieldErrors: error.fieldErrors, details: error.details,
      }, { status: error.status });
    }
    console.error('[garage] Ошибка обработки запроса.');
    return authJson({ code: 'INTERNAL_ERROR', message: 'Произошла ошибка. Попробуйте позже.' }, { status: 500 });
  }
}

export async function readGarageBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const result = schema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    const { fieldErrors } = z.flattenError(result.error);
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте введённые данные.', fieldErrors);
  }
  return result.data;
}

export function garageId(value: string) {
  const result = autoIdSchema.safeParse(value);
  if (!result.success) throw inaccessible();
  return result.data;
}

export function getAutos(request: Request) {
  return handleGarageRequest(request, async (actor) => authJson({ autos: await listAutos(actor.id) }));
}

export function postAuto(request: Request) {
  return handleGarageRequest(request, async (actor) => {
    const created = await createAuto(actor.id, await readGarageBody(request, createAutoSchema));
    return authJson(created, { status: 201 });
  });
}

export function getAuto(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const periods = await listOwnerships(actor.id, garageId(autoId));
    const requested = new URL(request.url).searchParams.get('ownershipId');
    const ownershipId = requested === null ? null : garageId(requested);
    const selected = ownershipId
      ? periods.find((period) => period.ownershipId === ownershipId)
      : periods.find((period) => period.status === 'active') ?? periods[0];
    if (!selected) throw inaccessible();
    return authJson({ auto: selected });
  });
}

export function patchAuto(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const { unlockedAchievements } = await editAuto(actor.id, garageId(autoId), await readGarageBody(request, editAutoSchema));
    return authJson({ success: true, unlockedAchievements });
  });
}

export function getOwnerships(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => authJson({ ownerships: await listOwnerships(actor.id, garageId(autoId)) }));
}

export function postFinish(request: Request, autoId: string, ownershipId: string) {
  return handleGarageRequest(request, async (actor) => {
    await finishOwnership(actor.id, garageId(autoId), garageId(ownershipId), await readGarageBody(request, finishOwnershipSchema));
    return authJson({ success: true });
  });
}

export function putPrimary(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    await selectPrimaryAuto(actor.id, garageId(autoId));
    return authJson({ success: true });
  });
}

export function patchRatingVisibility(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const { ratingEnabled } = await readGarageBody(request, ratingVisibilitySchema);
    const updated = await setAutoRatingVisibility(actor.id, garageId(autoId), ratingEnabled);
    return authJson({ success: true, ...updated });
  });
}

export function getBrands(request: Request) {
  return handleGarageRequest(request, async () => authJson({ brands: await listBrands() }));
}

export function getModels(request: Request) {
  return handleGarageRequest(request, async () => {
    const result = autoIdSchema.safeParse(new URL(request.url).searchParams.get('brandId'));
    if (!result.success) throw new GarageError(400, 'VALIDATION_ERROR', 'Укажите марку.');
    return authJson({ models: await listModels(result.data) });
  });
}

export function getCatalog(request: Request) {
  return handleGarageRequest(request, async (actor) => {
    requireAdmin(actor);
    const [brands, models] = await Promise.all([listBrands(), listModels()]);
    return authJson({ brands, models });
  });
}

export function writeCatalog(request: Request) {
  return handleGarageRequest(request, async (actor) => {
    requireAdmin(actor);
    const isNew = request.method === 'POST';
    const item = isNew ? await readGarageBody(request, createCatalogSchema) : await readGarageBody(request, editCatalogSchema);
    return authJson(await saveCatalogItem(actor, item), { status: isNew ? 201 : 200 });
  });
}

export function readProfile(request: Request) {
  return handleGarageRequest(request, async (actor) => authJson(await getProfile(actor)));
}

export function patchProfile(request: Request) {
  return handleGarageRequest(request, async () => {
    const input = await readGarageBody(request, editProfileSchema);
    const response = await getAuth().api.updateUser({ headers: request.headers, body: input, asResponse: true });
    return adaptAuthResponse(response);
  });
}

export function getAutoMembers(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => authJson(await listAutoCoauthors(actor.id, garageId(autoId))));
}

export function postAutoInvite(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    const invite = await createAutoInvite(actor.id, garageId(autoId), getAuthOrigin());
    return authJson(invite, { status: 201 });
  });
}

export function deleteAutoInvite(request: Request, autoId: string, inviteId: string) {
  return handleGarageRequest(request, async (actor) => {
    await revokeAutoInvite(actor.id, garageId(autoId), garageId(inviteId));
    return authJson({ success: true });
  });
}

export function deleteAutoMember(request: Request, autoId: string, memberId: string) {
  return handleGarageRequest(request, async (actor) => {
    await revokeAutoMember(actor.id, garageId(autoId), garageId(memberId));
    return authJson({ success: true });
  });
}

export function postLeaveAuto(request: Request, autoId: string) {
  return handleGarageRequest(request, async (actor) => {
    await leaveSharedAuto(actor.id, garageId(autoId));
    return authJson({ success: true });
  });
}

export async function getInvitePreview(request: Request, token: string) {
  await connection();
  try {
    checkInvitePreviewRateLimit(request);
    return authJson(await previewInvite(token));
  } catch (error) {
    if (error instanceof GarageError) {
      return authJson({ code: error.code, message: error.message }, { status: error.status });
    }
    console.error('[garage] Ошибка проверки приглашения.');
    return authJson({ code: 'INTERNAL_ERROR', message: 'Произошла ошибка. Попробуйте позже.' }, { status: 500 });
  }
}

export function postAcceptInvite(request: Request, token: string) {
  return handleGarageRequest(request, async (actor) => {
    const result = await acceptInvite(actor.id, token);
    const headers = new Headers();
    headers.append('Set-Cookie', clearInviteCookieHeader);
    return authJson(result, { headers });
  });
}

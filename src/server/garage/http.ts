import 'server-only';

import { connection } from 'next/server';
import { z } from 'zod';

import {
  autoIdSchema, createAutoSchema, createCatalogSchema, editAutoSchema, editCatalogSchema, finishOwnershipSchema,
} from '@/entities/auto';
import { editProfileSchema } from '@/entities/profile';
import { getAuth, getAuthOrigin } from '@/server/auth';
import { adaptAuthResponse, authJson } from '@/server/auth/responses';

import { GarageError, garageActor, inaccessible, requireAdmin, type GarageActor } from './access';
import { createAuto, editAuto, finishOwnership, listAutos, listOwnerships, selectPrimaryAuto } from './autos';
import { listBrands, listModels, saveCatalogItem } from './catalog';
import { getProfile } from './profile';

async function handle(request: Request, action: (actor: GarageActor) => Promise<Response>) {
  await connection();
  try {
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.get('Origin') !== getAuthOrigin()) {
      throw new GarageError(403, 'FORBIDDEN', 'Действие недоступно.');
    }
    return await action(await garageActor(request));
  } catch (error) {
    if (error instanceof GarageError) {
      return authJson({
        code: error.code, message: error.message, fieldErrors: error.fieldErrors,
      }, { status: error.status });
    }
    console.error('[garage] Ошибка обработки запроса.');
    return authJson({ code: 'INTERNAL_ERROR', message: 'Произошла ошибка. Попробуйте позже.' }, { status: 500 });
  }
}

async function body<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const result = schema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    const { fieldErrors } = z.flattenError(result.error);
    throw new GarageError(400, 'VALIDATION_ERROR', 'Проверьте введённые данные.', fieldErrors);
  }
  return result.data;
}

function id(value: string) {
  const result = autoIdSchema.safeParse(value);
  if (!result.success) throw inaccessible();
  return result.data;
}

export function getAutos(request: Request) {
  return handle(request, async (actor) => authJson({ autos: await listAutos(actor.id) }));
}

export function postAuto(request: Request) {
  return handle(request, async (actor) => {
    const created = await createAuto(actor.id, await body(request, createAutoSchema));
    return authJson(created, { status: 201 });
  });
}

export function getAuto(request: Request, autoId: string) {
  return handle(request, async (actor) => {
    const periods = await listOwnerships(actor.id, id(autoId));
    const requested = new URL(request.url).searchParams.get('ownershipId');
    const ownershipId = requested === null ? null : id(requested);
    const selected = ownershipId
      ? periods.find((period) => period.ownershipId === ownershipId)
      : periods.find((period) => period.status === 'active') ?? periods[0];
    if (!selected) throw inaccessible();
    return authJson({ auto: selected });
  });
}

export function patchAuto(request: Request, autoId: string) {
  return handle(request, async (actor) => {
    await editAuto(actor.id, id(autoId), await body(request, editAutoSchema));
    return authJson({ success: true });
  });
}

export function getOwnerships(request: Request, autoId: string) {
  return handle(request, async (actor) => authJson({ ownerships: await listOwnerships(actor.id, id(autoId)) }));
}

export function postFinish(request: Request, autoId: string, ownershipId: string) {
  return handle(request, async (actor) => {
    await finishOwnership(actor.id, id(autoId), id(ownershipId), await body(request, finishOwnershipSchema));
    return authJson({ success: true });
  });
}

export function putPrimary(request: Request, autoId: string) {
  return handle(request, async (actor) => {
    await selectPrimaryAuto(actor.id, id(autoId));
    return authJson({ success: true });
  });
}

export function getBrands(request: Request) {
  return handle(request, async () => authJson({ brands: await listBrands() }));
}

export function getModels(request: Request) {
  return handle(request, async () => {
    const result = autoIdSchema.safeParse(new URL(request.url).searchParams.get('brandId'));
    if (!result.success) throw new GarageError(400, 'VALIDATION_ERROR', 'Укажите марку.');
    return authJson({ models: await listModels(result.data) });
  });
}

export function getCatalog(request: Request) {
  return handle(request, async (actor) => {
    requireAdmin(actor);
    const [brands, models] = await Promise.all([listBrands(), listModels()]);
    return authJson({ brands, models });
  });
}

export function writeCatalog(request: Request) {
  return handle(request, async (actor) => {
    requireAdmin(actor);
    const isNew = request.method === 'POST';
    const item = isNew ? await body(request, createCatalogSchema) : await body(request, editCatalogSchema);
    return authJson(await saveCatalogItem(actor, item), { status: isNew ? 201 : 200 });
  });
}

export function readProfile(request: Request) {
  return handle(request, async (actor) => authJson(await getProfile(actor)));
}

export function patchProfile(request: Request) {
  return handle(request, async () => {
    const input = await body(request, editProfileSchema);
    const response = await getAuth().api.updateUser({ headers: request.headers, body: input, asResponse: true });
    return adaptAuthResponse(response);
  });
}

import 'server-only';

import {
  adminAuditTargetSchema, adminCreateAutoSchema, adminCreateUserSchema, adminEditAutoSchema,
  adminEditUserSchema, adminEventSchema, adminExpenseSchema, adminFreezeUserSchema,
  adminFuelSchema, adminMileageSchema, adminOwnershipSchema, adminRoleSchema,
  adminUserIdSchema, adminUserStatusFilterSchema,
} from '@/entities/admin';
import { streamAttachmentFile } from '@/server/attachments/file-response';
import { authJson } from '@/server/auth/responses';
import { inaccessible, requireAdmin, type GarageActor } from '@/server/garage/access';
import { garageId, handleGarageRequest, readGarageBody } from '@/server/garage/http';

import { listAdminAuditLogs } from './audit';
import {
  createAdminAuto, createAdminOwnership, deleteAdminAutoCascade, deleteAdminOwnershipCascade,
  getAdminAutoDetail, listAdminAutos, updateAdminAuto, updateAdminOwnership,
} from './autos';
import {
  createAdminEvent, createAdminExpense, createAdminFuel, createAdminMileage,
  deleteAdminAttachment, deleteAdminEvent, deleteAdminExpense, deleteAdminFuel,
  deleteAdminMileage, getAdminAttachmentReadable, getAdminAutoRecords,
  updateAdminEvent, updateAdminExpense, updateAdminFuel, updateAdminMileage,
} from './records';
import { getAdminStats } from './stats';
import {
  createAdminUser, deleteAdminUserCascade, freezeAdminUser, getAdminUser, listAdminUsers,
  unfreezeAdminUser, updateAdminUser,
} from './users';

function handleAdminRequest(request: Request, action: (actor: GarageActor) => Promise<Response>) {
  return handleGarageRequest(request, async (actor) => {
    requireAdmin(actor);
    return action(actor);
  });
}

function parsePage(value: string | null) {
  if (!value) return 1;
  const num = Number(value);
  return Number.isInteger(num) && num >= 1 ? num : 1;
}

function parseUserId(value: string) {
  const result = adminUserIdSchema.safeParse(value);
  if (!result.success) throw inaccessible();
  return result.data;
}

export function getAdminStatsHttp(request: Request) {
  return handleAdminRequest(request, async () => authJson({ stats: await getAdminStats() }));
}

export function getAdminUsersHttp(request: Request) {
  return handleAdminRequest(request, async () => {
    const params = new URL(request.url).searchParams;
    const search = params.get('search') ?? undefined;
    const roleParsed = adminRoleSchema.safeParse(params.get('role'));
    const statusParsed = adminUserStatusFilterSchema.safeParse(params.get('status'));
    const page = parsePage(params.get('page'));
    return authJson(await listAdminUsers({
      search,
      role: roleParsed.success ? roleParsed.data : undefined,
      status: statusParsed.success ? statusParsed.data : 'all',
      page,
    }));
  });
}

export function postAdminUserHttp(request: Request) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminCreateUserSchema);
    const created = await createAdminUser(actor, input);
    return authJson({ user: created }, { status: 201 });
  });
}

export function getAdminUserHttp(request: Request, userId: string) {
  return handleAdminRequest(request, async () => authJson({ user: await getAdminUser(parseUserId(userId)) }));
}

export function patchAdminUserHttp(request: Request, userId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminEditUserSchema);
    const updated = await updateAdminUser(actor, parseUserId(userId), input);
    return authJson({ user: updated });
  });
}

export function deleteAdminUserHttp(request: Request, userId: string) {
  return handleAdminRequest(request, async (actor) => {
    const result = await deleteAdminUserCascade(actor, parseUserId(userId));
    return authJson(result);
  });
}

export function postFreezeAdminUserHttp(request: Request, userId: string) {
  return handleAdminRequest(request, async (actor) => {
    const { reason } = await readGarageBody(request, adminFreezeUserSchema);
    const updated = await freezeAdminUser(actor, parseUserId(userId), reason);
    return authJson({ user: updated });
  });
}

export function deleteFreezeAdminUserHttp(request: Request, userId: string) {
  return handleAdminRequest(request, async (actor) => {
    const updated = await unfreezeAdminUser(actor, parseUserId(userId));
    return authJson({ user: updated });
  });
}

export function getAdminAutosHttp(request: Request) {
  return handleAdminRequest(request, async () => {
    const params = new URL(request.url).searchParams;
    const search = params.get('search') ?? undefined;
    const rawBrandId = params.get('brandId');
    const brandId = rawBrandId ? garageId(rawBrandId) : undefined;
    const page = parsePage(params.get('page'));
    return authJson(await listAdminAutos({ search, brandId, page }));
  });
}

export function postAdminAutoHttp(request: Request) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminCreateAutoSchema);
    const created = await createAdminAuto(actor, input);
    return authJson({ auto: created }, { status: 201 });
  });
}

export function getAdminAutoHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async () => authJson({ auto: await getAdminAutoDetail(garageId(autoId)) }));
}

export function patchAdminAutoHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminEditAutoSchema);
    const updated = await updateAdminAuto(actor, garageId(autoId), input);
    return authJson({ auto: updated });
  });
}

export function deleteAdminAutoHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async (actor) => {
    const result = await deleteAdminAutoCascade(actor, garageId(autoId));
    return authJson(result);
  });
}

export function postAdminOwnershipHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminOwnershipSchema);
    const updated = await createAdminOwnership(actor, garageId(autoId), input);
    return authJson({ auto: updated }, { status: 201 });
  });
}

export function patchAdminOwnershipHttp(request: Request, autoId: string, ownershipId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminOwnershipSchema);
    const updated = await updateAdminOwnership(actor, garageId(autoId), garageId(ownershipId), input);
    return authJson({ auto: updated });
  });
}

export function deleteAdminOwnershipHttp(request: Request, autoId: string, ownershipId: string) {
  return handleAdminRequest(request, async (actor) => {
    const result = await deleteAdminOwnershipCascade(actor, garageId(autoId), garageId(ownershipId));
    return authJson(result);
  });
}

export function getAdminAuditHttp(request: Request) {
  return handleAdminRequest(request, async () => {
    const params = new URL(request.url).searchParams;
    const targetParsed = adminAuditTargetSchema.safeParse(params.get('targetType'));
    const page = parsePage(params.get('page'));
    return authJson(await listAdminAuditLogs({
      targetType: targetParsed.success ? targetParsed.data : undefined,
      page,
    }));
  });
}

export function getAdminAutoRecordsHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async () => {
    const rawOwnershipId = new URL(request.url).searchParams.get('ownershipId');
    const ownershipId = rawOwnershipId ? garageId(rawOwnershipId) : undefined;
    return authJson(await getAdminAutoRecords(garageId(autoId), ownershipId));
  });
}

export function postAdminEventHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminEventSchema);
    return authJson({ event: await createAdminEvent(actor, garageId(autoId), input) }, { status: 201 });
  });
}

export function patchAdminEventHttp(request: Request, autoId: string, eventId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminEventSchema);
    return authJson({ event: await updateAdminEvent(actor, garageId(autoId), garageId(eventId), input) });
  });
}

export function deleteAdminEventHttp(request: Request, autoId: string, eventId: string) {
  return handleAdminRequest(request, async (actor) => authJson(
    await deleteAdminEvent(actor, garageId(autoId), garageId(eventId)),
  ));
}

export function postAdminFuelHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminFuelSchema);
    return authJson({ fuelRecord: await createAdminFuel(actor, garageId(autoId), input) }, { status: 201 });
  });
}

export function patchAdminFuelHttp(request: Request, autoId: string, fuelRecordId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminFuelSchema);
    return authJson({ fuelRecord: await updateAdminFuel(actor, garageId(autoId), garageId(fuelRecordId), input) });
  });
}

export function deleteAdminFuelHttp(request: Request, autoId: string, fuelRecordId: string) {
  return handleAdminRequest(request, async (actor) => authJson(
    await deleteAdminFuel(actor, garageId(autoId), garageId(fuelRecordId)),
  ));
}

export function postAdminExpenseHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminExpenseSchema);
    return authJson({ expense: await createAdminExpense(actor, garageId(autoId), input) }, { status: 201 });
  });
}

export function patchAdminExpenseHttp(request: Request, autoId: string, expenseId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminExpenseSchema);
    return authJson({ expense: await updateAdminExpense(actor, garageId(autoId), garageId(expenseId), input) });
  });
}

export function deleteAdminExpenseHttp(request: Request, autoId: string, expenseId: string) {
  return handleAdminRequest(request, async (actor) => authJson(
    await deleteAdminExpense(actor, garageId(autoId), garageId(expenseId)),
  ));
}

export function postAdminMileageHttp(request: Request, autoId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminMileageSchema);
    return authJson({ mileageRecord: await createAdminMileage(actor, garageId(autoId), input) }, { status: 201 });
  });
}

export function patchAdminMileageHttp(request: Request, autoId: string, recordId: string) {
  return handleAdminRequest(request, async (actor) => {
    const input = await readGarageBody(request, adminMileageSchema);
    return authJson({ mileageRecord: await updateAdminMileage(actor, garageId(autoId), garageId(recordId), input) });
  });
}

export function deleteAdminMileageHttp(request: Request, autoId: string, recordId: string) {
  return handleAdminRequest(request, async (actor) => authJson(
    await deleteAdminMileage(actor, garageId(autoId), garageId(recordId)),
  ));
}

export function getAdminAttachmentHttp(request: Request, attachmentId: string) {
  return handleAdminRequest(request, async () => {
    const params = new URL(request.url).searchParams;
    const variant = params.get('variant') === 'thumbnail' ? 'thumbnail' : 'full';
    const download = params.get('download') === '1';
    const target = await getAdminAttachmentReadable(garageId(attachmentId), variant);
    return streamAttachmentFile(request, target, {
      etagPrefix: 'admin',
      cacheControl: 'private, no-store',
      download,
    });
  });
}

export function deleteAdminAttachmentHttp(request: Request, attachmentId: string) {
  return handleAdminRequest(request, async (actor) => authJson(
    await deleteAdminAttachment(actor, garageId(attachmentId)),
  ));
}

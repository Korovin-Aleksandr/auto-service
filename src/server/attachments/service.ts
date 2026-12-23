import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, desc, eq, isNotNull, or, sql, type SQL } from 'drizzle-orm';

import type { AttachmentDto, AttachmentFilters, AttachmentType, CropArea } from '@/entities/attachment';
import { attachmentQuotas, isPhotoOnlyAttachmentType } from '@/entities/attachment';
import { autoIdSchema, type AutoAccessRole } from '@/entities/auto';
import { getDb, type Transaction } from '@/server/db';
import { attachment, autoAccessMember, autoEvent, autoOwnership, expense, fuelRecord, user } from '@/server/db/schema';
import { syncAutoCurrentSeasonScore } from '@/server/gamification';
import { GarageError, inaccessible, type GarageActor } from '@/server/garage/access';
import { assertCanMutateRecord, lockHistoryPeriod, type MileageScope } from '@/server/garage/history-access';

import { detectFileKind, processImage, validationError } from './processor';
import { deleteObjects, putObject } from './s3';

type AttachmentRow = typeof attachment.$inferSelect;
type UploadInput = { buffer: Buffer; fileName: string; type: AttachmentType; crop?: CropArea };
type RecordLink = { eventId?: string; fuelRecordId?: string; expenseId?: string };

export type ReadableAttachment = {
  id: string;
  variant: 'full' | 'thumbnail';
  storageKey: string;
  mimeType: string;
  fileName: string;
};

function attachmentDto(row: AttachmentRow): AttachmentDto {
  return {
    id: row.id,
    type: row.type,
    fileName: row.fileName,
    mimeType: row.mimeType,
    size: row.size,
    eventId: row.eventId,
    fuelRecordId: row.fuelRecordId,
    expenseId: row.expenseId,
    hasThumbnail: row.thumbnailKey !== null,
    createdAt: row.createdAt.toISOString(),
  };
}

function storageKeysOf(row: { storageKey: string; thumbnailKey: string | null }) {
  return row.thumbnailKey ? [row.storageKey, row.thumbnailKey] : [row.storageKey];
}

async function removeStorageKeys(keys: string[]) {
  if (!keys.length) return;
  try {
    await deleteObjects(keys);
  } catch {
    console.error('[attachments] Не удалось удалить объекты из хранилища.');
  }
}

function cleanFileName(value: string) {
  const name = value.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-255);
  return name || 'file';
}

function scopedAttachments(scope: MileageScope) {
  return sql`(
    ${attachment.autoId} = ${scope.autoId}::uuid
    and ${attachment.ownershipId} = ${scope.ownershipId}::uuid
  )`;
}

function attachmentLimitError(quota: number) {
  return new GarageError(409, 'ATTACHMENT_LIMIT', quota === 1
    ? 'К этой записи можно приложить только одно вложение.'
    : `К этой записи можно приложить не более ${quota} вложений.`);
}

function ownershipEndedError() {
  return new GarageError(403, 'OWNERSHIP_ENDED', 'В завершённом периоде доступен просмотр истории.');
}

/** Лёгкое определение периода владения без тяжёлых JOIN справочников и пробега. */
export async function resolveAttachmentScope(
  userId: string,
  autoId: unknown,
  ownershipId?: unknown,
  options?: { requireActive?: boolean },
): Promise<MileageScope> {
  const parsedAuto = autoIdSchema.safeParse(autoId);
  const parsedPeriod = autoIdSchema.optional().safeParse(ownershipId);
  if (!parsedAuto.success || !parsedPeriod.success) throw inaccessible();

  const periods = await getDb()
    .select({
      id: autoOwnership.id,
      status: autoOwnership.status,
      ownerUserId: autoOwnership.userId,
    })
    .from(autoOwnership)
    .leftJoin(
      autoAccessMember,
      and(
        eq(autoAccessMember.ownershipId, autoOwnership.id),
        eq(autoAccessMember.userId, userId),
        eq(autoAccessMember.status, 'active'),
      ),
    )
    .where(and(
      eq(autoOwnership.autoId, parsedAuto.data),
      or(
        eq(autoOwnership.userId, userId),
        and(eq(autoOwnership.status, 'active'), isNotNull(autoAccessMember.id)),
      ),
    ))
    .orderBy(desc(autoOwnership.startedAt), desc(autoOwnership.createdAt));

  const selected = parsedPeriod.data
    ? periods.find((period) => period.id === parsedPeriod.data)
    : periods.find((period) => period.status === 'active') ?? periods[0];

  if (!selected) throw inaccessible();
  if (options?.requireActive && selected.status === 'ended') throw ownershipEndedError();

  return {
    userId,
    autoId: parsedAuto.data,
    ownershipId: selected.id,
    accessRole: selected.ownerUserId === userId ? 'owner' : 'editor',
  };
}

export async function listAttachments(scope: MileageScope, filters: AttachmentFilters) {
  const conditions: SQL[] = [scopedAttachments(scope)];
  if (filters.eventId) conditions.push(eq(attachment.eventId, filters.eventId));
  if (filters.fuelRecordId) conditions.push(eq(attachment.fuelRecordId, filters.fuelRecordId));
  if (filters.expenseId) conditions.push(eq(attachment.expenseId, filters.expenseId));
  if (filters.kind === 'photos') conditions.push(sql`${attachment.mimeType} like 'image/%'`);
  if (filters.kind === 'documents') conditions.push(sql`${attachment.mimeType} = 'application/pdf'`);

  const rows = await getDb().select().from(attachment).where(and(...conditions))
    .orderBy(sql`${attachment.createdAt} desc`).limit(200);
  return rows.map(attachmentDto);
}

/** Чтение одного вложения за один индексный запрос (составной FK гарантирует принадлежность периоду). */
export async function getAttachmentForReadByIds(
  userId: string,
  autoId: unknown,
  id: string,
  ownershipId?: unknown,
  variant?: string,
): Promise<ReadableAttachment> {
  const parsedAuto = autoIdSchema.safeParse(autoId);
  const parsedPeriod = autoIdSchema.optional().safeParse(ownershipId);
  if (!parsedAuto.success || !parsedPeriod.success) throw inaccessible();

  const [row] = await getDb().select({
    id: attachment.id,
    storageKey: attachment.storageKey,
    thumbnailKey: attachment.thumbnailKey,
    mimeType: attachment.mimeType,
    fileName: attachment.fileName,
  })
    .from(attachment)
    .innerJoin(autoOwnership, eq(autoOwnership.id, attachment.ownershipId))
    .leftJoin(
      autoAccessMember,
      and(
        eq(autoAccessMember.ownershipId, autoOwnership.id),
        eq(autoAccessMember.userId, userId),
        eq(autoAccessMember.status, 'active'),
      ),
    )
    .where(and(
      eq(attachment.id, id),
      eq(attachment.autoId, parsedAuto.data),
      parsedPeriod.data ? eq(attachment.ownershipId, parsedPeriod.data) : undefined,
      or(
        eq(autoOwnership.userId, userId),
        and(eq(autoOwnership.status, 'active'), isNotNull(autoAccessMember.id)),
      ),
    ));
  if (!row) throw inaccessible();

  if (variant === 'thumbnail' && row.thumbnailKey) {
    return {
      id: row.id,
      variant: 'thumbnail',
      storageKey: row.thumbnailKey,
      mimeType: 'image/webp',
      fileName: row.fileName,
    };
  }
  return {
    id: row.id,
    variant: 'full',
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    fileName: row.fileName,
  };
}

/** Предварительная проверка доступа и квоты до обработки изображения и записи в S3. */
async function precheckAttachmentTarget(scope: MileageScope, link: RecordLink, requireOwner = false) {
  const db = getDb();
  const [period] = await db
    .select({
      id: autoOwnership.id,
      status: autoOwnership.status,
      ownerUserId: autoOwnership.userId,
      memberId: autoAccessMember.id,
    })
    .from(autoOwnership)
    .leftJoin(
      autoAccessMember,
      and(
        eq(autoAccessMember.ownershipId, autoOwnership.id),
        eq(autoAccessMember.userId, scope.userId),
        eq(autoAccessMember.status, 'active'),
      ),
    )
    .where(and(
      eq(autoOwnership.id, scope.ownershipId),
      eq(autoOwnership.autoId, scope.autoId),
      or(
        eq(autoOwnership.userId, scope.userId),
        and(eq(autoOwnership.status, 'active'), isNotNull(autoAccessMember.id)),
      ),
    ));
  if (!period) throw inaccessible();
  const accessRole: AutoAccessRole = period.ownerUserId === scope.userId ? 'owner' : 'editor';
  if (requireOwner && accessRole !== 'owner') {
    throw new GarageError(403, 'FORBIDDEN', 'Менять обложку автомобиля может только владелец.');
  }
  if (period.status === 'ended') throw ownershipEndedError();

  if (link.eventId) {
    const [[row], [usage]] = await Promise.all([
      db.select({ id: autoEvent.id, authorId: autoEvent.authorId }).from(autoEvent).where(and(
        eq(autoEvent.id, link.eventId), eq(autoEvent.autoId, scope.autoId),
        eq(autoEvent.ownershipId, scope.ownershipId),
      )),
      db.select({ count: sql<number>`count(*)::int` }).from(attachment)
        .where(and(scopedAttachments(scope), eq(attachment.eventId, link.eventId))),
    ]);
    if (!row) throw inaccessible();
    assertCanMutateRecord(accessRole, row.authorId, scope.userId);
    if (usage.count >= attachmentQuotas.event) throw attachmentLimitError(attachmentQuotas.event);
    return;
  }

  if (link.fuelRecordId) {
    const [[row], [usage]] = await Promise.all([
      db.select({ id: fuelRecord.id, authorId: fuelRecord.authorId }).from(fuelRecord).where(and(
        eq(fuelRecord.id, link.fuelRecordId), eq(fuelRecord.autoId, scope.autoId),
        eq(fuelRecord.ownershipId, scope.ownershipId),
      )),
      db.select({ count: sql<number>`count(*)::int` }).from(attachment)
        .where(and(scopedAttachments(scope), eq(attachment.fuelRecordId, link.fuelRecordId))),
    ]);
    if (!row) throw inaccessible();
    assertCanMutateRecord(accessRole, row.authorId, scope.userId);
    if (usage.count >= attachmentQuotas.fuelRecord) throw attachmentLimitError(attachmentQuotas.fuelRecord);
    return;
  }

  if (link.expenseId) {
    const [[row], [usage]] = await Promise.all([
      db.select({ id: expense.id, authorId: expense.authorId }).from(expense).where(and(
        eq(expense.id, link.expenseId), eq(expense.autoId, scope.autoId),
        eq(expense.ownershipId, scope.ownershipId),
        eq(expense.source, 'manual'),
      )),
      db.select({ count: sql<number>`count(*)::int` }).from(attachment)
        .where(and(scopedAttachments(scope), eq(attachment.expenseId, link.expenseId))),
    ]);
    if (!row) throw inaccessible();
    assertCanMutateRecord(accessRole, row.authorId, scope.userId);
    if (usage.count >= attachmentQuotas.expense) throw attachmentLimitError(attachmentQuotas.expense);
  }
}

/** Проверяет, что запись принадлежит периоду, и блокирует её для транзакционной квоты. */
async function lockTargetRecord(tx: Transaction, scope: MileageScope, accessRole: AutoAccessRole, link: RecordLink) {
  if (link.eventId) {
    const [row] = await tx.select({ id: autoEvent.id, authorId: autoEvent.authorId }).from(autoEvent).where(and(
      eq(autoEvent.id, link.eventId), eq(autoEvent.autoId, scope.autoId),
      eq(autoEvent.ownershipId, scope.ownershipId),
    )).for('update');
    if (!row) throw inaccessible();
    assertCanMutateRecord(accessRole, row.authorId, scope.userId);
    return { field: attachment.eventId, value: link.eventId, quota: attachmentQuotas.event };
  }
  if (link.fuelRecordId) {
    const [row] = await tx.select({ id: fuelRecord.id, authorId: fuelRecord.authorId }).from(fuelRecord).where(and(
      eq(fuelRecord.id, link.fuelRecordId), eq(fuelRecord.autoId, scope.autoId),
      eq(fuelRecord.ownershipId, scope.ownershipId),
    )).for('update');
    if (!row) throw inaccessible();
    assertCanMutateRecord(accessRole, row.authorId, scope.userId);
    return { field: attachment.fuelRecordId, value: link.fuelRecordId, quota: attachmentQuotas.fuelRecord };
  }
  if (link.expenseId) {
    const [row] = await tx.select({ id: expense.id, authorId: expense.authorId }).from(expense).where(and(
      eq(expense.id, link.expenseId), eq(expense.autoId, scope.autoId),
      eq(expense.ownershipId, scope.ownershipId),
      eq(expense.source, 'manual'),
    )).for('update');
    if (!row) throw inaccessible();
    assertCanMutateRecord(accessRole, row.authorId, scope.userId);
    return { field: attachment.expenseId, value: link.expenseId, quota: attachmentQuotas.expense };
  }
  return null;
}

async function prepareUpload(input: UploadInput, photoKind: 'avatar' | 'photo') {
  const detected = await detectFileKind(input.buffer);
  if (detected.kind === 'document') {
    if (isPhotoOnlyAttachmentType(input.type)) throw validationError('Фотографии поддерживают только JPEG, PNG и WebP.');
    if (input.crop) throw validationError('Кадрирование доступно только для изображений.');
    return { data: input.buffer, thumbnail: null as Buffer | null, mimeType: detected.mimeType, extension: '.pdf' };
  }
  const processed = await processImage(input.buffer, input.crop, photoKind);
  return { data: processed.data, thumbnail: processed.thumbnail, mimeType: processed.mimeType, extension: '.webp' };
}

async function uploadObjectsToStorage(
  storageKey: string,
  data: Buffer,
  thumbnailKey: string | null,
  thumbnail: Buffer | null,
  mimeType: string,
) {
  const uploaded: string[] = [];
  try {
    await putObject(storageKey, data, mimeType);
    uploaded.push(storageKey);
    if (thumbnail && thumbnailKey) {
      await putObject(thumbnailKey, thumbnail, mimeType);
      uploaded.push(thumbnailKey);
    }
    return uploaded;
  } catch (error) {
    await removeStorageKeys(uploaded);
    throw error;
  }
}

/** Загрузка фото/документа к записи события, заправки или расхода. */
export async function uploadAttachment(scope: MileageScope, input: UploadInput, link: RecordLink) {
  if (input.type === 'user_avatar') throw validationError('Неподдерживаемый тип вложения.');
  const linkCount = [link.eventId, link.fuelRecordId, link.expenseId].filter(Boolean).length;
  if (linkCount !== 1) {
    throw validationError('Файл необходимо приложить к одной записи события, заправки или расхода.');
  }

  await precheckAttachmentTarget(scope, link);

  const prepared = await prepareUpload(input, 'photo');
  const id = randomUUID();
  const baseKey = `autos/${scope.autoId}/${scope.ownershipId}/${id}`;
  const storageKey = baseKey + prepared.extension;
  const thumbnailKey = prepared.thumbnail ? `${baseKey}_thumb${prepared.extension}` : null;
  const uploadedKeys = await uploadObjectsToStorage(
    storageKey, prepared.data, thumbnailKey, prepared.thumbnail, prepared.mimeType,
  );

  let created: AttachmentRow;
  try {
    created = await getDb().transaction(async (tx) => {
      const period = await lockHistoryPeriod(tx, scope);
      const target = await lockTargetRecord(tx, scope, period.accessRole, link);
      if (target) {
        const [usage] = await tx.select({ count: sql<number>`count(*)::int` }).from(attachment)
          .where(and(scopedAttachments(scope), eq(target.field, target.value)));
        if (usage.count >= target.quota) throw attachmentLimitError(target.quota);
      }
      const [row] = await tx.insert(attachment).values({
        id,
        uploadedBy: scope.userId,
        autoId: scope.autoId,
        ownershipId: scope.ownershipId,
        eventId: link.eventId ?? null,
        fuelRecordId: link.fuelRecordId ?? null,
        expenseId: link.expenseId ?? null,
        type: input.type,
        storageKey,
        thumbnailKey,
        fileName: cleanFileName(input.fileName),
        mimeType: prepared.mimeType,
        size: prepared.data.length,
      }).returning();
      await syncAutoCurrentSeasonScore(tx, scope.autoId);
      return row;
    });
  } catch (error) {
    await removeStorageKeys(uploadedKeys);
    throw error;
  }
  return attachmentDto(created);
}

export async function deleteAttachment(scope: MileageScope, id: string) {
  const keys = await getDb().transaction(async (tx) => {
    const period = await lockHistoryPeriod(tx, scope);
    const [target] = await tx
      .select({
        id: attachment.id,
        uploadedBy: attachment.uploadedBy,
        eventId: attachment.eventId,
        fuelRecordId: attachment.fuelRecordId,
        expenseId: attachment.expenseId,
      })
      .from(attachment)
      .where(and(scopedAttachments(scope), eq(attachment.id, id)))
      .for('update');
    if (!target) throw inaccessible();

    let ownerAuthorId = target.uploadedBy;
    if (target.eventId) {
      const [ev] = await tx.select({ authorId: autoEvent.authorId }).from(autoEvent).where(eq(autoEvent.id, target.eventId));
      if (ev) ownerAuthorId = ev.authorId;
    } else if (target.fuelRecordId) {
      const [fr] = await tx.select({ authorId: fuelRecord.authorId }).from(fuelRecord).where(eq(fuelRecord.id, target.fuelRecordId));
      if (fr) ownerAuthorId = fr.authorId;
    } else if (target.expenseId) {
      const [ex] = await tx.select({ authorId: expense.authorId }).from(expense).where(eq(expense.id, target.expenseId));
      if (ex) ownerAuthorId = ex.authorId;
    }
    assertCanMutateRecord(period.accessRole, ownerAuthorId, scope.userId);

    const [removed] = await tx.delete(attachment).where(and(scopedAttachments(scope), eq(attachment.id, id)))
      .returning({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey });
    if (!removed) throw inaccessible();
    await syncAutoCurrentSeasonScore(tx, scope.autoId);
    return storageKeysOf(removed);
  });
  await removeStorageKeys(keys);
}

export async function uploadAvatar(actor: GarageActor, input: Omit<UploadInput, 'type'>) {
  const prepared = await prepareUpload({ ...input, type: 'user_avatar' }, 'avatar');
  if (!prepared.thumbnail) throw validationError('Фото профиля должно быть изображением JPEG, PNG или WebP.');

  const id = randomUUID();
  const storageKey = `avatars/${actor.id}/${id}.webp`;
  const thumbnailKey = `avatars/${actor.id}/${id}_thumb.webp`;
  const uploadedKeys = await uploadObjectsToStorage(
    storageKey, prepared.data, thumbnailKey, prepared.thumbnail, prepared.mimeType,
  );

  let oldKeys: string[] = [];
  try {
    oldKeys = await getDb().transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, actor.id)).for('no key update');
      const [previous] = await tx.select({
        id: attachment.id, storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey,
      }).from(attachment).where(and(eq(attachment.uploadedBy, actor.id), eq(attachment.type, 'user_avatar'))).for('update');
      if (previous) await tx.delete(attachment).where(eq(attachment.id, previous.id));
      await tx.insert(attachment).values({
        id,
        uploadedBy: actor.id,
        type: 'user_avatar',
        storageKey,
        thumbnailKey,
        fileName: cleanFileName(input.fileName),
        mimeType: prepared.mimeType,
        size: prepared.data.length,
      });
      return previous ? storageKeysOf(previous) : [];
    });
  } catch (error) {
    await removeStorageKeys(uploadedKeys);
    throw error;
  }
  await removeStorageKeys(oldKeys);
}

export async function deleteAvatar(actor: GarageActor) {
  const keys = await getDb().transaction(async (tx) => {
    const [removed] = await tx.delete(attachment)
      .where(and(eq(attachment.uploadedBy, actor.id), eq(attachment.type, 'user_avatar')))
      .returning({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey });
    return removed ? storageKeysOf(removed) : [];
  });
  await removeStorageKeys(keys);
}

export async function getAvatar(actor: GarageActor, variant?: string): Promise<ReadableAttachment> {
  const [row] = await getDb().select({
    id: attachment.id, storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey, fileName: attachment.fileName,
  }).from(attachment).where(and(eq(attachment.uploadedBy, actor.id), eq(attachment.type, 'user_avatar')));
  if (!row) throw inaccessible();
  if (variant === 'thumbnail' && row.thumbnailKey) {
    return {
      id: row.id,
      variant: 'thumbnail',
      storageKey: row.thumbnailKey,
      mimeType: 'image/webp',
      fileName: row.fileName,
    };
  }
  return {
    id: row.id,
    variant: 'full',
    storageKey: row.storageKey,
    mimeType: 'image/webp',
    fileName: row.fileName,
  };
}

async function replaceCoverInTransaction(tx: Transaction, scope: MileageScope, attachmentId: string | null) {
  const periodWhere = and(
    eq(autoOwnership.id, scope.ownershipId),
    eq(autoOwnership.autoId, scope.autoId),
    eq(autoOwnership.userId, scope.userId),
  );
  const [current] = await tx.select({ cover: autoOwnership.coverImageId }).from(autoOwnership)
    .where(periodWhere).for('update');
  if (!current) throw inaccessible();
  const previous = current.cover;
  await tx.update(autoOwnership).set({ coverImageId: attachmentId }).where(periodWhere);

  if (!previous || previous === attachmentId) return [];
  const [old] = await tx.delete(attachment).where(and(
    scopedAttachments(scope),
    eq(attachment.id, previous),
    eq(attachment.type, 'auto_photo'),
    sql`${attachment.eventId} is null and ${attachment.fuelRecordId} is null and ${attachment.expenseId} is null`,
  )).returning({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey });
  return old ? storageKeysOf(old) : [];
}

/** Сбрасывает обложку периода владения и удаляет самостоятельное фото обложки. */
export async function clearCoverImage(scope: MileageScope) {
  const staleKeys = await getDb().transaction(async (tx) => {
    const period = await lockHistoryPeriod(tx, scope);
    if (period.accessRole !== 'owner') {
      throw new GarageError(403, 'FORBIDDEN', 'Менять обложку автомобиля может только владелец.');
    }
    return replaceCoverInTransaction(tx, scope, null);
  });
  await removeStorageKeys(staleKeys);
}

/** Атомарно загружает новое фото обложки и назначает его обложкой периода в одной транзакции. */
export async function uploadCoverImage(scope: MileageScope, input: Omit<UploadInput, 'type'>) {
  await precheckAttachmentTarget(scope, {}, true);

  const prepared = await prepareUpload({ ...input, type: 'auto_photo' }, 'photo');
  if (!prepared.thumbnail) throw validationError('Обложкой может быть только изображение JPEG, PNG или WebP.');

  const id = randomUUID();
  const baseKey = `autos/${scope.autoId}/${scope.ownershipId}/${id}`;
  const storageKey = baseKey + prepared.extension;
  const thumbnailKey = `${baseKey}_thumb${prepared.extension}`;
  const uploadedKeys = await uploadObjectsToStorage(
    storageKey, prepared.data, thumbnailKey, prepared.thumbnail, prepared.mimeType,
  );

  let created: AttachmentRow;
  let staleKeys: string[] = [];
  try {
    const result = await getDb().transaction(async (tx) => {
      await lockHistoryPeriod(tx, scope);
      const [row] = await tx.insert(attachment).values({
        id,
        uploadedBy: scope.userId,
        autoId: scope.autoId,
        ownershipId: scope.ownershipId,
        eventId: null,
        fuelRecordId: null,
        expenseId: null,
        type: 'auto_photo',
        storageKey,
        thumbnailKey,
        fileName: cleanFileName(input.fileName),
        mimeType: prepared.mimeType,
        size: prepared.data.length,
      }).returning();
      const removedKeys = await replaceCoverInTransaction(tx, scope, row.id);
      return { row, removedKeys };
    });
    created = result.row;
    staleKeys = result.removedKeys;
  } catch (error) {
    await removeStorageKeys(uploadedKeys);
    throw error;
  }
  await removeStorageKeys(staleKeys);
  return attachmentDto(created);
}

/** Ключи файлов, привязанных к удаляемой записи. Вызывать внутри транзакции до удаления записи. */
export async function getRecordAttachmentKeys(tx: Transaction, link: RecordLink) {
  const value = link.eventId ?? link.fuelRecordId ?? link.expenseId;
  if (!value) return [];
  const field = link.eventId ? attachment.eventId : link.fuelRecordId ? attachment.fuelRecordId : attachment.expenseId;
  const rows = await tx.select({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey })
    .from(attachment).where(eq(field, value));
  return rows.flatMap(storageKeysOf);
}

export { removeStorageKeys };

/** Безопасное чтение миниатюры обложки автомобиля, добровольно участвующего в рейтинге. */
export async function getRatingCoverThumbnail(autoId: unknown): Promise<ReadableAttachment> {
  const parsedAuto = autoIdSchema.safeParse(autoId);
  if (!parsedAuto.success) throw inaccessible();

  const [row] = await getDb()
    .select({
      id: attachment.id,
      storageKey: attachment.storageKey,
      thumbnailKey: attachment.thumbnailKey,
      mimeType: attachment.mimeType,
      fileName: attachment.fileName,
    })
    .from(autoOwnership)
    .innerJoin(attachment, eq(attachment.id, autoOwnership.coverImageId))
    .where(and(
      eq(autoOwnership.autoId, parsedAuto.data),
      eq(autoOwnership.status, 'active'),
      eq(autoOwnership.ratingEnabled, true),
      eq(attachment.type, 'auto_photo'),
    ))
    .limit(1);

  if (!row) throw inaccessible();

  if (row.thumbnailKey) {
    return {
      id: row.id,
      variant: 'thumbnail',
      storageKey: row.thumbnailKey,
      mimeType: 'image/webp',
      fileName: row.fileName,
    };
  }
  return {
    id: row.id,
    variant: 'full',
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    fileName: row.fileName,
  };
}

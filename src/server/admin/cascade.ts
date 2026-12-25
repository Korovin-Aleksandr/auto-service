import 'server-only';

import { eq, inArray } from 'drizzle-orm';

import { deleteObjects } from '@/server/attachments/s3';
import type { Transaction } from '@/server/db';
import {
  attachment, auto, autoAccessInvite, autoAccessMember, autoEvent, autoLicensePlateHistory,
  autoOwnership, autoReport, expense, fuelRecord, mileageRecord,
} from '@/server/db/schema';

export function collectAttachmentKeys(rows: { storageKey: string; thumbnailKey: string | null }[]): string[] {
  const keys = new Set<string>();
  for (const row of rows) {
    if (row.storageKey) keys.add(row.storageKey);
    if (row.thumbnailKey) keys.add(row.thumbnailKey);
  }
  return [...keys];
}

export async function deleteAutosInTx(tx: Transaction, autoIds: string[]): Promise<string[]> {
  if (!autoIds.length) return [];

  const fileRows = await tx
    .select({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey })
    .from(attachment)
    .where(inArray(attachment.autoId, autoIds));
  const s3Keys = collectAttachmentKeys(fileRows);

  await tx.delete(autoReport).where(inArray(autoReport.autoId, autoIds));
  await tx.update(autoOwnership).set({ coverImageId: null }).where(inArray(autoOwnership.autoId, autoIds));
  await tx.delete(attachment).where(inArray(attachment.autoId, autoIds));
  await tx.delete(mileageRecord).where(inArray(mileageRecord.autoId, autoIds));
  await tx.delete(fuelRecord).where(inArray(fuelRecord.autoId, autoIds));
  await tx.delete(expense).where(inArray(expense.autoId, autoIds));
  await tx.delete(autoEvent).where(inArray(autoEvent.autoId, autoIds));
  await tx.delete(autoAccessInvite).where(inArray(autoAccessInvite.autoId, autoIds));
  await tx.delete(autoAccessMember).where(inArray(autoAccessMember.autoId, autoIds));
  await tx.delete(autoLicensePlateHistory).where(inArray(autoLicensePlateHistory.autoId, autoIds));
  await tx.delete(autoOwnership).where(inArray(autoOwnership.autoId, autoIds));
  await tx.delete(auto).where(inArray(auto.id, autoIds));

  return s3Keys;
}

export async function deleteOwnershipInTx(tx: Transaction, ownershipId: string): Promise<string[]> {
  const fileRows = await tx
    .select({ storageKey: attachment.storageKey, thumbnailKey: attachment.thumbnailKey })
    .from(attachment)
    .where(eq(attachment.ownershipId, ownershipId));
  const s3Keys = collectAttachmentKeys(fileRows);

  await tx.update(autoOwnership).set({ coverImageId: null }).where(eq(autoOwnership.id, ownershipId));
  await tx.delete(attachment).where(eq(attachment.ownershipId, ownershipId));
  await tx.delete(mileageRecord).where(eq(mileageRecord.ownershipId, ownershipId));
  await tx.delete(fuelRecord).where(eq(fuelRecord.ownershipId, ownershipId));
  await tx.delete(expense).where(eq(expense.ownershipId, ownershipId));
  await tx.delete(autoEvent).where(eq(autoEvent.ownershipId, ownershipId));
  await tx.delete(autoAccessInvite).where(eq(autoAccessInvite.ownershipId, ownershipId));
  await tx.delete(autoAccessMember).where(eq(autoAccessMember.ownershipId, ownershipId));
  await tx.delete(autoLicensePlateHistory).where(eq(autoLicensePlateHistory.ownershipId, ownershipId));
  await tx.delete(autoOwnership).where(eq(autoOwnership.id, ownershipId));

  return s3Keys;
}

export async function cleanupS3KeysBestEffort(storageKeys: string[]): Promise<{ deletedCount: number; warning?: string }> {
  const uniqueKeys = [...new Set(storageKeys.filter(Boolean))];
  if (!uniqueKeys.length) return { deletedCount: 0 };
  try {
    await deleteObjects(uniqueKeys);
    return { deletedCount: uniqueKeys.length };
  } catch {
    console.error(`[admin] Не удалось удалить ${uniqueKeys.length} объект(ов) из S3 после удаления записей БД.`);
    return {
      deletedCount: 0,
      warning: `Записи удалены из БД, но не удалось очистить ${uniqueKeys.length} файл(ов) в S3.`,
    };
  }
}

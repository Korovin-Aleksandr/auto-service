'use client';

import { useEffect, useRef, useState } from 'react';

import type { AttachmentDto, AttachmentType } from '@/entities/attachment';
import {
  attachmentMaxDimensions, attachmentUrl, isPhotoOnlyAttachmentType, maxAttachmentSizeBytes,
  uploadAttachmentResponseSchema,
} from '@/entities/attachment';
import { RequestError, sendForm, sendJson } from '@/shared/lib/json-request';

import { isSupportedAttachmentFile, isSupportedImageFile, prepareImageForUpload, type PreparedImageUpload } from './prepare-image';

export type AttachmentLink = { eventId: string } | { fuelRecordId: string } | { expenseId: string };

export type StagedAttachmentItem = {
  tempId: string;
  fileName: string;
  size: number;
  isImage: boolean;
  previewUrl: string | null;
  type: AttachmentType;
  prepared: Promise<PreparedImageUpload>;
};

export type UseStagedAttachmentsOptions = {
  autoId: string;
  ownershipId: string;
  link: AttachmentLink;
  quota: number;
  initial: AttachmentDto[];
};

const uploadConcurrency = 3;

export function useStagedAttachments({ autoId, ownershipId, link, quota, initial }: UseStagedAttachmentsOptions) {
  const [savedAdditions, setSavedAdditions] = useState<AttachmentDto[]>([]);
  const [savedDeletions, setSavedDeletions] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingAdditions, setPendingAdditions] = useState<StagedAttachmentItem[]>([]);
  const [pendingDeletions, setPendingDeletions] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  const cleanupUrlsRef = useRef<StagedAttachmentItem[]>([]);

  useEffect(() => {
    cleanupUrlsRef.current = pendingAdditions;
  }, [pendingAdditions]);

  useEffect(() => () => {
    for (const item of cleanupUrlsRef.current) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
  }, []);

  const initialIds = new Set(initial.map((entry) => entry.id));
  const persistedItems = [
    ...savedAdditions.filter((entry) => !initialIds.has(entry.id)),
    ...initial,
  ].filter((entry) => !savedDeletions.has(entry.id) && !pendingDeletions.has(entry.id));

  const totalCount = persistedItems.length + pendingAdditions.length;
  const remaining = Math.max(0, quota - totalCount);
  const hasChanges = pendingAdditions.length > 0 || pendingDeletions.size > 0;

  function stageFiles(fileList: FileList | null, type: AttachmentType) {
    const files = Array.from(fileList ?? []).slice(0, remaining);
    if (!files.length) return;
    setError(null);

    const photoOnly = isPhotoOnlyAttachmentType(type);
    const unsupported = files.find((file) => !isSupportedAttachmentFile(file, photoOnly));
    if (unsupported) {
      setError(photoOnly
        ? `Файл «${unsupported.name}»: для фото поддерживаются только JPEG, PNG и WebP.`
        : `Файл «${unsupported.name}»: поддерживаются только JPEG, PNG, WebP и PDF.`);
      return;
    }

    const oversized = files.find((file) => file.size > maxAttachmentSizeBytes);
    if (oversized) {
      setError(`Файл «${oversized.name}» больше 25 МБ.`);
      return;
    }

    const nextStaged: StagedAttachmentItem[] = files.map((file) => {
      const image = isSupportedImageFile(file);
      return {
        tempId: crypto.randomUUID(),
        fileName: file.name,
        size: file.size,
        isImage: image,
        previewUrl: image ? URL.createObjectURL(file) : null,
        type,
        prepared: image
          ? prepareImageForUpload(file, { maxDimension: attachmentMaxDimensions.photo })
          : Promise.resolve({ file }),
      };
    });

    setPendingAdditions((current) => [...nextStaged, ...current]);
  }

  function removePersisted(id: string) {
    setError(null);
    setPendingDeletions((current) => {
      const next = new Set(current);
      next.add(id);
      return next;
    });
  }

  function removeStaged(tempId: string) {
    setError(null);
    setPendingAdditions((current) => {
      const target = current.find((entry) => entry.tempId === tempId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return current.filter((entry) => entry.tempId !== tempId);
    });
  }

  async function commit() {
    setError(null);
    const toDelete = Array.from(pendingDeletions);
    const toUpload = [...pendingAdditions];

    let firstError: unknown = null;

    if (toDelete.length) {
      await Promise.all(toDelete.map(async (id) => {
        try {
          await sendJson(attachmentUrl(autoId, id, ownershipId), 'DELETE');
          setPendingDeletions((current) => {
            const next = new Set(current);
            next.delete(id);
            return next;
          });
          setSavedDeletions((current) => {
            const next = new Set(current);
            next.add(id);
            return next;
          });
        } catch (cause) {
          firstError ??= cause;
        }
      }));
      if (firstError) throw firstError;
    }

    if (toUpload.length) {
      const queue = [...toUpload];
      const [linkKey, linkValue] = Object.entries(link)[0];
      const workers = Array.from({ length: Math.min(uploadConcurrency, queue.length) }, async () => {
        while (queue.length) {
          const item = queue.shift();
          if (!item) return;
          try {
            const prepared = await item.prepared;
            const form = new FormData();
            form.set('file', prepared.file);
            form.set('type', item.type);
            form.set(linkKey, linkValue);
            const result = await sendForm(`/api/autos/${autoId}/attachments?ownershipId=${ownershipId}`, 'POST', form);
            const parsed = uploadAttachmentResponseSchema.safeParse(result);
            if (!parsed.success) throw new RequestError('Не удалось обработать ответ сервера.');
            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            setPendingAdditions((current) => current.filter((entry) => entry.tempId !== item.tempId));
            setSavedAdditions((current) => [parsed.data.attachment, ...current]);
          } catch (cause) {
            firstError ??= cause;
          }
        }
      });
      await Promise.all(workers);
      if (firstError) throw firstError;
    }
  }

  return {
    persistedItems,
    pendingAdditions,
    totalCount,
    remaining,
    hasChanges,
    error,
    stageFiles,
    removePersisted,
    removeStaged,
    commit,
  };
}

export type StagedAttachmentsController = ReturnType<typeof useStagedAttachments>;

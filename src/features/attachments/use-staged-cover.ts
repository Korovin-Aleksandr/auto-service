'use client';

import { useEffect, useRef, useState } from 'react';

import type { CropArea } from '@/entities/attachment';
import { attachmentMaxDimensions, maxAttachmentSizeBytes } from '@/entities/attachment';
import { sendForm, sendJson } from '@/shared/lib/json-request';

import { isSupportedImageFile, prepareImageForUpload, type PreparedImageUpload } from './prepare-image';

type UseStagedCoverOptions = {
  autoId: string;
  ownershipId: string;
  coverImageId: string | null;
};

type StagedCoverUpload = {
  upload: PreparedImageUpload;
  previewUrl: string;
};

/** Управляет выбором, кадрированием и сохранением обложки автомобиля вместе с формой настроек. */
export function useStagedCover({ autoId, ownershipId, coverImageId }: UseStagedCoverOptions) {
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const [staged, setStaged] = useState<StagedCoverUpload | null>(null);
  const [markedForRemoval, setMarkedForRemoval] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const cleanupRef = useRef<{ draftUrl: string | null; stagedUrl: string | null }>({
    draftUrl: null,
    stagedUrl: null,
  });

  useEffect(() => {
    cleanupRef.current = {
      draftUrl: draft?.url ?? null,
      stagedUrl: staged?.previewUrl ?? null,
    };
  }, [draft, staged]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (cleanupRef.current.draftUrl) URL.revokeObjectURL(cleanupRef.current.draftUrl);
      if (cleanupRef.current.stagedUrl) URL.revokeObjectURL(cleanupRef.current.stagedUrl);
    };
  }, []);

  const coverApiUrl = `/api/autos/${autoId}/cover?ownershipId=${ownershipId}`;
  const hasExistingCover = coverImageId !== null && !markedForRemoval;
  const hasCover = staged !== null || hasExistingCover;
  const hasChanges = staged !== null || (markedForRemoval && coverImageId !== null);

  function closeDraft() {
    if (draft) URL.revokeObjectURL(draft.url);
    setDraft(null);
  }

  function selectFile(list: FileList | null) {
    const chosen = list?.[0];
    setError(null);
    if (!chosen) return;
    if (!isSupportedImageFile(chosen)) {
      setError('Поддерживаются только изображения JPEG, PNG и WebP.');
      return;
    }
    if (chosen.size > maxAttachmentSizeBytes) {
      setError('Файл больше 25 МБ.');
      return;
    }
    closeDraft();
    setDraft({ file: chosen, url: URL.createObjectURL(chosen) });
  }

  async function applyCrop(crop: CropArea) {
    if (!draft || preparing) return;
    setPreparing(true);
    setError(null);
    try {
      const prepared = await prepareImageForUpload(draft.file, {
        maxDimension: attachmentMaxDimensions.photo,
        crop,
      });
      if (!mountedRef.current) return;
      const previewUrl = URL.createObjectURL(prepared.file);
      if (staged) URL.revokeObjectURL(staged.previewUrl);
      setStaged({ upload: prepared, previewUrl });
      setMarkedForRemoval(false);
      URL.revokeObjectURL(draft.url);
      setDraft(null);
    } finally {
      if (mountedRef.current) setPreparing(false);
    }
  }

  function markRemove() {
    setError(null);
    if (staged) URL.revokeObjectURL(staged.previewUrl);
    setStaged(null);
    setMarkedForRemoval(coverImageId !== null);
  }

  function discard() {
    closeDraft();
    if (staged) URL.revokeObjectURL(staged.previewUrl);
    setStaged(null);
    setMarkedForRemoval(false);
    setError(null);
  }

  async function commit() {
    setError(null);
    if (staged) {
      const form = new FormData();
      form.set('file', staged.upload.file);
      form.set('type', 'auto_photo');
      if (staged.upload.crop) form.set('crop', JSON.stringify(staged.upload.crop));
      await sendForm(coverApiUrl, 'PATCH', form);
      URL.revokeObjectURL(staged.previewUrl);
      setStaged(null);
      setMarkedForRemoval(false);
      return;
    }
    if (markedForRemoval && coverImageId !== null) {
      await sendJson(coverApiUrl, 'PATCH', { attachmentId: null });
      setMarkedForRemoval(false);
    }
  }

  return {
    draft,
    stagedPreviewUrl: staged?.previewUrl ?? null,
    existingCoverId: hasExistingCover ? coverImageId : null,
    hasCover,
    hasChanges,
    preparing,
    error,
    selectFile,
    applyCrop,
    closeDraft,
    markRemove,
    discard,
    commit,
  };
}

export type StagedCoverController = ReturnType<typeof useStagedCover>;

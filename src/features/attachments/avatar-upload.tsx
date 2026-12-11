'use client';

import { Trash2, UserRound } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { startTransition, useEffect, useRef, useState } from 'react';

import type { CropArea } from '@/entities/attachment';
import { allowedImageMimeTypes, attachmentMaxDimensions, avatarUrl, maxAttachmentSizeBytes } from '@/entities/attachment';
import { RequestError, sendForm, sendJson } from '@/shared/lib/json-request';

import styles from './attachments.module.css';
import { isSupportedImageFile, prepareImageForUpload } from './prepare-image';

const ImageCropModal = dynamic(
  () => import('./image-crop-modal').then((mod) => mod.ImageCropModal),
  { ssr: false },
);

type AvatarUploadProps = {
  hasAvatar: boolean;
};

const accept = allowedImageMimeTypes.join(',');

export function AvatarUpload({ hasAvatar }: AvatarUploadProps) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const draftUrlRef = useRef<string | null>(null);
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [presentOverride, setPresentOverride] = useState<boolean | null>(null);

  const present = presentOverride ?? hasAvatar;

  useEffect(() => () => {
    if (draftUrlRef.current) {
      URL.revokeObjectURL(draftUrlRef.current);
      draftUrlRef.current = null;
    }
  }, []);

  function clearDraft() {
    if (draftUrlRef.current) {
      URL.revokeObjectURL(draftUrlRef.current);
      draftUrlRef.current = null;
    }
    setDraft(null);
    setError(null);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = '';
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
    clearDraft();
    const url = URL.createObjectURL(chosen);
    draftUrlRef.current = url;
    setDraft({ file: chosen, url });
  }

  async function handleUpload(crop: CropArea) {
    if (!draft || saving) return;
    setSaving(true);
    setError(null);
    try {
      const prepared = await prepareImageForUpload(draft.file, {
        maxDimension: attachmentMaxDimensions.avatar,
        crop,
      });
      const form = new FormData();
      form.set('file', prepared.file);
      form.set('type', 'user_avatar');
      if (prepared.crop) form.set('crop', JSON.stringify(prepared.crop));
      await sendForm(avatarUrl, 'POST', form);
      clearDraft();
      setPresentOverride(true);
      setRevision((value) => value + 1);
      startTransition(() => router.refresh());
    } catch (cause) {
      setError(cause instanceof RequestError ? cause.message : 'Не удалось загрузить фото. Попробуйте ещё раз.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await sendJson(avatarUrl, 'DELETE');
      setPresentOverride(false);
      setRevision((value) => value + 1);
      startTransition(() => router.refresh());
    } catch (cause) {
      setError(cause instanceof RequestError ? cause.message : 'Не удалось удалить фото. Попробуйте ещё раз.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.avatarBlock}>
      <span className={styles.avatarPreview}>
        {present
          // eslint-disable-next-line @next/next/no-img-element -- приватный файл с авторизованной отдачей
          ? <img key={revision} src={`${avatarUrl}?variant=thumbnail&v=${revision}`} alt="Фото профиля" decoding="async" />
          : <UserRound size={25} aria-hidden="true" />}
      </span>
      <div className={styles.avatarActions}>
        <input ref={picker} type="file" accept={accept} hidden onChange={handleFileChange} />
        <button type="button" className={styles.secondaryButton} disabled={saving}
          onClick={() => picker.current?.click()}>
          {present ? 'Заменить фото' : 'Загрузить фото'}
        </button>
        {present && <button type="button" className={styles.dangerButton} disabled={saving} onClick={handleRemove}>
          <Trash2 size={16} aria-hidden="true" /> Удалить
        </button>}
        {!draft && error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      {draft && <ImageCropModal key={draft.url} src={draft.url} title="Фото профиля" aspect={1} cropShape="round"
        saving={saving} error={error} onSubmit={handleUpload} onCancel={clearDraft} />}
    </div>
  );
}

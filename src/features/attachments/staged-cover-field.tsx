'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRef } from 'react';

import { allowedImageMimeTypes, attachmentUrl } from '@/entities/attachment';

import styles from './attachments.module.css';
import type { StagedCoverController } from './use-staged-cover';

const ImageCropModal = dynamic(
  () => import('./image-crop-modal').then((mod) => mod.ImageCropModal),
  { ssr: false },
);

type StagedCoverFieldProps = {
  autoId: string;
  ownershipId: string;
  controller: StagedCoverController;
  disabled?: boolean;
};

const accept = allowedImageMimeTypes.join(',');

/** Поле загрузки и замены фото автомобиля внутри формы редактирования настроек. */
export function StagedCoverField({ autoId, ownershipId, controller, disabled = false }: StagedCoverFieldProps) {
  const picker = useRef<HTMLInputElement>(null);

  const previewSrc = controller.stagedPreviewUrl
    ?? (controller.existingCoverId ? attachmentUrl(autoId, controller.existingCoverId, ownershipId) : null);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    controller.selectFile(event.target.files);
    event.target.value = '';
  }

  return (
    <div className={styles.coverField}>
      <div className={styles.coverPreview}>
        {previewSrc
          // eslint-disable-next-line @next/next/no-img-element -- приватный или локальный предпросмотр обложки
          ? <img src={previewSrc} alt="Фото автомобиля" decoding="async" />
          : <span className={styles.coverPlaceholder}>
            <ImagePlus size={24} aria-hidden="true" />
            <span>Фото не добавлено</span>
          </span>}
      </div>
      <div className={styles.coverFieldActions}>
        <input ref={picker} type="file" accept={accept} hidden onChange={handleFileChange} />
        <button type="button" className={styles.secondaryButton} disabled={disabled || controller.preparing}
          onClick={() => picker.current?.click()}>
          <ImagePlus size={16} aria-hidden="true" />
          {controller.hasCover ? 'Заменить фото' : 'Загрузить фото'}
        </button>
        {controller.hasCover && <button type="button" className={styles.dangerButton}
          disabled={disabled || controller.preparing} onClick={controller.markRemove}>
          <Trash2 size={16} aria-hidden="true" /> Удалить
        </button>}
      </div>
      {controller.error && <p className={styles.error} role="alert">{controller.error}</p>}

      {controller.draft && <ImageCropModal
        key={controller.draft.url}
        src={controller.draft.url}
        title="Фото автомобиля"
        aspect={16 / 9}
        saving={controller.preparing}
        onSubmit={(crop) => { void controller.applyCrop(crop); }}
        onCancel={controller.closeDraft}
      />}
    </div>
  );
}

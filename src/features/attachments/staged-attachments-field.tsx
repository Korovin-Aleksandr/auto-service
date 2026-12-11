'use client';

import { FileText, Paperclip, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';

import type { AttachmentDto, AttachmentType } from '@/entities/attachment';
import {
  allowedDocumentMimeTypes, allowedImageMimeTypes, attachmentThumbnailUrl, attachmentTypeNames, attachmentUrl,
  isPhotoOnlyAttachmentType,
} from '@/entities/attachment';

import styles from './attachments.module.css';
import type { StagedAttachmentsController } from './use-staged-attachments';

type StagedAttachmentsFieldProps = {
  autoId: string;
  ownershipId: string;
  quota: number;
  /** Доступные типы вложений; при единственном типе выбор не показывается. */
  types: AttachmentType[];
  controller: StagedAttachmentsController;
  disabled?: boolean;
};

type OpenedPreview = {
  src: string;
  alt: string;
};

const imageAccept = allowedImageMimeTypes.join(',');
const allAccept = [...allowedImageMimeTypes, ...allowedDocumentMimeTypes].join(',');

function isImage(item: AttachmentDto) {
  return item.mimeType.startsWith('image/');
}

function formatSize(size: number) {
  if (size >= 1_048_576) return (size / 1_048_576).toFixed(1) + ' МБ';
  return Math.max(1, Math.round(size / 1024)) + ' КБ';
}

/** Поле добавления и удаления фото/документов внутри формы редактирования записи. */
export function StagedAttachmentsField({
  autoId, ownershipId, quota, types, controller, disabled = false,
}: StagedAttachmentsFieldProps) {
  const picker = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const pointerDownOnBackdrop = useRef(false);
  const [type, setType] = useState<AttachmentType>(types[0]);
  const [opened, setOpened] = useState<OpenedPreview | null>(null);

  const photoOnly = isPhotoOnlyAttachmentType(type);

  function url(item: AttachmentDto, thumbnail = false) {
    return thumbnail ? attachmentThumbnailUrl(autoId, item.id, ownershipId) : attachmentUrl(autoId, item.id, ownershipId);
  }

  function handleTypeChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const selected = types.find((id) => id === event.target.value);
    if (selected) setType(selected);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    controller.stageFiles(event.target.files, type);
    event.target.value = '';
  }

  function handleOpenPreview(src: string, alt: string) {
    setOpened({ src, alt });
    preview.current?.showModal();
  }

  function handleBackdropPointerDown(event: React.PointerEvent<HTMLDialogElement>) {
    pointerDownOnBackdrop.current = event.target === event.currentTarget;
  }

  function handleBackdropClick(event: React.MouseEvent<HTMLDialogElement>) {
    if (pointerDownOnBackdrop.current && event.target === event.currentTarget) {
      preview.current?.close();
    }
    pointerDownOnBackdrop.current = false;
  }

  const hasItems = controller.persistedItems.length > 0 || controller.pendingAdditions.length > 0;

  return (
    <div className={styles.uploader}>
      {hasItems && <ul className={styles.attachmentList}>
        {controller.pendingAdditions.map((item) => {
          const previewUrl = item.previewUrl;
          return <li key={item.tempId} className={styles.attachmentItem}>
            {item.isImage && previewUrl
              ? <button type="button" className={styles.thumbButton}
                onClick={() => handleOpenPreview(previewUrl, item.fileName)}
                aria-label={`Открыть ${item.fileName}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- локальный предпросмотр до сохранения */}
                <img src={previewUrl} alt="" decoding="async" />
              </button>
              : <span className={styles.fileLink}>
                <FileText size={18} aria-hidden="true" />
                <span>{item.fileName}</span>
                <small>{formatSize(item.size)}</small>
              </span>}
            <button type="button" className={styles.removeButton} disabled={disabled}
              aria-label={`Убрать ${item.fileName}`} onClick={() => controller.removeStaged(item.tempId)}>
              <Trash2 size={15} aria-hidden="true" />
            </button>
          </li>;
        })}
        {controller.persistedItems.map((item) => <li key={item.id} className={styles.attachmentItem}>
          {isImage(item)
            ? <button type="button" className={styles.thumbButton}
              onClick={() => handleOpenPreview(url(item), item.fileName)}
              aria-label={`Открыть ${item.fileName}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- приватный файл с авторизованной отдачей */}
              <img src={url(item, item.hasThumbnail)} alt="" loading="lazy" decoding="async" />
            </button>
            : <a className={styles.fileLink} href={`${url(item)}&download=1`}>
              <FileText size={18} aria-hidden="true" />
              <span>{item.fileName}</span>
              <small>{formatSize(item.size)}</small>
            </a>}
          <button type="button" className={styles.removeButton} disabled={disabled}
            aria-label={`Удалить ${item.fileName}`} onClick={() => controller.removePersisted(item.id)}>
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </li>)}
      </ul>}

      {controller.remaining > 0 && <div className={styles.uploadRow}>
        <input ref={picker} type="file" accept={photoOnly ? imageAccept : allAccept} hidden multiple={quota > 1}
          onChange={handleFileChange} />
        {types.length > 1 && <select className={styles.typeSelect} value={type} disabled={disabled}
          aria-label="Тип вложения" onChange={handleTypeChange}>
          {types.map((id) => <option key={id} value={id}>{attachmentTypeNames[id]}</option>)}
        </select>}
        <button type="button" className={styles.secondaryButton} disabled={disabled}
          onClick={() => picker.current?.click()}>
          <Paperclip size={16} aria-hidden="true" /> Прикрепить файл
        </button>
        <span className={styles.quota}>{controller.totalCount} / {quota}</span>
      </div>}
      {controller.error && <p className={styles.error} role="alert">{controller.error}</p>}

      <dialog ref={preview} className={styles.lightbox} role="dialog" aria-modal="true" aria-label="Просмотр фото"
        onClose={() => setOpened(null)} onPointerDown={handleBackdropPointerDown} onClick={handleBackdropClick}>
        {opened && <>
          <button type="button" className={styles.lightboxClose} aria-label="Закрыть"
            onClick={() => preview.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element -- приватный или локальный файл */}
          <img src={opened.src} alt={opened.alt} decoding="async" />
        </>}
      </dialog>
    </div>
  );
}

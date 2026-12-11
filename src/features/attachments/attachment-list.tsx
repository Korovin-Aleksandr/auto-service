'use client';

import { FileText, X } from 'lucide-react';
import { useRef, useState } from 'react';

import type { AttachmentDto } from '@/entities/attachment';
import { attachmentThumbnailUrl, attachmentUrl } from '@/entities/attachment';

import styles from './attachments.module.css';

type AttachmentListProps = {
  autoId: string;
  ownershipId: string;
  items: AttachmentDto[];
};

function isImage(item: AttachmentDto) {
  return item.mimeType.startsWith('image/');
}

function formatSize(size: number) {
  if (size >= 1_048_576) return (size / 1_048_576).toFixed(1) + ' МБ';
  return Math.max(1, Math.round(size / 1024)) + ' КБ';
}

/** Просмотр прикреплённых фото и документов без возможности изменения. */
export function AttachmentList({ autoId, ownershipId, items }: AttachmentListProps) {
  const preview = useRef<HTMLDialogElement>(null);
  const pointerDownOnBackdrop = useRef(false);
  const [opened, setOpened] = useState<AttachmentDto | null>(null);

  if (!items.length) return null;

  function url(item: AttachmentDto, thumbnail = false) {
    return thumbnail ? attachmentThumbnailUrl(autoId, item.id, ownershipId) : attachmentUrl(autoId, item.id, ownershipId);
  }

  function handleOpenPreview(item: AttachmentDto) {
    setOpened(item);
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

  return (
    <div className={styles.uploader}>
      <ul className={styles.attachmentList}>
        {items.map((item) => <li key={item.id} className={styles.attachmentItem}>
          {isImage(item)
            ? <button type="button" className={styles.thumbButton} onClick={() => handleOpenPreview(item)}
              aria-label={`Открыть ${item.fileName}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- приватный файл с авторизованной отдачей */}
              <img src={url(item, item.hasThumbnail)} alt="" loading="lazy" decoding="async" />
            </button>
            : <a className={styles.fileLink} href={`${url(item)}&download=1`}>
              <FileText size={18} aria-hidden="true" />
              <span>{item.fileName}</span>
              <small>{formatSize(item.size)}</small>
            </a>}
        </li>)}
      </ul>

      <dialog ref={preview} className={styles.lightbox} role="dialog" aria-modal="true" aria-label="Просмотр фото"
        onClose={() => setOpened(null)} onPointerDown={handleBackdropPointerDown} onClick={handleBackdropClick}>
        {opened && <>
          <button type="button" className={styles.lightboxClose} aria-label="Закрыть"
            onClick={() => preview.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element -- приватный файл с авторизованной отдачей */}
          <img src={url(opened)} alt={opened.fileName} decoding="async" />
        </>}
      </dialog>
    </div>
  );
}

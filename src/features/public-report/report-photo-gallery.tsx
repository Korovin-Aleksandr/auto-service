'use client';

import { Camera } from 'lucide-react';
import { useState } from 'react';

import { attachmentTypeNames } from '@/entities/attachment';
import { publicReportAttachmentUrl, type ReportAttachmentDto } from '@/entities/report';

import { PhotoLightbox } from './photo-lightbox';
import styles from './public-report.module.css';

type ReportPhotoGalleryProps = {
  code: string;
  attachments: ReportAttachmentDto[];
};

export function ReportPhotoGallery({ code, attachments }: ReportPhotoGalleryProps) {
  const [lightbox, setLightbox] = useState<ReportAttachmentDto | null>(null);

  if (attachments.length === 0) return null;

  return (
    <section className={styles.sectionCard} aria-label="Галерея фотографий работ и запчастей">
      <div className={styles.sectionHead}>
        <div>
          <h2>
            <Camera size={18} aria-hidden="true" />
            Фотографии работ и запчастей
          </h2>
          <p className={styles.sectionSub}>
            Опубликованы только фото работ и запчастей (без EXIF). Чеки и документы не раскрываются.
          </p>
        </div>
        <span className={styles.countPill}>{attachments.length}</span>
      </div>

      <div className={styles.galleryGrid}>
        {attachments.map((att) => (
          <button
            key={att.id}
            type="button"
            className={styles.galleryItem}
            onClick={() => setLightbox(att)}
            aria-label={`Увеличить фото ${att.fileName}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- разрешённое фото работ/запчастей открытого отчёта */}
            <img
              src={publicReportAttachmentUrl(code, att.id, att.hasThumbnail ? 'thumbnail' : undefined)}
              alt={att.fileName}
              loading="lazy"
              decoding="async"
              className={styles.galleryImg}
            />
            <span className={styles.galleryCaption}>{attachmentTypeNames[att.type]}</span>
          </button>
        ))}
      </div>

      <PhotoLightbox code={code} item={lightbox} onClose={() => setLightbox(null)} />
    </section>
  );
}

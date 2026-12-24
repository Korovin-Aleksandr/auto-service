'use client';

import { attachmentTypeNames } from '@/entities/attachment';
import { publicReportAttachmentUrl, type ReportAttachmentDto } from '@/entities/report';
import { Modal } from '@/shared/ui/modal';

import styles from './public-report.module.css';

type PhotoLightboxProps = {
  code: string;
  item: ReportAttachmentDto | null;
  onClose: () => void;
};

export function PhotoLightbox({ code, item, onClose }: PhotoLightboxProps) {
  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      wide
      title={item ? `${attachmentTypeNames[item.type]} · ${item.fileName}` : 'Просмотр фото'}
    >
      {item && (
        <div className={styles.lightboxMedia}>
          {/* eslint-disable-next-line @next/next/no-img-element -- просмотр фото из открытого отчёта */}
          <img
            src={publicReportAttachmentUrl(code, item.id)}
            alt={item.fileName}
            className={styles.lightboxImg}
          />
        </div>
      )}
    </Modal>
  );
}

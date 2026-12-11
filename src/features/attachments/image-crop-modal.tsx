'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';

import type { CropArea } from '@/entities/attachment';

import 'react-easy-crop/react-easy-crop.css';
import styles from './attachments.module.css';

type ImageCropModalProps = {
  /** Объектный URL выбранного файла; созданием и отзывом управляет родитель. */
  src: string;
  title: string;
  aspect: number;
  cropShape?: 'rect' | 'round';
  saving: boolean;
  error?: string | null;
  onSubmit: (crop: CropArea) => void;
  onCancel: () => void;
};

/** Модальное кадрирование изображения с отображением ошибок загрузки внутри диалога. */
export function ImageCropModal({
  src, title, aspect, cropShape = 'rect', saving, error, onSubmit, onCancel,
}: ImageCropModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [ready, setReady] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const area = useRef<Area | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, []);

  function handleCropComplete(_: Area, pixels: Area) {
    area.current = pixels;
    if (!ready) setReady(true);
  }

  function handleMediaError() {
    setMediaError(true);
    setReady(false);
  }

  function handleCancel(event: React.SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    if (!saving) onCancel();
  }

  function handleSubmit() {
    if (!area.current || !ready || saving || mediaError) return;
    onSubmit({
      x: Math.round(area.current.x),
      y: Math.round(area.current.y),
      width: Math.round(area.current.width),
      height: Math.round(area.current.height),
    });
  }

  const displayedError = mediaError ? 'Не удалось прочитать изображение. Выберите другой файл.' : error;

  return (
    <dialog ref={dialog} className={styles.cropDialog} role="dialog" aria-modal="true" aria-labelledby={titleId}
      onCancel={handleCancel}>
      <div className={styles.cropBody}>
        <h2 id={titleId} className={styles.cropTitle}>{title}</h2>
        <div className={styles.cropArea}>
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            cropShape={cropShape}
            showGrid={false}
            roundCropAreaPixels
            mediaProps={{ onError: handleMediaError }}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={handleCropComplete}
          />
        </div>
        <label className={styles.zoomRow}>
          <span>Масштаб</span>
          <input type="range" min={1} max={3} step={0.05} value={zoom} disabled={!ready || saving}
            aria-label="Масштаб изображения" onChange={(event) => setZoom(Number(event.target.value))} />
        </label>
        {displayedError && <p className={styles.cropError} role="alert">{displayedError}</p>}
        <div className={styles.cropActions}>
          <button type="button" className={styles.secondaryButton} disabled={saving} onClick={onCancel}>Отмена</button>
          <button type="button" className={styles.primaryButton} disabled={!ready || saving || mediaError}
            onClick={handleSubmit}>
            {saving ? 'Загрузка…' : 'Сохранить'}
          </button>
        </div>
      </div>
    </dialog>
  );
}

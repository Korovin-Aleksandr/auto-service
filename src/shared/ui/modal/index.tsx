'use client';

import clsx from 'clsx';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';

import styles from './modal.module.css';

type ModalProps = {
  title: string;
  children: ReactNode;
  trigger?: ReactNode;
  triggerClassName?: string;
  disabled?: boolean;
  sheet?: boolean;
  wide?: boolean;
  open?: boolean;
  onClose?: () => void;
};

export function Modal({
  title,
  trigger,
  children,
  triggerClassName,
  disabled,
  sheet,
  wide,
  open,
  onClose,
}: ModalProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);
  const isControlled = open !== undefined;

  useEffect(() => {
    if (!isControlled) return;
    const el = dialog.current;
    if (!el) return;
    if (open) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [isControlled, open]);

  function openDialog() {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }

  function close() {
    const el = dialog.current;
    if (el?.open) el.close();
    onClose?.();
  }

  function handleClick(event: MouseEvent<HTMLDialogElement>) {
    const clickedBackdrop = event.target === event.currentTarget && startedOnBackdrop.current;
    const followedLink = event.target instanceof Element && event.target.closest('a[href]');
    if (clickedBackdrop || followedLink) close();
  }

  return <>
    {trigger !== undefined && (
      <button
        type="button"
        className={triggerClassName ?? styles.trigger}
        aria-label={title}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={openDialog}
      >
        {trigger}
      </button>
    )}
    <dialog
      ref={dialog}
      className={clsx(sheet ? styles.sheet : styles.dialog, wide && styles.wide)}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onPointerDown={(event) => {
        startedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={handleClick}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onSubmit={isControlled ? undefined : close}
    >
      <div className={styles.body}>
        <div className={styles.heading}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className={styles.close} aria-label="Закрыть" onClick={close}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  </>;
}

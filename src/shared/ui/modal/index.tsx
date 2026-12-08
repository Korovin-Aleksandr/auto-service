'use client';

import { X } from 'lucide-react';
import { useId, useRef, type MouseEvent, type ReactNode } from 'react';

import styles from './modal.module.css';

type ModalProps = {
  title: string;
  trigger: ReactNode;
  children: ReactNode;
  triggerClassName?: string;
  disabled?: boolean;
  sheet?: boolean;
};

export function Modal({ title, trigger, children, triggerClassName, disabled, sheet }: ModalProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);

  function close() {
    dialog.current?.close();
  }

  function handleClick(event: MouseEvent<HTMLDialogElement>) {
    const clickedBackdrop = event.target === event.currentTarget && startedOnBackdrop.current;
    const followedLink = event.target instanceof Element && event.target.closest('a[href]');
    if (clickedBackdrop || followedLink) close();
  }

  return <>
    <button type="button" className={triggerClassName ?? styles.trigger} aria-label={title} aria-haspopup="dialog"
      disabled={disabled} onClick={() => dialog.current?.showModal()}>
      {trigger}
    </button>
    <dialog ref={dialog} className={sheet ? styles.sheet : styles.dialog} role="dialog" aria-modal="true"
      aria-labelledby={titleId} onPointerDown={(event) => {
        startedOnBackdrop.current = event.target === event.currentTarget;
      }} onClick={handleClick} onSubmit={close}>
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

'use client';

import { Check, ChevronDown } from 'lucide-react';
import Link from 'next/link';

import { Modal } from '@/shared/ui/modal';

import styles from './history-navigation.module.css';

export type AutoSwitcherOption = {
  id: string;
  ownershipId: string;
  label: string;
  licensePlate: string;
  isPrimary: boolean;
  accessRole?: 'owner' | 'editor';
  href: string;
};

type AutoSwitcherProps = {
  currentId: string;
  currentOwnershipId: string;
  currentLabel: string;
  isArchived?: boolean;
  options: AutoSwitcherOption[];
};

export function AutoSwitcher({
  currentId,
  currentOwnershipId,
  currentLabel,
  isArchived = false,
  options,
}: AutoSwitcherProps) {
  if (options.length <= 1 && !isArchived) {
    return (
      <span className={styles.switcherStatic}>
        <span className={styles.dot} data-active="true" aria-hidden="true" />
        <span className={styles.switcherLabel}>{currentLabel}</span>
      </span>
    );
  }

  return (
    <Modal
      title="Переключить автомобиль"
      sheet
      triggerClassName={styles.switcherPill}
      trigger={
        <>
          <span className={styles.dot} data-active={!isArchived || undefined} aria-hidden="true" />
          <span className={styles.switcherLabel}>{currentLabel}</span>
          <ChevronDown size={15} className={styles.switcherChevron} aria-hidden="true" />
        </>
      }
    >
      <div className={styles.switcherList}>
        {options.map((item) => {
          const selected = item.id === currentId && item.ownershipId === currentOwnershipId;
          return (
            <Link
              key={item.ownershipId}
              href={item.href}
              className={styles.switcherItem}
              data-selected={selected || undefined}
            >
              <span className={styles.switcherCopy}>
                <strong>{item.label}</strong>
                <small>
                  {item.licensePlate}
                  {item.isPrimary ? ' · Основной' : ''}
                  {item.accessRole === 'editor' ? ' · Совместный' : ''}
                </small>
              </span>
              {selected && <Check size={18} className={styles.switcherCheck} aria-hidden="true" />}
            </Link>
          );
        })}
        <Link href="/garage?list=1" className={styles.switcherGarage}>
          Открыть весь гараж
        </Link>
      </div>
    </Modal>
  );
}

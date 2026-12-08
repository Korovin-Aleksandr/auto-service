import { CarFront, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import styles from './screen-header.module.css';

export function ScreenHeader({
  title,
  backHref,
  wide = false,
  mark = true,
  action,
  titleAs: Title = 'h1',
}: {
  title: string;
  backHref?: string;
  wide?: boolean;
  mark?: boolean;
  action?: ReactNode;
  titleAs?: 'h1' | 'p';
}) {
  return (
    <header className={styles.header}>
      <div className={wide ? styles.wide : styles.bar} data-leading={Boolean(backHref || mark)} data-action={Boolean(action)}>
        {backHref ? (
          <Link className={styles.back} href={backHref} aria-label="Назад">
            <ChevronLeft size={24} aria-hidden="true" />
          </Link>
        ) : mark ? (
          <span className={styles.mark}><CarFront size={22} aria-hidden="true" /></span>
        ) : null}
        <Title className={styles.title}>{title}</Title>
        {action && <div className={styles.action}>{action}</div>}
      </div>
    </header>
  );
}

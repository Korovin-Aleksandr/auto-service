import { CarFront, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import styles from './screen-header.module.css';

export function ScreenHeader({
  title,
  backHref,
  action,
  wide = false,
}: {
  title: string;
  backHref?: string;
  action?: ReactNode;
  wide?: boolean;
}) {
  return (
    <header className={styles.header}>
      <div className={wide ? styles.wide : styles.bar}>
        {backHref ? (
          <Link className={styles.back} href={backHref} aria-label="Назад">
            <ChevronLeft size={24} aria-hidden="true" />
          </Link>
        ) : (
          <span className={styles.mark}><CarFront size={22} aria-hidden="true" /></span>
        )}
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.trailing}>{action}</div>
      </div>
    </header>
  );
}

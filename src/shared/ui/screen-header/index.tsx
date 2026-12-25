import { CarFront, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import styles from './screen-header.module.css';

export function ScreenHeader({
  title,
  titleContent,
  backHref,
  wide = false,
  full = false,
  mark = true,
  action,
  titleAs: Title = 'h1',
}: {
  title: string;
  titleContent?: ReactNode;
  backHref?: string;
  wide?: boolean;
  full?: boolean;
  mark?: boolean;
  action?: ReactNode;
  titleAs?: 'h1' | 'p';
}) {
  return (
    <header className={styles.header}>
      <div className={full ? styles.full : wide ? styles.wide : styles.bar}>
        <div className={styles.leading}>
          {backHref ? (
            <Link className={styles.back} href={backHref} aria-label="Назад">
              <ChevronLeft size={21} aria-hidden="true" />
            </Link>
          ) : mark ? (
            <span className={styles.mark} aria-hidden="true"><CarFront size={19} /></span>
          ) : null}
          {titleContent ?? <Title className={styles.title}>{title}</Title>}
        </div>
        {action && <div className={styles.action}>{action}</div>}
      </div>
    </header>
  );
}

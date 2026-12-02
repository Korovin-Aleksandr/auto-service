import { CarFront, ChevronLeft } from 'lucide-react';
import Link from 'next/link';

import styles from './screen-header.module.css';

export function ScreenHeader({
  title,
  backHref,
  wide = false,
  titleAs: Title = 'h1',
}: {
  title: string;
  backHref?: string;
  wide?: boolean;
  titleAs?: 'h1' | 'p';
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
        <Title className={styles.title}>{title}</Title>
      </div>
    </header>
  );
}

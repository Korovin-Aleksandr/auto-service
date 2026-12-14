import clsx from 'clsx';
import { CarFront } from 'lucide-react';

import styles from './page-loader.module.css';

export function PageLoader({ label = 'Загрузка…', overlay = false }: { label?: string; overlay?: boolean }) {
  return (
    <div className={clsx(styles.loader, overlay && styles.overlay)} role="status">
      <span className={styles.mark}><CarFront size={38} aria-hidden="true" /></span>
      <span>{label}</span>
    </div>
  );
}

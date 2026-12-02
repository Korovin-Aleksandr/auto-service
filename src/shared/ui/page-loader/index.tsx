import { CarFront } from 'lucide-react';

import styles from './page-loader.module.css';

export function PageLoader({ label = 'Загрузка…' }: { label?: string }) {
  return (
    <div className={styles.loader} role="status">
      <span className={styles.mark}><CarFront size={38} aria-hidden="true" /></span>
      <span>{label}</span>
    </div>
  );
}

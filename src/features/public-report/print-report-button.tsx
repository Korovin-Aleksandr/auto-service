'use client';

import { Printer } from 'lucide-react';

import styles from './public-report.module.css';

export function PrintReportButton() {
  return (
    <button
      type="button"
      className={styles.printBtn}
      onClick={() => window.print()}
      aria-label="Печать или сохранение в PDF"
    >
      <Printer size={17} aria-hidden="true" />
      <span>PDF</span>
    </button>
  );
}

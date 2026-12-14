'use client';

import { Moon, Smartphone, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  applyThemePreference,
  readThemePreference,
  resolveTheme,
  type ThemePreference,
} from '@/shared/lib/theme';

import styles from './theme-switcher.module.css';

const options: ReadonlyArray<{ id: ThemePreference; label: string; icon: typeof Sun }> = [
  { id: 'light', label: 'Светлая', icon: Sun },
  { id: 'dark', label: 'Тёмная', icon: Moon },
  { id: 'system', label: 'Система', icon: Smartphone },
];

function useThemeState() {
  const [preference, setPreference] = useState<ThemePreference>('system');
  const [resolved, setResolved] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const sync = () => {
      const current = readThemePreference();
      setPreference(current);
      setResolved(resolveTheme(current));
    };
    sync();

    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSystemChange = () => sync();
    const onThemeEvent = () => sync();
    media?.addEventListener('change', onSystemChange);
    window.addEventListener('auto-theme-change', onThemeEvent);
    return () => {
      media?.removeEventListener('change', onSystemChange);
      window.removeEventListener('auto-theme-change', onThemeEvent);
    };
  }, []);

  function select(next: ThemePreference) {
    applyThemePreference(next);
    setPreference(next);
    setResolved(resolveTheme(next));
    window.dispatchEvent(new Event('auto-theme-change'));
  }

  return { preference, resolved, select };
}

export function ThemeSwitcher() {
  const { preference, resolved, select } = useThemeState();
  const statusLabel = preference === 'system'
    ? `Авто (${resolved === 'dark' ? 'тёмная' : 'светлая'})`
    : resolved === 'dark' ? 'Тёмная' : 'Светлая';

  return (
    <section className={styles.card} aria-label="Тема оформления">
      <div className={styles.head}>
        <h2>Тема оформления</h2>
        <span className={styles.status}>{statusLabel}</span>
      </div>
      <div className={styles.segments} role="radiogroup" aria-label="Выбор темы оформления">
        {options.map(({ id, label, icon: Icon }) => {
          const active = preference === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              className={styles.option}
              data-active={active || undefined}
              onClick={() => select(id)}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function ThemeQuickToggle() {
  const { resolved, select } = useThemeState();
  const isDark = resolved === 'dark';

  return (
    <button
      type="button"
      className={styles.quickBtn}
      aria-label={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
      title={isDark ? 'Светлая тема' : 'Тёмная тема'}
      onClick={() => select(isDark ? 'light' : 'dark')}
    >
      {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}

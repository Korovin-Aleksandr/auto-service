'use client';

import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { RequestError, sendJson } from '@/shared/lib/json-request';

import styles from './rating-visibility-toggle.module.css';

type RatingVisibilityToggleProps = {
  autoId: string;
  initialEnabled: boolean;
  disabled?: boolean;
  compact?: boolean;
};

export function RatingVisibilityToggle({
  autoId,
  initialEnabled,
  disabled = false,
  compact = false,
}: RatingVisibilityToggleProps) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function toggle() {
    if (disabled || saving) return;
    const nextValue = !enabled;
    setSaving(true);
    setError('');
    try {
      await sendJson(`/api/autos/${autoId}/rating-visibility`, 'PATCH', { ratingEnabled: nextValue });
      setEnabled(nextValue);
      router.refresh();
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось обновить настройку рейтинга.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.card} data-compact={compact || undefined}>
      <div className={styles.top}>
        <div className={styles.head}>
          <span className={styles.icon} data-enabled={enabled || undefined} aria-hidden="true">
            {enabled ? <Eye size={18} /> : <EyeOff size={18} />}
          </span>
          <div className={styles.titleBlock}>
            <strong>Участие в квартальном рейтинге</strong>
            <small>
              {enabled ? 'Автомобиль открыт для таблицы рейтинга' : 'Автомобиль скрыт из общих рейтингов'}
            </small>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Участие в квартальном рейтинге"
          disabled={disabled || saving}
          className={styles.switch}
          data-checked={enabled || undefined}
          onClick={toggle}
        >
          <span className={styles.thumb} />
        </button>
      </div>

      {!compact && (
        <div className={styles.privacy}>
          <ShieldCheck size={15} aria-hidden="true" />
          <p>
            Публичность открывает автомобиль <strong>только в рейтинге</strong>: отображаются марка, модель, год, гос. номер, обложка, баллы сезона, количество записей, стаж ведения и полученные достижения.
            Конкретные работы, суммы, чеки и VIN в карточке рейтинга не показываются. Эта настройка не влияет на формирование отчёта по гос. номеру.
          </p>
        </div>
      )}

      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );
}

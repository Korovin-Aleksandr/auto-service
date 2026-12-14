'use client';

import { Trophy, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { unlockedAchievementsListSchema, type UnlockedAchievementDto } from '@/entities/gamification';
import { subscribeJsonResponse } from '@/shared/lib/json-request';

import styles from './achievement-toast.module.css';

type ToastItem = UnlockedAchievementDto & { toastId: string };

const toastDurationMs = 6000;

export function AchievementToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const unsubscribe = subscribeJsonResponse((payload) => {
      if (!payload || typeof payload !== 'object' || !('unlockedAchievements' in payload)) return;
      const parsed = unlockedAchievementsListSchema.safeParse(payload.unlockedAchievements);
      if (!parsed.success || parsed.data.length === 0) return;

      const added: ToastItem[] = parsed.data.map((entry, idx) => ({
        ...entry,
        toastId: `${Date.now()}-${idx}-${entry.scope}-${entry.code}-${entry.tier ?? ''}-${entry.periodYear ?? ''}`,
      }));

      setItems((prev) => [...prev, ...added].slice(-4));

      for (const toast of added) {
        const timer = setTimeout(() => {
          setItems((prev) => prev.filter((item) => item.toastId !== toast.toastId));
          timers.delete(toast.toastId);
        }, toastDurationMs);
        timers.set(toast.toastId, timer);
      }
    });

    return () => {
      unsubscribe();
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className={styles.stack} role="status" aria-live="polite" aria-label="Новые достижения">
      {items.map((item) => (
        <div key={item.toastId} className={styles.toast}>
          <span className={styles.icon} aria-hidden="true">
            <Trophy size={19} />
          </span>
          <div className={styles.body}>
            <span className={styles.kicker}>
              {item.scope === 'auto' ? 'Достижение автомобиля' : 'Личное достижение'}
            </span>
            <strong className={styles.title}>{item.title}</strong>
            <span className={styles.xp}>+{item.xp} XP</span>
          </div>
          <button
            type="button"
            className={styles.close}
            aria-label="Скрыть уведомление"
            onClick={() => setItems((prev) => prev.filter((entry) => entry.toastId !== item.toastId))}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

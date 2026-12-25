'use client';

import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  adminAuditActionLabels, adminAuditTargetLabels, type AdminAuditListResponse,
  type AdminAuditTargetType,
} from '@/entities/admin';
import { fetchJson, RequestError } from '@/shared/lib/json-request';

import styles from './admin.module.css';

type AuditSectionProps = {
  initialData: AdminAuditListResponse;
  refreshVersion: number;
};

const dateFmt = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

const targetTones: Record<AdminAuditTargetType, string> = {
  user: 'primary',
  auto: 'green',
  ownership: 'violet',
  catalog: 'amber',
};

export function AuditSection({ initialData, refreshVersion }: AuditSectionProps) {
  const [data, setData] = useState<AdminAuditListResponse>(initialData);
  const [targetFilter, setTargetFilter] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadAudit(params?: { targetType?: string; page?: number }) {
    const nextTarget = params?.targetType ?? targetFilter;
    const nextPage = params?.page ?? data.page;

    const query = new URLSearchParams();
    if (nextTarget) query.set('targetType', nextTarget);
    query.set('page', String(nextPage));

    setLoading(true);
    setError(null);
    try {
      const response = await fetchJson(`/api/admin/audit?${query}`) as AdminAuditListResponse;
      setData(response);
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось загрузить журнал аудита.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (refreshVersion === 0) return;
    let active = true;
    const query = new URLSearchParams();
    if (targetFilter) query.set('targetType', targetFilter);
    query.set('page', '1');
    fetchJson(`/api/admin/audit?${query}`)
      .then((res) => {
        if (active) setData(res as AdminAuditListResponse);
      })
      .catch(() => {
        // Ignore background refresh error; manual refresh button remains available.
      });
    return () => { active = false; };
  }, [refreshVersion, targetFilter]);

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2>Журнал аудита ({data.total})</h2>
        <div className={styles.toolbarRow}>
          <select
            className={styles.filterSelect}
            value={targetFilter}
            aria-label="Фильтр по разделу"
            onChange={(event) => {
              const value = event.target.value;
              setTargetFilter(value);
              void loadAudit({ targetType: value, page: 1 });
            }}
          >
            <option value="">Все разделы</option>
            <option value="user">Пользователи</option>
            <option value="auto">Автомобили</option>
            <option value="ownership">Владения</option>
            <option value="catalog">Справочник</option>
          </select>
          <button
            type="button"
            className={styles.ghostButton}
            disabled={loading}
            onClick={() => void loadAudit({ page: 1 })}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Обновить
          </button>
        </div>
      </div>

      {error && <p className={styles.errorText} role="alert">{error}</p>}

      {!data.logs.length ? (
        <p className={styles.empty}>{loading ? 'Загрузка…' : 'Записей аудита пока нет.'}</p>
      ) : (
        <div className={`${styles.list} ${styles.listGrid}`}>
          {data.logs.map((entry) => (
            <article key={entry.id} className={styles.auditItem}>
              <div className={styles.auditTop}>
                <div className={styles.badges}>
                  <span className={styles.badge} data-tone={targetTones[entry.targetType]}>
                    {adminAuditTargetLabels[entry.targetType]}
                  </span>
                  <span className={styles.badge}>
                    {adminAuditActionLabels[entry.action] ?? entry.action}
                  </span>
                </div>
                <span className={styles.auditMeta}>{dateFmt.format(new Date(entry.createdAt))}</span>
              </div>
              <p className={styles.auditSummary}>{entry.summary}</p>
              <span className={styles.auditMeta}>
                Администратор: {entry.adminEmail}
                {entry.targetId ? ` · ID: ${entry.targetId}` : ''}
              </span>
            </article>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className={styles.pagination}>
          <span>Страница {data.page} из {totalPages}</span>
          <div className={styles.paginationButtons}>
            <button
              type="button"
              className={styles.ghostButton}
              disabled={loading || data.page <= 1}
              onClick={() => void loadAudit({ page: data.page - 1 })}
            >
              Назад
            </button>
            <button
              type="button"
              className={styles.ghostButton}
              disabled={loading || data.page >= totalPages}
              onClick={() => void loadAudit({ page: data.page + 1 })}
            >
              Вперёд
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

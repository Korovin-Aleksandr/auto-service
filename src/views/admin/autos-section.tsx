'use client';

import { ArrowUpRight, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import type { AdminAutoListItemDto, AdminAutoListResponse, AdminDeleteResultDto } from '@/entities/admin';
import type { CatalogItem, CatalogModel } from '@/entities/auto';
import { ConfirmDeleteModal, CreateAutoModal, type AdminUserOption } from '@/features/admin';
import { fetchJson, RequestError, sendJson } from '@/shared/lib/json-request';

import styles from './admin.module.css';

type AutosSectionProps = {
  initialData: AdminAutoListResponse;
  brands: CatalogItem[];
  models: CatalogModel[];
  users: AdminUserOption[];
  today: string;
  onDataChanged: (message: string, warning?: boolean) => void;
};

export function AutosSection({
  initialData,
  brands,
  models,
  users,
  today,
  onDataChanged,
}: AutosSectionProps) {
  const [data, setData] = useState<AdminAutoListResponse>(initialData);
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [deletingAuto, setDeletingAuto] = useState<AdminAutoListItemDto | null>(null);

  async function loadAutos(params?: { search?: string; brandId?: string; page?: number }) {
    const nextSearch = params?.search ?? search;
    const nextBrand = params?.brandId ?? brandFilter;
    const nextPage = params?.page ?? data.page;

    const query = new URLSearchParams();
    if (nextSearch.trim()) query.set('search', nextSearch.trim());
    if (nextBrand) query.set('brandId', nextBrand);
    query.set('page', String(nextPage));

    setLoading(true);
    setError(null);
    try {
      const response = await fetchJson(`/api/admin/autos?${query}`) as AdminAutoListResponse;
      setData(response);
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось загрузить автомобили.');
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    void loadAutos({ page: 1 });
  }

  async function confirmDeleteAuto(target: AdminAutoListItemDto) {
    const result = await sendJson(
      `/api/admin/autos/${encodeURIComponent(target.id)}`,
      'DELETE',
    ) as AdminDeleteResultDto;
    await loadAutos({ page: 1 });
    if (result.s3CleanupWarning) {
      onDataChanged(`Автомобиль ${target.vin} удалён. ${result.s3CleanupWarning}`, true);
    } else {
      onDataChanged(`Автомобиль ${target.vin} удалён каскадно (файлов S3: ${result.deletedS3Objects}).`);
    }
  }

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2>Автомобили ({data.total})</h2>
        <button type="button" className={styles.primaryButton} onClick={() => setCreateOpen(true)}>
          <Plus size={16} aria-hidden="true" />
          Добавить авто
        </button>
      </div>

      <form className={styles.toolbar} onSubmit={handleSearchSubmit}>
        <div className={styles.toolbarRow}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Поиск по VIN, гос. номеру, марке, модели или владельцу…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Поиск автомобилей"
          />
          <select
            className={styles.filterSelect}
            value={brandFilter}
            aria-label="Фильтр по марке"
            onChange={(event) => {
              const value = event.target.value;
              setBrandFilter(value);
              void loadAutos({ brandId: value, page: 1 });
            }}
          >
            <option value="">Все марки</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <button type="submit" className={styles.ghostButton} disabled={loading}>
            Найти
          </button>
        </div>
      </form>

      {error && <p className={styles.errorText} role="alert">{error}</p>}

      {!data.autos.length ? (
        <p className={styles.empty}>{loading ? 'Загрузка…' : 'Автомобили не найдены.'}</p>
      ) : (
        <div className={`${styles.list} ${styles.listGrid}`}>
          {data.autos.map((item) => (
            <article key={item.id} className={styles.card}>
              <div className={styles.cardTop}>
                <div className={styles.cardTitleGroup}>
                  <strong className={styles.cardTitle}>
                    {item.brand} {item.model}{item.productionYear ? ` (${item.productionYear})` : ''}
                  </strong>
                  <span className={`${styles.cardSub} ${styles.mono}`}>{item.vin}</span>
                </div>
                <div className={styles.badges}>
                  {item.activeOwnership ? (
                    <>
                      <span className={styles.plateBadge}>{item.activeOwnership.licensePlate}</span>
                      <span className={styles.badge} data-tone="green">Активное владение</span>
                    </>
                  ) : (
                    <span className={styles.badge} data-tone="amber">Без активного владельца</span>
                  )}
                </div>
              </div>

              {item.activeOwnership && (
                <p className={styles.cardSub}>
                  Владелец: <strong>{item.activeOwnership.ownerName}</strong> ({item.activeOwnership.ownerEmail}) · с {item.activeOwnership.startedAt}
                </p>
              )}

              <div className={styles.metaRow}>
                <span>Владений: <strong>{item.ownershipsCount}</strong></span>
                <span>Событий: <strong>{item.eventsCount}</strong></span>
                <span>Заправок: <strong>{item.fuelRecordsCount}</strong></span>
                <span>Расходов: <strong>{item.expensesCount}</strong></span>
                <span>Отчётов: <strong>{item.reportsCount}</strong></span>
              </div>

              <div className={styles.cardActions}>
                <Link className={styles.ghostButton} href={`/admin/autos/${encodeURIComponent(item.id)}`}>
                  Открыть авто и записи
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  className={styles.dangerButton}
                  onClick={() => setDeletingAuto(item)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Удалить
                </button>
              </div>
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
              onClick={() => void loadAutos({ page: data.page - 1 })}
            >
              Назад
            </button>
            <button
              type="button"
              className={styles.ghostButton}
              disabled={loading || data.page >= totalPages}
              onClick={() => void loadAutos({ page: data.page + 1 })}
            >
              Вперёд
            </button>
          </div>
        </div>
      )}

      <CreateAutoModal
        open={createOpen}
        users={users}
        brands={brands}
        models={models}
        today={today}
        onClose={() => setCreateOpen(false)}
        onCreated={(message) => {
          void loadAutos({ page: 1 });
          onDataChanged(message);
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingAuto)}
        title="Удалить автомобиль каскадно"
        description={
          deletingAuto
            ? `Будут безвозвратно удалены ${deletingAuto.brand} ${deletingAuto.model} (${deletingAuto.vin}), все периоды владения (${deletingAuto.ownershipsCount}), события (${deletingAuto.eventsCount}), заправки (${deletingAuto.fuelRecordsCount}), расходы (${deletingAuto.expensesCount}), отчёты (${deletingAuto.reportsCount}) и файлы в S3.`
            : ''
        }
        confirmToken={deletingAuto?.vin ?? ''}
        confirmLabel="Подтверждение"
        submitLabel="Удалить автомобиль"
        onClose={() => setDeletingAuto(null)}
        onConfirm={() => deletingAuto ? confirmDeleteAuto(deletingAuto) : Promise.resolve()}
      />
    </section>
  );
}

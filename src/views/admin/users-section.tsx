'use client';

import { Edit3, ShieldAlert, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import type { AdminDeleteResultDto, AdminUserDto, AdminUserListResponse } from '@/entities/admin';
import { ConfirmDeleteModal, FreezeUserModal, UserFormModal } from '@/features/admin';
import { fetchJson, RequestError, sendJson } from '@/shared/lib/json-request';

import styles from './admin.module.css';

type UsersSectionProps = {
  initialData: AdminUserListResponse;
  currentAdminId: string;
  onDataChanged: (message: string, warning?: boolean) => void;
};

const dateFmt = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export function UsersSection({ initialData, currentAdminId, onDataChanged }: UsersSectionProps) {
  const [data, setData] = useState<AdminUserListResponse>(initialData);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'frozen'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserDto | null>(null);
  const [freezingUser, setFreezingUser] = useState<AdminUserDto | null>(null);
  const [deletingUser, setDeletingUser] = useState<AdminUserDto | null>(null);
  const [unfreezingId, setUnfreezingId] = useState<string | null>(null);

  async function loadUsers(params?: {
    search?: string;
    role?: string;
    status?: 'all' | 'active' | 'frozen';
    page?: number;
  }) {
    const nextSearch = params?.search ?? search;
    const nextRole = params?.role ?? roleFilter;
    const nextStatus = params?.status ?? statusFilter;
    const nextPage = params?.page ?? data.page;

    const query = new URLSearchParams();
    if (nextSearch.trim()) query.set('search', nextSearch.trim());
    if (nextRole) query.set('role', nextRole);
    if (nextStatus !== 'all') query.set('status', nextStatus);
    query.set('page', String(nextPage));

    setLoading(true);
    setError(null);
    try {
      const response = await fetchJson(`/api/admin/users?${query}`) as AdminUserListResponse;
      setData(response);
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось загрузить пользователей.');
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    void loadUsers({ page: 1 });
  }

  async function handleUnfreeze(target: AdminUserDto) {
    setUnfreezingId(target.id);
    setError(null);
    try {
      await sendJson(`/api/admin/users/${encodeURIComponent(target.id)}/freeze`, 'DELETE');
      await loadUsers();
      onDataChanged(`Аккаунт ${target.email} разморожен.`);
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось разморозить аккаунт.');
    } finally {
      setUnfreezingId(null);
    }
  }

  async function handleDeleteConfirmed(target: AdminUserDto) {
    const result = await sendJson(
      `/api/admin/users/${encodeURIComponent(target.id)}`,
      'DELETE',
    ) as AdminDeleteResultDto;
    await loadUsers({ page: 1 });
    if (result.s3CleanupWarning) {
      onDataChanged(`Пользователь ${target.email} удалён. ${result.s3CleanupWarning}`, true);
    } else {
      onDataChanged(
        `Пользователь ${target.email} удалён (авто: ${result.deletedAutos ?? 0}, файлов S3: ${result.deletedS3Objects}).`,
      );
    }
  }

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2>Пользователи ({data.total})</h2>
        <button type="button" className={styles.primaryButton} onClick={() => setCreateOpen(true)}>
          <UserPlus size={16} aria-hidden="true" />
          Добавить профиль
        </button>
      </div>

      <form className={styles.toolbar} onSubmit={handleSearchSubmit}>
        <div className={styles.toolbarRow}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Поиск по имени, email или ID…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Поиск пользователей"
          />
          <select
            className={styles.filterSelect}
            value={roleFilter}
            aria-label="Фильтр по роли"
            onChange={(event) => {
              const value = event.target.value;
              setRoleFilter(value);
              void loadUsers({ role: value, page: 1 });
            }}
          >
            <option value="">Все роли</option>
            <option value="user">user</option>
            <option value="admin">admin</option>
          </select>
          <select
            className={styles.filterSelect}
            value={statusFilter}
            aria-label="Фильтр по статусу"
            onChange={(event) => {
              const value = event.target.value as 'all' | 'active' | 'frozen';
              setStatusFilter(value);
              void loadUsers({ status: value, page: 1 });
            }}
          >
            <option value="all">Все статусы</option>
            <option value="active">Активные</option>
            <option value="frozen">Замороженные</option>
          </select>
          <button type="submit" className={styles.ghostButton} disabled={loading}>
            Найти
          </button>
        </div>
      </form>

      {error && <p className={styles.errorText} role="alert">{error}</p>}

      {!data.users.length ? (
        <p className={styles.empty}>{loading ? 'Загрузка…' : 'Пользователи не найдены.'}</p>
      ) : (
        <div className={`${styles.list} ${styles.listGrid}`}>
          {data.users.map((item) => {
            const isSelf = item.id === currentAdminId;
            return (
              <article key={item.id} className={styles.card}>
                <div className={styles.cardTop}>
                  <div className={styles.cardTitleGroup}>
                    <strong className={styles.cardTitle}>
                      {item.name}{isSelf ? ' (вы)' : ''}
                    </strong>
                    <span className={styles.cardSub}>{item.email}</span>
                  </div>
                  <div className={styles.badges}>
                    <span className={styles.badge} data-tone={item.role === 'admin' ? 'violet' : 'primary'}>
                      {item.role}
                    </span>
                    <span className={styles.badge} data-tone={item.emailVerified ? 'green' : 'amber'}>
                      {item.emailVerified ? 'Email подтверждён' : 'Email не подтверждён'}
                    </span>
                    {item.frozenAt && (
                      <span className={styles.badge} data-tone="rose">Заморожен</span>
                    )}
                  </div>
                </div>

                {item.frozenAt && (
                  <p className={styles.freezeNotice}>
                    Заморожен {dateFmt.format(new Date(item.frozenAt))}
                    {item.frozenReason ? ` — ${item.frozenReason}` : ''}
                  </p>
                )}

                <div className={styles.metaRow}>
                  <span>Активных авто: <strong>{item.activeAutosCount}</strong></span>
                  <span>Всего владений: <strong>{item.totalOwnershipsCount}</strong></span>
                  <span>Сессий: <strong>{item.activeSessionsCount}</strong></span>
                  <span>Регистрация: {dateFmt.format(new Date(item.createdAt))}</span>
                </div>

                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.ghostButton}
                    onClick={() => setEditingUser(item)}
                  >
                    <Edit3 size={14} aria-hidden="true" />
                    Редактировать
                  </button>

                  {item.frozenAt ? (
                    <button
                      type="button"
                      className={styles.ghostButton}
                      disabled={unfreezingId === item.id}
                      onClick={() => void handleUnfreeze(item)}
                    >
                      <ShieldCheck size={14} aria-hidden="true" />
                      {unfreezingId === item.id ? 'Разморозка…' : 'Разморозить'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.warnButton}
                      disabled={isSelf}
                      onClick={() => setFreezingUser(item)}
                    >
                      <ShieldAlert size={14} aria-hidden="true" />
                      Заморозить
                    </button>
                  )}

                  <button
                    type="button"
                    className={styles.dangerButton}
                    disabled={isSelf}
                    onClick={() => setDeletingUser(item)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Удалить
                  </button>
                </div>
              </article>
            );
          })}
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
              onClick={() => void loadUsers({ page: data.page - 1 })}
            >
              Назад
            </button>
            <button
              type="button"
              className={styles.ghostButton}
              disabled={loading || data.page >= totalPages}
              onClick={() => void loadUsers({ page: data.page + 1 })}
            >
              Вперёд
            </button>
          </div>
        </div>
      )}

      <UserFormModal
        open={createOpen || Boolean(editingUser)}
        user={editingUser}
        currentAdminId={currentAdminId}
        onClose={() => {
          setCreateOpen(false);
          setEditingUser(null);
        }}
        onSaved={(message) => {
          void loadUsers();
          onDataChanged(message);
        }}
      />

      <FreezeUserModal
        user={freezingUser}
        onClose={() => setFreezingUser(null)}
        onFrozen={(message) => {
          void loadUsers();
          onDataChanged(message);
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingUser)}
        title="Удалить профиль пользователя"
        description={
          deletingUser
            ? `Будут безвозвратно удалены пользователь ${deletingUser.email}, все его автомобили (${deletingUser.totalOwnershipsCount} владений), записи журнала, заправки, расходы, отчёты, сессии и файлы в S3.`
            : ''
        }
        confirmToken={deletingUser?.email ?? ''}
        confirmLabel="Подтверждение"
        submitLabel="Удалить пользователя каскадно"
        onClose={() => setDeletingUser(null)}
        onConfirm={() => deletingUser ? handleDeleteConfirmed(deletingUser) : Promise.resolve()}
      />
    </section>
  );
}

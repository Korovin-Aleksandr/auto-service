'use client';

import clsx from 'clsx';
import {
  Activity, CarFront, ChevronRight, Database, LayoutDashboard, Users, X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import type {
  AdminAuditListResponse, AdminAutoListResponse, AdminStatsDto, AdminUserListResponse,
} from '@/entities/admin';
import type { CatalogItem, CatalogModel } from '@/entities/auto';
import type { AdminUserOption } from '@/features/admin';
import { CatalogForm } from '@/features/catalog';

import styles from './admin.module.css';
import { AuditSection } from './audit-section';
import { AutosSection } from './autos-section';
import { CatalogControls } from './catalog-controls';
import { UsersSection } from './users-section';

type AdminTab = 'overview' | 'users' | 'autos' | 'catalog' | 'audit';

type AdminPanelProps = {
  currentAdminId: string;
  today: string;
  initialStats: AdminStatsDto;
  initialUsers: AdminUserListResponse;
  userOptions: AdminUserOption[];
  initialAutos: AdminAutoListResponse;
  brands: CatalogItem[];
  models: CatalogModel[];
  initialAudit: AdminAuditListResponse;
};

export function AdminPanel({
  currentAdminId,
  today,
  initialStats,
  initialUsers,
  userOptions,
  initialAutos,
  brands,
  models,
  initialAudit,
}: AdminPanelProps) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [toast, setToast] = useState<{ message: string; warning?: boolean } | null>(null);
  const stats = initialStats;

  function handleDataChanged(message: string, warning = false) {
    setToast({ message, warning });
    setRefreshVersion((version) => version + 1);
    router.refresh();
  }

  return (
    <div className={styles.page} data-admin-fullwidth="true">
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <h1>Панель владельца</h1>
          <p>Управление профилями, автомобилями, периодами владения, справочником и аудит действий</p>
        </div>
      </section>

      <nav className={styles.tabBar} aria-label="Разделы админ-панели">
        <button
          type="button"
          className={styles.tabButton}
          data-active={tab === 'overview'}
          onClick={() => setTab('overview')}
        >
          <LayoutDashboard size={15} aria-hidden="true" />
          Обзор
        </button>
        <button
          type="button"
          className={styles.tabButton}
          data-active={tab === 'users'}
          onClick={() => setTab('users')}
        >
          <Users size={15} aria-hidden="true" />
          Пользователи
        </button>
        <button
          type="button"
          className={styles.tabButton}
          data-active={tab === 'autos'}
          onClick={() => setTab('autos')}
        >
          <CarFront size={15} aria-hidden="true" />
          Автомобили
        </button>
        <button
          type="button"
          className={styles.tabButton}
          data-active={tab === 'catalog'}
          onClick={() => setTab('catalog')}
        >
          <Database size={15} aria-hidden="true" />
          Справочник
        </button>
        <button
          type="button"
          className={styles.tabButton}
          data-active={tab === 'audit'}
          onClick={() => setTab('audit')}
        >
          <Activity size={15} aria-hidden="true" />
          Аудит
        </button>
      </nav>

      {toast && (
        <div className={clsx(styles.toast, toast.warning && styles.toastWarning)} role="status">
          <span>{toast.message}</span>
          <button
            type="button"
            className={styles.toastClose}
            aria-label="Скрыть уведомление"
            onClick={() => setToast(null)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {tab === 'overview' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>Сводка платформы</h2>
          </div>

          <div className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Пользователи</span>
              <strong className={styles.kpiValue}>{stats.usersTotal}</strong>
              <span className={styles.kpiSub}>
                Админов: {stats.adminsTotal} · Заморожено: {stats.usersFrozen}
              </span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Автомобили</span>
              <strong className={styles.kpiValue}>{stats.autosTotal}</strong>
              <span className={styles.kpiSub}>Активных владений: {stats.activeOwnershipsTotal}</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>События журнала</span>
              <strong className={styles.kpiValue}>{stats.eventsTotal}</strong>
              <span className={styles.kpiSub}>Отчётов по номеру: {stats.reportsTotal}</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Заправки</span>
              <strong className={styles.kpiValue}>{stats.fuelRecordsTotal}</strong>
              <span className={styles.kpiSub}>Топливный учёт</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Расходы</span>
              <strong className={styles.kpiValue}>{stats.expensesTotal}</strong>
              <span className={styles.kpiSub}>Все категории</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Справочник</span>
              <strong className={styles.kpiValue}>{brands.length}</strong>
              <span className={styles.kpiSub}>Моделей: {models.length}</span>
            </div>
          </div>

          <div className={styles.quickLinks}>
            <button type="button" className={styles.quickLinkCard} onClick={() => setTab('users')}>
              <span>Управление пользователями</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className={styles.quickLinkCard} onClick={() => setTab('autos')}>
              <span>Управление автомобилями</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className={styles.quickLinkCard} onClick={() => setTab('catalog')}>
              <span>Справочник марок и моделей</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className={styles.quickLinkCard} onClick={() => setTab('audit')}>
              <span>Журнал аудита действий</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {tab === 'users' && (
        <UsersSection
          initialData={initialUsers}
          currentAdminId={currentAdminId}
          onDataChanged={handleDataChanged}
        />
      )}

      {tab === 'autos' && (
        <AutosSection
          initialData={initialAutos}
          brands={brands}
          models={models}
          users={userOptions}
          today={today}
          onDataChanged={handleDataChanged}
        />
      )}

      {tab === 'catalog' && (
        <>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Добавить марку</h2>
            </div>
            <CatalogForm kind="brand" />
          </section>
          <CatalogControls brands={brands} models={models} />
        </>
      )}

      {tab === 'audit' && (
        <AuditSection initialData={initialAudit} refreshVersion={refreshVersion} />
      )}
    </div>
  );
}

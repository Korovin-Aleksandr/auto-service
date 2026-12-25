'use client';

import clsx from 'clsx';
import {
  CarFront, Download, Edit3, ExternalLink, FileText, Fuel, Gauge, Paperclip, Plus,
  Receipt, Trash2, Wrench, X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import type {
  AdminAttachmentDto, AdminAutoDetailDto, AdminAutoRecordsResponse, AdminDeleteResultDto,
  AdminEventDto, AdminExpenseDto, AdminFuelRecordDto, AdminMileageRecordDto, AdminOwnershipDto,
} from '@/entities/admin';
import { attachmentTypeNames } from '@/entities/attachment';
import type { CatalogItem, CatalogModel } from '@/entities/auto';
import { eventCategories, eventItemTypes, executionTypes } from '@/entities/auto-event';
import { expenseCategoryNames } from '@/entities/expense';
import { fuelTypeNames } from '@/entities/fuel';
import { mileageSources } from '@/entities/mileage';
import {
  ConfirmDeleteModal, EditAutoModal, EventFormModal, ExpenseFormModal, FuelFormModal,
  MileageFormModal, OwnershipFormModal, type AdminUserOption,
} from '@/features/admin';
import { fetchJson, RequestError, sendJson } from '@/shared/lib/json-request';
import { formatRubles } from '@/shared/lib/ruble-amount';

import styles from './admin.module.css';

type WorkspaceTab = 'overview' | 'events' | 'fuel' | 'expenses' | 'mileage' | 'attachments';

type AdminAutoWorkspaceProps = {
  initialAuto: AdminAutoDetailDto;
  initialRecords: AdminAutoRecordsResponse;
  brands: CatalogItem[];
  models: CatalogModel[];
  users: AdminUserOption[];
  today: string;
};

const dateTimeFmt = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  dateStyle: 'medium',
  timeStyle: 'short',
});

const expenseSourceLabels: Record<AdminExpenseDto['source'], string> = {
  manual: 'Ручной расход',
  event: 'Из события',
  fuel: 'Из заправки',
};

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function AdminAutoWorkspace({
  initialAuto,
  initialRecords,
  brands,
  models,
  users,
  today,
}: AdminAutoWorkspaceProps) {
  const router = useRouter();
  const [autoDetail, setAutoDetail] = useState<AdminAutoDetailDto>(initialAuto);
  const [records, setRecords] = useState<AdminAutoRecordsResponse>(initialRecords);
  const [selectedOwnershipId, setSelectedOwnershipId] = useState<string>('');
  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; warning?: boolean } | null>(null);

  const [editingAuto, setEditingAuto] = useState(false);
  const [deletingAuto, setDeletingAuto] = useState(false);

  const [addingOwnership, setAddingOwnership] = useState(false);
  const [editingOwnership, setEditingOwnership] = useState<AdminOwnershipDto | null>(null);
  const [deletingOwnership, setDeletingOwnership] = useState<AdminOwnershipDto | null>(null);

  const [addingEvent, setAddingEvent] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AdminEventDto | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<AdminEventDto | null>(null);

  const [addingFuel, setAddingFuel] = useState(false);
  const [editingFuel, setEditingFuel] = useState<AdminFuelRecordDto | null>(null);
  const [deletingFuel, setDeletingFuel] = useState<AdminFuelRecordDto | null>(null);

  const [addingExpense, setAddingExpense] = useState(false);
  const [editingExpense, setEditingExpense] = useState<AdminExpenseDto | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<AdminExpenseDto | null>(null);

  const [addingMileage, setAddingMileage] = useState(false);
  const [editingMileage, setEditingMileage] = useState<AdminMileageRecordDto | null>(null);
  const [deletingMileage, setDeletingMileage] = useState<AdminMileageRecordDto | null>(null);

  const [deletingAttachment, setDeletingAttachment] = useState<AdminAttachmentDto | null>(null);

  const activeOwnership = autoDetail.ownerships.find((o) => o.status === 'active') ?? autoDetail.ownerships[0];
  const defaultOwnershipId = selectedOwnershipId || activeOwnership?.id || '';
  const ownershipMap = new Map(autoDetail.ownerships.map((o) => [o.id, o]));

  async function reloadAll(nextOwnershipId = selectedOwnershipId) {
    setLoadingRecords(true);
    setError(null);
    try {
      const query = nextOwnershipId ? `?ownershipId=${encodeURIComponent(nextOwnershipId)}` : '';
      const [autoRes, recordsRes] = await Promise.all([
        fetchJson(`/api/admin/autos/${encodeURIComponent(autoDetail.id)}`) as Promise<{ auto: AdminAutoDetailDto }>,
        fetchJson(`/api/admin/autos/${encodeURIComponent(autoDetail.id)}/records${query}`) as Promise<AdminAutoRecordsResponse>,
      ]);
      setAutoDetail(autoRes.auto);
      setRecords(recordsRes);
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось обновить данные автомобиля.');
    } finally {
      setLoadingRecords(false);
    }
  }

  function handleSelectOwnership(ownershipId: string) {
    setSelectedOwnershipId(ownershipId);
    void reloadAll(ownershipId);
  }

  function notify(message: string, warning = false) {
    setToast({ message, warning });
    router.refresh();
  }

  async function handleDeleteAuto() {
    await sendJson(`/api/admin/autos/${encodeURIComponent(autoDetail.id)}`, 'DELETE');
    router.push('/admin');
    router.refresh();
  }

  async function handleDeleteOwnership(target: AdminOwnershipDto) {
    const result = await sendJson(
      `/api/admin/autos/${encodeURIComponent(autoDetail.id)}/ownerships/${encodeURIComponent(target.id)}`,
      'DELETE',
    ) as AdminDeleteResultDto;
    const nextFilter = selectedOwnershipId === target.id ? '' : selectedOwnershipId;
    if (selectedOwnershipId === target.id) setSelectedOwnershipId('');
    await reloadAll(nextFilter);
    notify(
      result.s3CleanupWarning
        ? `Период владения удалён. ${result.s3CleanupWarning}`
        : `Период владения (${target.licensePlate}) удалён (файлов S3: ${result.deletedS3Objects}).`,
      Boolean(result.s3CleanupWarning),
    );
  }

  async function handleDeleteEvent(target: AdminEventDto) {
    const result = await sendJson(
      `/api/admin/autos/${encodeURIComponent(autoDetail.id)}/events/${encodeURIComponent(target.id)}`,
      'DELETE',
    ) as AdminDeleteResultDto;
    await reloadAll();
    notify(
      result.s3CleanupWarning
        ? `Событие удалено. ${result.s3CleanupWarning}`
        : `Событие «${target.title}» удалено (файлов S3: ${result.deletedS3Objects}).`,
      Boolean(result.s3CleanupWarning),
    );
  }

  async function handleDeleteFuel(target: AdminFuelRecordDto) {
    const result = await sendJson(
      `/api/admin/autos/${encodeURIComponent(autoDetail.id)}/fuel/${encodeURIComponent(target.id)}`,
      'DELETE',
    ) as AdminDeleteResultDto;
    await reloadAll();
    notify(
      result.s3CleanupWarning
        ? `Заправка удалена. ${result.s3CleanupWarning}`
        : `Заправка (${target.liters} л) удалена (файлов S3: ${result.deletedS3Objects}).`,
      Boolean(result.s3CleanupWarning),
    );
  }

  async function handleDeleteExpense(target: AdminExpenseDto) {
    const result = await sendJson(
      `/api/admin/autos/${encodeURIComponent(autoDetail.id)}/expenses/${encodeURIComponent(target.id)}`,
      'DELETE',
    ) as AdminDeleteResultDto;
    await reloadAll();
    notify(
      result.s3CleanupWarning
        ? `Расход удалён. ${result.s3CleanupWarning}`
        : `Расход «${target.title}» удалён (файлов S3: ${result.deletedS3Objects}).`,
      Boolean(result.s3CleanupWarning),
    );
  }

  async function handleDeleteMileage(target: AdminMileageRecordDto) {
    await sendJson(
      `/api/admin/autos/${encodeURIComponent(autoDetail.id)}/mileage/${encodeURIComponent(target.id)}`,
      'DELETE',
    );
    await reloadAll();
    notify(`Показание пробега (${target.mileage.toLocaleString('ru-RU')} км) удалено.`);
  }

  async function handleDeleteAttachment(target: AdminAttachmentDto) {
    const result = await sendJson(
      `/api/admin/attachments/${encodeURIComponent(target.id)}`,
      'DELETE',
    ) as AdminDeleteResultDto;
    await reloadAll();
    notify(
      result.s3CleanupWarning
        ? `Файл удалён из БД. ${result.s3CleanupWarning}`
        : `Файл «${target.fileName}» удалён (файлов S3: ${result.deletedS3Objects}).`,
      Boolean(result.s3CleanupWarning),
    );
  }

  function periodLabel(ownershipId: string | null) {
    if (!ownershipId) return null;
    const period = ownershipMap.get(ownershipId);
    return period ? `${period.licensePlate} · ${period.ownerName}` : null;
  }

  const hasOwnerships = autoDetail.ownerships.length > 0;

  return (
    <div className={styles.page} data-admin-fullwidth="true">
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <h1>
            {autoDetail.brand} {autoDetail.model}
            {autoDetail.productionYear ? ` (${autoDetail.productionYear})` : ''}
          </h1>
          <p className={styles.mono}>
            VIN: {autoDetail.vin}
            {activeOwnership ? ` · ${activeOwnership.licensePlate} · ${activeOwnership.ownerEmail}` : ' · без активного владения'}
          </p>
        </div>
        <div className={styles.heroActions}>
          <button type="button" className={styles.heroGhostButton} onClick={() => setEditingAuto(true)}>
            <Edit3 size={15} aria-hidden="true" />
            Редактировать авто
          </button>
          <button type="button" className={styles.heroDangerButton} onClick={() => setDeletingAuto(true)}>
            <Trash2 size={15} aria-hidden="true" />
            Удалить авто
          </button>
        </div>
      </section>

      {autoDetail.ownerships.length > 0 && (
        <div className={styles.periodStrip} aria-label="Фильтр по периоду владения">
          <button
            type="button"
            className={styles.periodChip}
            data-active={selectedOwnershipId === ''}
            onClick={() => handleSelectOwnership('')}
          >
            Все периоды ({autoDetail.ownerships.length})
          </button>
          {autoDetail.ownerships.map((period) => (
            <button
              key={period.id}
              type="button"
              className={styles.periodChip}
              data-active={selectedOwnershipId === period.id}
              onClick={() => handleSelectOwnership(period.id)}
            >
              <span>{period.licensePlate}</span>
              <span>· {period.ownerName}</span>
              <span>({period.status === 'active' ? 'актив.' : period.endedAt})</span>
            </button>
          ))}
        </div>
      )}

      <nav className={styles.tabBar} aria-label="Разделы автомобиля">
        <button type="button" className={styles.tabButton} data-active={tab === 'overview'} onClick={() => setTab('overview')}>
          <CarFront size={15} aria-hidden="true" />
          ТТХ и владения ({autoDetail.ownerships.length})
        </button>
        <button type="button" className={styles.tabButton} data-active={tab === 'events'} onClick={() => setTab('events')}>
          <Wrench size={15} aria-hidden="true" />
          События ({records.events.length})
        </button>
        <button type="button" className={styles.tabButton} data-active={tab === 'fuel'} onClick={() => setTab('fuel')}>
          <Fuel size={15} aria-hidden="true" />
          Заправки ({records.fuelRecords.length})
        </button>
        <button type="button" className={styles.tabButton} data-active={tab === 'expenses'} onClick={() => setTab('expenses')}>
          <Receipt size={15} aria-hidden="true" />
          Расходы ({records.expenses.length})
        </button>
        <button type="button" className={styles.tabButton} data-active={tab === 'mileage'} onClick={() => setTab('mileage')}>
          <Gauge size={15} aria-hidden="true" />
          Пробег ({records.mileageRecords.length})
        </button>
        <button type="button" className={styles.tabButton} data-active={tab === 'attachments'} onClick={() => setTab('attachments')}>
          <Paperclip size={15} aria-hidden="true" />
          Файлы ({records.attachments.length})
        </button>
      </nav>

      {toast && (
        <div className={clsx(styles.toast, toast.warning && styles.toastWarning)} role="status">
          <span>{toast.message}</span>
          <button type="button" className={styles.toastClose} aria-label="Скрыть" onClick={() => setToast(null)}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {error && <p className={styles.errorText} role="alert">{error}</p>}

      {tab === 'overview' && (
        <>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Технические характеристики</h2>
              <button type="button" className={styles.ghostButton} onClick={() => setEditingAuto(true)}>
                <Edit3 size={14} aria-hidden="true" />
                Изменить характеристики
              </button>
            </div>
            <div className={styles.specGrid}>
              <div className={styles.specItem}>
                <span className={styles.specLabel}>VIN</span>
                <span className={`${styles.specValue} ${styles.mono}`}>{autoDetail.vin}</span>
              </div>
              <div className={styles.specItem}>
                <span className={styles.specLabel}>Марка и модель</span>
                <span className={styles.specValue}>{autoDetail.brand} {autoDetail.model}</span>
              </div>
              <div className={styles.specItem}>
                <span className={styles.specLabel}>Год / поколение</span>
                <span className={styles.specValue}>
                  {autoDetail.productionYear ?? '—'}{autoDetail.generation ? ` · ${autoDetail.generation}` : ''}
                </span>
              </div>
              <div className={styles.specItem}>
                <span className={styles.specLabel}>Топливо / объём / мощность</span>
                <span className={styles.specValue}>
                  {autoDetail.fuelType === 'diesel' ? 'Дизель' : 'Бензин'}
                  {autoDetail.engineVolume ? ` · ${autoDetail.engineVolume} л` : ''}
                  {autoDetail.horsepower ? ` · ${autoDetail.horsepower} л.с.` : ''}
                </span>
              </div>
              <div className={styles.specItem}>
                <span className={styles.specLabel}>Код двигателя / КПП</span>
                <span className={styles.specValue}>
                  {autoDetail.engineCode ?? '—'} / {autoDetail.transmission ?? '—'}
                </span>
              </div>
              <div className={styles.specItem}>
                <span className={styles.specLabel}>Привод / кузов / цвет</span>
                <span className={styles.specValue}>
                  {[autoDetail.driveType, autoDetail.bodyType, autoDetail.color].filter(Boolean).join(' · ') || '—'}
                </span>
              </div>
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Периоды владения ({autoDetail.ownerships.length})</h2>
              <button type="button" className={styles.primaryButton} onClick={() => setAddingOwnership(true)}>
                <Plus size={15} aria-hidden="true" />
                Добавить период
              </button>
            </div>

            {!autoDetail.ownerships.length ? (
              <p className={styles.empty}>У автомобиля пока нет периодов владения.</p>
            ) : (
              <div className={`${styles.list} ${styles.listGrid}`}>
                {autoDetail.ownerships.map((period) => (
                  <article key={period.id} className={styles.card}>
                    <div className={styles.cardTop}>
                      <div className={styles.cardTitleGroup}>
                        <strong className={styles.cardTitle}>{period.ownerName} ({period.ownerEmail})</strong>
                        <span className={styles.cardSub}>
                          с {period.startedAt}{period.endedAt ? ` по ${period.endedAt}` : ' — по н.в.'}
                          {period.nickname ? ` · «${period.nickname}»` : ''}
                        </span>
                      </div>
                      <div className={styles.badges}>
                        <span className={styles.plateBadge}>{period.licensePlate}</span>
                        <span className={styles.badge} data-tone={period.status === 'active' ? 'green' : 'amber'}>
                          {period.status === 'active' ? 'Активное' : 'Архив'}
                        </span>
                        {period.isPrimary && <span className={styles.badge} data-tone="primary">Основное</span>}
                        {period.ratingEnabled && <span className={styles.badge} data-tone="violet">В рейтинге</span>}
                      </div>
                    </div>

                    <div className={styles.metaRow}>
                      <span>Покупка: {period.purchaseMileage !== null ? `${period.purchaseMileage.toLocaleString('ru-RU')} км` : '—'}
                        {period.purchasePrice !== null ? ` · ${formatRubles(period.purchasePrice)}` : ''}
                      </span>
                      {period.status === 'ended' && (
                        <span>Продажа: {period.saleMileage !== null ? `${period.saleMileage.toLocaleString('ru-RU')} км` : '—'}
                          {period.salePrice !== null ? ` · ${formatRubles(period.salePrice)}` : ''}
                        </span>
                      )}
                    </div>

                    <div className={styles.metaRow}>
                      <span>Событий: <strong>{period.eventsCount}</strong></span>
                      <span>Заправок: <strong>{period.fuelRecordsCount}</strong></span>
                      <span>Расходов: <strong>{period.expensesCount}</strong></span>
                      <span>Пробег: <strong>{period.mileageRecordsCount}</strong></span>
                      <span>Файлов: <strong>{period.attachmentsCount}</strong></span>
                      {period.coauthorsCount > 0 && <span>Соавторов: <strong>{period.coauthorsCount}</strong></span>}
                    </div>

                    <div className={styles.cardActions}>
                      <button type="button" className={styles.ghostButton} onClick={() => setEditingOwnership(period)}>
                        <Edit3 size={14} aria-hidden="true" />
                        Редактировать период
                      </button>
                      <button type="button" className={styles.dangerButton} onClick={() => setDeletingOwnership(period)}>
                        <Trash2 size={14} aria-hidden="true" />
                        Удалить период
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {tab === 'events' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>События бортжурнала ({records.events.length})</h2>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={!hasOwnerships}
              onClick={() => setAddingEvent(true)}
            >
              <Plus size={15} aria-hidden="true" />
              Добавить событие
            </button>
          </div>

          {!records.events.length ? (
            <p className={styles.empty}>{loadingRecords ? 'Загрузка…' : 'Событий нет.'}</p>
          ) : (
            <div className={`${styles.list} ${styles.listGrid}`}>
              {records.events.map((item) => (
                <article key={item.id} className={styles.card}>
                  <div className={styles.cardTop}>
                    <div className={styles.cardTitleGroup}>
                      <strong className={styles.cardTitle}>{item.title}</strong>
                      <span className={styles.cardSub}>
                        {item.eventDate} · Автор: {item.authorName}
                        {periodLabel(item.ownershipId) ? ` · ${periodLabel(item.ownershipId)}` : ''}
                      </span>
                    </div>
                    <div className={styles.badges}>
                      <span className={styles.badge} data-tone="primary">{eventCategories[item.categoryId]}</span>
                      {item.workCost !== null && (
                        <span className={styles.badge} data-tone="green">{formatRubles(item.workCost)}</span>
                      )}
                    </div>
                  </div>

                  {item.description && <p className={styles.cardSub}>{item.description}</p>}

                  <div className={styles.metaRow}>
                    <span>Пробег: <strong>{item.mileage !== null ? `${item.mileage.toLocaleString('ru-RU')} км` : '—'}</strong></span>
                    <span>Выполнение: {executionTypes[item.executionType]}</span>
                    {item.serviceCenterName && <span>СТО: {item.serviceCenterName}</span>}
                    {item.attachmentsCount > 0 && <span>Файлов: <strong>{item.attachmentsCount}</strong></span>}
                  </div>

                  {item.items.length > 0 && (
                    <div className={styles.itemTags}>
                      {item.items.map((pos) => (
                        <span key={pos.itemId} className={styles.itemTag}>
                          {eventItemTypes[pos.type]}: {pos.name}
                          {pos.partNumber ? ` (${pos.partNumber})` : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className={styles.cardActions}>
                    <button type="button" className={styles.ghostButton} onClick={() => setEditingEvent(item)}>
                      <Edit3 size={14} aria-hidden="true" />
                      Редактировать
                    </button>
                    <button type="button" className={styles.dangerButton} onClick={() => setDeletingEvent(item)}>
                      <Trash2 size={14} aria-hidden="true" />
                      Удалить
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'fuel' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>Заправки ({records.fuelRecords.length})</h2>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={!hasOwnerships}
              onClick={() => setAddingFuel(true)}
            >
              <Plus size={15} aria-hidden="true" />
              Добавить заправку
            </button>
          </div>

          {!records.fuelRecords.length ? (
            <p className={styles.empty}>{loadingRecords ? 'Загрузка…' : 'Заправок нет.'}</p>
          ) : (
            <div className={`${styles.list} ${styles.listGrid}`}>
              {records.fuelRecords.map((item) => (
                <article key={item.id} className={styles.card}>
                  <div className={styles.cardTop}>
                    <div className={styles.cardTitleGroup}>
                      <strong className={styles.cardTitle}>
                        {item.liters.replace(/\.?0+$/, '')} л · {fuelTypeNames[item.fuelType]}
                      </strong>
                      <span className={styles.cardSub}>
                        {dateTimeFmt.format(new Date(item.refueledAt))} МСК · {item.authorName}
                        {periodLabel(item.ownershipId) ? ` · ${periodLabel(item.ownershipId)}` : ''}
                      </span>
                    </div>
                    <div className={styles.badges}>
                      <span className={styles.badge} data-tone="green">{formatRubles(item.totalAmount)}</span>
                      {item.consumptionPer100Km !== null && (
                        <span className={styles.badge} data-tone="primary">
                          ~{item.consumptionPer100Km.toFixed(1)} л/100 км
                        </span>
                      )}
                    </div>
                  </div>

                  <div className={styles.metaRow}>
                    <span>Цена/л: <strong>{formatRubles(item.pricePerLiter)}</strong></span>
                    <span>Дистанция: <strong>{item.distanceKm ? `${item.distanceKm.replace(/\.?0+$/, '')} км` : '—'}</strong></span>
                    <span>Одометр: <strong>{item.odometer !== null ? `${item.odometer.toLocaleString('ru-RU')} км` : '—'}</strong></span>
                    {item.gasStation && <span>АЗС: {item.gasStation}</span>}
                  </div>

                  {item.description && <p className={styles.cardSub}>{item.description}</p>}

                  <div className={styles.cardActions}>
                    <button type="button" className={styles.ghostButton} onClick={() => setEditingFuel(item)}>
                      <Edit3 size={14} aria-hidden="true" />
                      Редактировать
                    </button>
                    <button type="button" className={styles.dangerButton} onClick={() => setDeletingFuel(item)}>
                      <Trash2 size={14} aria-hidden="true" />
                      Удалить
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'expenses' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>Расходы ({records.expenses.length})</h2>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={!hasOwnerships}
              onClick={() => setAddingExpense(true)}
            >
              <Plus size={15} aria-hidden="true" />
              Добавить ручной расход
            </button>
          </div>

          {!records.expenses.length ? (
            <p className={styles.empty}>{loadingRecords ? 'Загрузка…' : 'Расходов нет.'}</p>
          ) : (
            <div className={`${styles.list} ${styles.listGrid}`}>
              {records.expenses.map((item) => (
                <article key={item.id} className={styles.card}>
                  <div className={styles.cardTop}>
                    <div className={styles.cardTitleGroup}>
                      <strong className={styles.cardTitle}>{item.title}</strong>
                      <span className={styles.cardSub}>
                        {item.expenseDate} · {item.authorName}
                        {periodLabel(item.ownershipId) ? ` · ${periodLabel(item.ownershipId)}` : ''}
                      </span>
                    </div>
                    <div className={styles.badges}>
                      <span className={styles.badge} data-tone="green">{formatRubles(item.amount)}</span>
                      <span className={styles.badge} data-tone="primary">{expenseCategoryNames[item.categoryId]}</span>
                      <span className={styles.badge} data-tone={item.source === 'manual' ? 'violet' : 'amber'}>
                        {expenseSourceLabels[item.source]}
                      </span>
                    </div>
                  </div>

                  {item.description && <p className={styles.cardSub}>{item.description}</p>}

                  <div className={styles.cardActions}>
                    {item.source === 'manual' ? (
                      <>
                        <button type="button" className={styles.ghostButton} onClick={() => setEditingExpense(item)}>
                          <Edit3 size={14} aria-hidden="true" />
                          Редактировать
                        </button>
                        <button type="button" className={styles.dangerButton} onClick={() => setDeletingExpense(item)}>
                          <Trash2 size={14} aria-hidden="true" />
                          Удалить
                        </button>
                      </>
                    ) : (
                      <span className={styles.mutedNote}>
                        Редактируется через вкладку «{item.source === 'event' ? 'События' : 'Заправки'}».
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'mileage' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>История пробега ({records.mileageRecords.length})</h2>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={!hasOwnerships}
              onClick={() => setAddingMileage(true)}
            >
              <Plus size={15} aria-hidden="true" />
              Добавить пробег
            </button>
          </div>

          {!records.mileageRecords.length ? (
            <p className={styles.empty}>{loadingRecords ? 'Загрузка…' : 'Показаний пробега нет.'}</p>
          ) : (
            <div className={`${styles.list} ${styles.listGrid}`}>
              {records.mileageRecords.map((item) => (
                <article key={item.id} className={styles.card}>
                  <div className={styles.cardTop}>
                    <div className={styles.cardTitleGroup}>
                      <strong className={styles.cardTitle}>{item.mileage.toLocaleString('ru-RU')} км</strong>
                      <span className={styles.cardSub}>
                        {item.recordedAt} · {item.authorName}
                        {periodLabel(item.ownershipId) ? ` · ${periodLabel(item.ownershipId)}` : ''}
                      </span>
                    </div>
                    <div className={styles.badges}>
                      <span className={styles.badge} data-tone={item.source === 'manual' ? 'primary' : 'amber'}>
                        {mileageSources[item.source]}
                      </span>
                    </div>
                  </div>

                  {item.note && <p className={styles.cardSub}>{item.note}</p>}

                  <div className={styles.cardActions}>
                    {item.source === 'manual' ? (
                      <>
                        <button type="button" className={styles.ghostButton} onClick={() => setEditingMileage(item)}>
                          <Edit3 size={14} aria-hidden="true" />
                          Редактировать
                        </button>
                        <button type="button" className={styles.dangerButton} onClick={() => setDeletingMileage(item)}>
                          <Trash2 size={14} aria-hidden="true" />
                          Удалить
                        </button>
                      </>
                    ) : (
                      <span className={styles.mutedNote}>
                        Связано с источником ({mileageSources[item.source]}).
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'attachments' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>Файлы и фотографии ({records.attachments.length})</h2>
          </div>

          {!records.attachments.length ? (
            <p className={styles.empty}>{loadingRecords ? 'Загрузка…' : 'Прикреплённых файлов нет.'}</p>
          ) : (
            <div className={styles.attachmentGrid}>
              {records.attachments.map((file) => {
                const fileHref = `/api/admin/attachments/${encodeURIComponent(file.id)}`;
                const thumbHref = `${fileHref}?variant=thumbnail`;
                const isImage = file.mimeType.startsWith('image/');
                return (
                  <article key={file.id} className={styles.attachmentCard}>
                    {isImage ? (
                      // eslint-disable-next-line @next/next/no-img-element -- приватный файл с авторизованной отдачей
                      <img
                        src={file.hasThumbnail ? thumbHref : fileHref}
                        alt={file.fileName}
                        className={styles.attachmentThumb}
                        loading="lazy"
                      />
                    ) : (
                      <div className={styles.attachmentPlaceholder}>
                        <FileText size={32} aria-hidden="true" />
                      </div>
                    )}

                    <div className={styles.cardTitleGroup}>
                      <strong className={styles.cardTitle}>{file.fileName}</strong>
                      <span className={styles.cardSub}>
                        {attachmentTypeNames[file.type]} · {formatFileSize(file.size)}
                      </span>
                      <span className={styles.auditMeta}>
                        Загрузил: {file.uploaderName}
                        {periodLabel(file.ownershipId) ? ` · ${periodLabel(file.ownershipId)}` : ''}
                      </span>
                    </div>

                    <div className={styles.cardActions}>
                      <a
                        className={styles.ghostButton}
                        href={fileHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        Открыть
                      </a>
                      <a className={styles.ghostButton} href={`${fileHref}?download=1`}>
                        <Download size={14} aria-hidden="true" />
                        Скачать
                      </a>
                      <button
                        type="button"
                        className={styles.dangerButton}
                        onClick={() => setDeletingAttachment(file)}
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
        </section>
      )}

      <EditAutoModal
        auto={editingAuto ? autoDetail : null}
        brands={brands}
        models={models}
        onClose={() => setEditingAuto(false)}
        onSaved={(updated, message) => {
          setAutoDetail(updated);
          notify(message);
        }}
      />

      <OwnershipFormModal
        open={addingOwnership || Boolean(editingOwnership)}
        autoId={autoDetail.id}
        ownership={editingOwnership}
        users={users}
        today={today}
        onClose={() => {
          setAddingOwnership(false);
          setEditingOwnership(null);
        }}
        onSaved={(updated, message) => {
          setAutoDetail(updated);
          void reloadAll();
          notify(message);
        }}
      />

      <EventFormModal
        open={addingEvent || Boolean(editingEvent)}
        autoId={autoDetail.id}
        ownerships={autoDetail.ownerships}
        defaultOwnershipId={defaultOwnershipId}
        event={editingEvent}
        today={today}
        onClose={() => {
          setAddingEvent(false);
          setEditingEvent(null);
        }}
        onSaved={(message) => {
          void reloadAll();
          notify(message);
        }}
      />

      <FuelFormModal
        open={addingFuel || Boolean(editingFuel)}
        autoId={autoDetail.id}
        autoFuelType={autoDetail.fuelType}
        ownerships={autoDetail.ownerships}
        defaultOwnershipId={defaultOwnershipId}
        record={editingFuel}
        today={today}
        onClose={() => {
          setAddingFuel(false);
          setEditingFuel(null);
        }}
        onSaved={(message) => {
          void reloadAll();
          notify(message);
        }}
      />

      <ExpenseFormModal
        open={addingExpense || Boolean(editingExpense)}
        autoId={autoDetail.id}
        ownerships={autoDetail.ownerships}
        defaultOwnershipId={defaultOwnershipId}
        expense={editingExpense}
        today={today}
        onClose={() => {
          setAddingExpense(false);
          setEditingExpense(null);
        }}
        onSaved={(message) => {
          void reloadAll();
          notify(message);
        }}
      />

      <MileageFormModal
        open={addingMileage || Boolean(editingMileage)}
        autoId={autoDetail.id}
        ownerships={autoDetail.ownerships}
        defaultOwnershipId={defaultOwnershipId}
        record={editingMileage}
        today={today}
        onClose={() => {
          setAddingMileage(false);
          setEditingMileage(null);
        }}
        onSaved={(message) => {
          void reloadAll();
          notify(message);
        }}
      />

      <ConfirmDeleteModal
        open={deletingAuto}
        title="Удалить автомобиль каскадно"
        description={`Будут безвозвратно удалены ${autoDetail.brand} ${autoDetail.model} (${autoDetail.vin}), все периоды владения (${autoDetail.ownerships.length}), все записи, отчёты (${autoDetail.reportsCount}) и файлы в S3.`}
        confirmToken={autoDetail.vin}
        confirmLabel="Подтверждение"
        submitLabel="Удалить автомобиль"
        onClose={() => setDeletingAuto(false)}
        onConfirm={handleDeleteAuto}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingOwnership)}
        title="Удалить период владения"
        description={
          deletingOwnership
            ? `Будут удалены период ${deletingOwnership.ownerEmail} (${deletingOwnership.licensePlate}) и все связанные с ним события, заправки, расходы, пробеги и файлы в S3.`
            : ''
        }
        confirmToken={deletingOwnership?.licensePlate ?? ''}
        confirmLabel="Подтверждение"
        submitLabel="Удалить период"
        onClose={() => setDeletingOwnership(null)}
        onConfirm={() => deletingOwnership ? handleDeleteOwnership(deletingOwnership) : Promise.resolve()}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingEvent)}
        title="Удалить событие"
        description={
          deletingEvent
            ? `Событие «${deletingEvent.title}» (${deletingEvent.eventDate}), его позиции, связанный расход, пробег и прикреплённые файлы в S3 будут удалены.`
            : ''
        }
        confirmToken="УДАЛИТЬ"
        confirmLabel="Подтверждение"
        submitLabel="Удалить событие"
        onClose={() => setDeletingEvent(null)}
        onConfirm={() => deletingEvent ? handleDeleteEvent(deletingEvent) : Promise.resolve()}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingFuel)}
        title="Удалить заправку"
        description={
          deletingFuel
            ? `Заправка (${deletingFuel.liters.replace(/\.?0+$/, '')} л, ${formatRubles(deletingFuel.totalAmount)}), связанный расход, пробег и прикреплённые файлы будут удалены.`
            : ''
        }
        confirmToken="УДАЛИТЬ"
        confirmLabel="Подтверждение"
        submitLabel="Удалить заправку"
        onClose={() => setDeletingFuel(null)}
        onConfirm={() => deletingFuel ? handleDeleteFuel(deletingFuel) : Promise.resolve()}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingExpense)}
        title="Удалить расход"
        description={
          deletingExpense
            ? `Ручной расход «${deletingExpense.title}» (${formatRubles(deletingExpense.amount)}) и его вложения будут удалены.`
            : ''
        }
        confirmToken="УДАЛИТЬ"
        confirmLabel="Подтверждение"
        submitLabel="Удалить расход"
        onClose={() => setDeletingExpense(null)}
        onConfirm={() => deletingExpense ? handleDeleteExpense(deletingExpense) : Promise.resolve()}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingMileage)}
        title="Удалить показание пробега"
        description={
          deletingMileage
            ? `Ручное показание пробега ${deletingMileage.mileage.toLocaleString('ru-RU')} км от ${deletingMileage.recordedAt} будет удалено.`
            : ''
        }
        confirmToken="УДАЛИТЬ"
        confirmLabel="Подтверждение"
        submitLabel="Удалить пробег"
        onClose={() => setDeletingMileage(null)}
        onConfirm={() => deletingMileage ? handleDeleteMileage(deletingMileage) : Promise.resolve()}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingAttachment)}
        title="Удалить файл"
        description={
          deletingAttachment
            ? `Файл «${deletingAttachment.fileName}» будет удалён из базы данных и из S3-хранилища.`
            : ''
        }
        confirmToken="УДАЛИТЬ"
        confirmLabel="Подтверждение"
        submitLabel="Удалить файл"
        onClose={() => setDeletingAttachment(null)}
        onConfirm={() => deletingAttachment ? handleDeleteAttachment(deletingAttachment) : Promise.resolve()}
      />
    </div>
  );
}

import { formatDuration, intervalToDuration, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import {
  CalendarDays, CarFront, ChevronLeft, ChevronRight, Coins, Fuel, Gauge, Info, Pencil, Plus, Trophy, Wrench,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import type { CatalogItem, CatalogModel, OwnedAuto } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { mileageSources, mileageUrl } from '@/entities/mileage';
import { AutoForms, PrimaryButton } from '@/features/auto';
import { formatRubles } from '@/shared/lib/ruble-amount';

import styles from './garage.module.css';

const number = new Intl.NumberFormat('ru-RU');
const date = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeZone: 'Europe/Moscow' });

function formatCalendarDate(value: string) {
  return date.format(new Date(value + 'T12:00:00Z'));
}

function title(item: OwnedAuto) {
  return item.brand + ' ' + item.model;
}

function ownershipLink(item: OwnedAuto) {
  return '/garage/' + item.id + '?ownershipId=' + item.ownershipId;
}

function settingsLink(item: OwnedAuto) {
  return `/garage/${item.id}/settings?ownershipId=${item.ownershipId}`;
}

function mileage(item: OwnedAuto) {
  const reading = item.currentMileage?.mileage ?? null;
  if (reading === null) return 'Недостаточно данных';
  return number.format(reading) + ' км';
}

function mileageSource(item: OwnedAuto) {
  return item.currentMileage ? mileageSources[item.currentMileage.source] : 'Пробег';
}

function AutoCover({ item, detailed = false }: { item: OwnedAuto; detailed?: boolean }) {
  return <div className={styles.cover}>
    <CarFront className={styles.carMark} size={86} strokeWidth={1.1} aria-hidden="true" />
    <span className={item.status === 'active' ? styles.activeBadge : styles.archiveBadge}>
      {item.status === 'ended' ? 'В архиве' : item.isPrimary ? 'Основной' : 'Активный'}
    </span>
    {detailed && <Link className={styles.coverAction} href={settingsLink(item)}
      aria-label={item.status === 'active' ? 'Редактировать автомобиль' : 'Данные автомобиля'}
      title={item.status === 'active' ? 'Редактировать автомобиль' : 'Данные автомобиля'}>
      {item.status === 'active' ? <Pencil size={20} aria-hidden="true" /> : <Info size={20} aria-hidden="true" />}
    </Link>}
    {detailed && <div className={styles.coverTitle}>
      <h1>{item.nickname || title(item)}</h1>
      {item.nickname && <p>{title(item)}</p>}
      <p className={styles.vin}>VIN {item.vin}</p>
    </div>}
  </div>;
}

function AutoCard({ item }: { item: OwnedAuto }) {
  return <Link href={ownershipLink(item)} className={styles.card} data-archived={item.status === 'ended' || undefined}>
    <AutoCover item={item} />
    <div className={styles.cardBody}>
      <div className={styles.cardTitle}>
        <h3>{item.nickname || title(item)}</h3>
        <ChevronRight size={20} aria-hidden="true" />
      </div>
      {item.nickname && <p>{title(item)}</p>}
      <p className={styles.vin}>VIN {item.vin}</p>
      <div className={styles.reading}><Gauge size={18} aria-hidden="true" />
        <span><strong>{mileage(item)}</strong><small>{mileageSource(item)}</small></span>
      </div>
    </div>
  </Link>;
}

export function GarageScreen({ items }: { items: OwnedAuto[] }) {
  const active = items.filter((item) => item.status === 'active');
  const archive = items.filter((item) => item.status === 'ended');
  return <div className={styles.page}>
    <div className={styles.heading}>
      <Link href="/garage/new" className={styles.primary}><Plus size={19} aria-hidden="true" />Добавить автомобиль</Link>
    </div>
    {active.length ? <section className={styles.cards} aria-label="Активные автомобили">
      {active.map((item) => <AutoCard key={item.ownershipId} item={item} />)}
    </section> : <section className={styles.empty}>
      <CarFront size={34} aria-hidden="true" />
      <h2>{archive.length ? 'Нет активных автомобилей' : 'Гараж пока пуст'}</h2>
      <p>Добавьте автомобиль по VIN, чтобы сохранить сведения о владении.</p>
    </section>}
    {!!archive.length && <section className={styles.archive}>
      <h2>Архив</h2>
      <div className={styles.cards}>{archive.map((item) => <AutoCard key={item.ownershipId} item={item} />)}</div>
    </section>}
  </div>;
}

function BackLink({ href, children }: { href: string; children: string }) {
  return <Link className={styles.back} href={href}><ChevronLeft size={18} aria-hidden="true" />{children}</Link>;
}

function ownershipDuration(startedAt: string, lastDay: string) {
  const duration = intervalToDuration({ start: parseISO(startedAt), end: parseISO(lastDay) });
  return formatDuration(duration, { locale: ru, format: ['years', 'months'] })
    || formatDuration(duration, { locale: ru, format: ['days'] })
    || 'Менее дня';
}

type MetricProps = {
  label: string;
  value: string;
  icon: LucideIcon;
  tone?: 'green' | 'orange';
  href?: string;
};

function AutoMetric({ label, value, icon: Icon, tone, href }: MetricProps) {
  const content = <>
    <span className={styles.metricIcon} data-tone={tone}><Icon size={20} aria-hidden="true" /></span>
    <div><strong>{value}</strong><small>{label}</small></div>
  </>;
  return href ? <Link className={styles.metric} href={href}>{content}</Link>
    : <div className={styles.metric}>{content}</div>;
}

const unavailableActions = [
  { label: 'Заправка', icon: Fuel, tone: 'green' },
  { label: 'Расход', icon: Coins, tone: 'orange' },
  { label: 'Пробег', icon: Gauge, tone: 'purple' },
] as const;

type AutoScreenProps = {
  item: OwnedAuto;
  today: string;
  monthlyExpenses: bigint | null;
};

export function AutoScreen({ item, today, monthlyExpenses }: AutoScreenProps) {
  return <div className={styles.page}>
    <div className={styles.card} data-archived={item.status === 'ended' || undefined}>
      <AutoCover item={item} detailed />
    </div>
    <section className={styles.metrics} aria-label="Показатели автомобиля">
      <AutoMetric label="Пробег" value={mileage(item)} icon={Gauge} href={mileageUrl(item.id, item.ownershipId)} />
      <AutoMetric label="Владение" value={ownershipDuration(item.startedAt, item.endedAt ?? today)} icon={CalendarDays} />
      <AutoMetric label="Средний расход" value="Недостаточно данных" icon={Fuel} tone="green" />
      <AutoMetric label="Расходы за месяц"
        value={monthlyExpenses === null ? 'Недостаточно данных' : formatRubles(monthlyExpenses)}
        icon={Coins} tone="orange" />
    </section>
    <section className={`${styles.panel} ${styles.achievementsPanel}`}>
      <h2 className={styles.achievements}><Trophy size={21} aria-hidden="true" />Мои ачивки</h2>
    </section>
    {item.status === 'active' && <section className={styles.quickActions}>
      <h2>Быстрые действия</h2>
      <div className={styles.quickActionRow}>
        <Link href={eventUrl(item.id, item.ownershipId, '/new')} className={styles.quickAction}
          aria-label="Добавить событие">
          <span><Wrench size={22} aria-hidden="true" /></span>Событие
        </Link>
        {unavailableActions.map(({ label, icon: Icon, tone }) => (
          <button key={label} type="button" className={styles.quickAction} disabled>
            <span data-tone={tone}><Icon size={22} aria-hidden="true" /></span>{label}
          </button>
        ))}
      </div>
    </section>}
  </div>;
}

export function ArchivedAutoDetails({ item }: { item: OwnedAuto }) {
  const specs = [
    ['Марка и модель', title(item)], ['VIN', item.vin], ['Поколение', item.generation], ['Год выпуска', item.productionYear],
    ['Код двигателя', item.engineCode], ['Объём двигателя', item.engineVolume ? item.engineVolume + ' л' : null],
    ['Мощность', item.horsepower ? item.horsepower + ' л. с.' : null], ['Топливо', item.fuelType],
    ['Коробка передач', item.transmission], ['Привод', item.driveType], ['Кузов', item.bodyType], ['Цвет', item.color],
  ];
  return <div className={styles.page}>
    <BackLink href={ownershipLink(item)}>К автомобилю</BackLink>
    <h1>Данные автомобиля</h1>
    <section className={styles.panel}>
      <h2>Характеристики</h2>
      <dl className={styles.specs}>{specs.map(([label, value]) => value === null ? null : <div key={label}>
        <dt>{label}</dt><dd>{value}</dd>
      </div>)}</dl>
    </section>
    <section className={styles.panel}>
      <h2>Владение</h2>
      <dl className={styles.specs}>
        <div><dt>Начало</dt><dd>{formatCalendarDate(item.startedAt)}</dd></div>
        {item.endedAt && <div><dt>Завершение</dt><dd>{formatCalendarDate(item.endedAt)}</dd></div>}
        {item.purchaseMileage !== null && <div><dt>Пробег при покупке</dt><dd>{number.format(item.purchaseMileage)} км</dd></div>}
        {item.saleMileage !== null && <div><dt>Пробег при завершении</dt><dd>{number.format(item.saleMileage)} км</dd></div>}
        {item.purchasePrice !== null && <div><dt>Цена покупки</dt><dd>{formatRubles(item.purchasePrice)}</dd></div>}
        {item.salePrice !== null && <div><dt>Цена продажи</dt><dd>{formatRubles(item.salePrice)}</dd></div>}
      </dl>
      {item.description && <p className={styles.description}>{item.description}</p>}
    </section>
  </div>;
}

type AutoEditorProps = {
  item?: OwnedAuto;
  brands: CatalogItem[];
  models: CatalogModel[];
  today: string;
  supportEmail?: string;
};

export function AutoEditor({ item, brands, models, today, supportEmail }: AutoEditorProps) {
  return <div className={styles.page}>
    <BackLink href={item ? ownershipLink(item) : '/garage'}>{item ? 'К автомобилю' : 'Мой гараж'}</BackLink>
    <div className={styles.editorHeading}>
      <h1>{item ? 'Настройки автомобиля' : 'Добавить автомобиль'}</h1>
      {item && !item.isPrimary && <PrimaryButton id={item.id} />}
    </div>
    <AutoForms key={item?.ownershipId} {...{ item, brands, models, today, supportEmail }} />
  </div>;
}

export function GarageNotFound() {
  return <section className={styles.panel}>
    <h1>Автомобиль не найден</h1>
    <BackLink href="/garage">Мой гараж</BackLink>
  </section>;
}

import { formatDuration, intervalToDuration, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import {
  CalendarDays, CarFront, ChevronLeft, ChevronRight, Coins, Ellipsis, Fuel, Gauge, Plus, Trophy, Wrench,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { attachmentThumbnailUrl, attachmentUrl } from '@/entities/attachment';
import { autoUrl, type CatalogItem, type CatalogModel, type GarageAuto, type OwnedAuto } from '@/entities/auto';
import { autoFuelTypeNames, formatFuelConsumption, profileFuelType } from '@/entities/fuel';
import type { AchievementScope, GamificationCollectionDto, GamificationSummaryDto } from '@/entities/gamification';
import { AutoForms, CopyVin, PrimaryButton } from '@/features/auto';
import { GamificationCollection } from '@/features/gamification';
import { formatCalendarDate } from '@/shared/lib/calendar-date';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { ScreenHeader } from '@/shared/ui/screen-header';

import { AutoEditorForm } from './auto-editor-form';
import styles from './garage.module.css';

const number = new Intl.NumberFormat('ru-RU');
const engineVolume = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1 });

function title(item: OwnedAuto) {
  return item.brand + ' ' + item.model;
}

function ownershipLink(item: OwnedAuto) {
  return autoUrl(item.id, item.ownershipId);
}

function settingsLink(item: OwnedAuto) {
  return autoUrl(item.id, item.ownershipId, '/settings');
}

function mileage(item: OwnedAuto) {
  return item.currentMileage ? number.format(item.currentMileage.mileage) + ' км' : '—';
}

function fuelLabel(value: string | null) {
  const id = profileFuelType(value);
  return id ? autoFuelTypeNames[id] : value;
}

function AutoSpecs({ item }: { item: OwnedAuto }) {
  const specs = [
    item.productionYear,
    item.engineVolume ? engineVolume.format(Number(item.engineVolume)) + ' л' : null,
    fuelLabel(item.fuelType),
    item.transmission,
  ].filter(Boolean);
  return specs.length > 0 && <p className={styles.specLine}>{specs.join(' · ')}</p>;
}

function AutoCover({ item, detailed = false }: { item: OwnedAuto; detailed?: boolean }) {
  return <div className={styles.cover} data-detailed={detailed || undefined}>
    {item.coverImageId
      // eslint-disable-next-line @next/next/no-img-element -- приватный файл с авторизованной отдачей
      ? <img src={detailed
          ? attachmentUrl(item.id, item.coverImageId, item.ownershipId)
          : attachmentThumbnailUrl(item.id, item.coverImageId, item.ownershipId)}
        alt="" loading={detailed ? 'eager' : 'lazy'} decoding="async"
        fetchPriority={detailed ? 'high' : undefined} className={styles.coverImage} />
      : <Image src="/auto-cover.webp" alt="" fill preload={detailed} sizes={detailed ? '(max-width: 752px) 100vw, 720px'
        : '(max-width: 640px) 100vw, 360px'} className={styles.coverImage} />}
    {detailed ? <div className={styles.coverTitle}>
      <h2>{item.nickname || title(item)}</h2>
      {item.nickname && <p>{title(item)}</p>}
      <div className={styles.vin}>{item.licensePlate} · VIN: {item.vin} <CopyVin key={item.vin} vin={item.vin} /></div>
      <AutoSpecs item={item} />
    </div> : <span className={item.status === 'active' ? styles.activeBadge : styles.archiveBadge}>
      {item.status === 'ended' ? 'В архиве' : item.isPrimary ? 'Основной' : 'Активный'}
    </span>}
  </div>;
}

function AutoCard({ item }: { item: GarageAuto }) {
  return <article className={styles.card} data-archived={item.status === 'ended' || undefined}>
    <Link href={ownershipLink(item)} className={styles.cardLink}>
      <AutoCover item={item} />
      <div className={styles.cardBody}>
        <div className={styles.cardTitle}>
          <h3>{item.nickname || title(item)}</h3>
          <ChevronRight size={20} aria-hidden="true" />
        </div>
        {item.nickname && <p>{title(item)}</p>}
        <p className={styles.vin}>{item.licensePlate} · VIN: {item.vin}</p>
        <AutoSpecs item={item} />
        <dl className={styles.readings}>
          <div><Gauge size={17} aria-hidden="true" /><dt>Пробег</dt><dd>{mileage(item)}</dd></div>
          <div><Wrench size={17} aria-hidden="true" /><dt>События</dt><dd>{number.format(item.eventCount)}</dd></div>
          <div><Coins size={17} aria-hidden="true" /><dt>Расходы</dt><dd>{formatRubles(BigInt(item.totalExpenses))}</dd></div>
        </dl>
      </div>
    </Link>
    <Link className={styles.coverAction} href={settingsLink(item)}
      aria-label={`Настройки автомобиля ${item.nickname || title(item)}`}>
      <Ellipsis size={20} aria-hidden="true" />
    </Link>
  </article>;
}

export function GarageScreen({ items }: { items: GarageAuto[] }) {
  const active = items.filter((item) => item.status === 'active');
  const archive = items.filter((item) => item.status === 'ended');
  return <div className={styles.page}>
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
    <div className={styles.heading}>
      <Link href="/garage/new" className={styles.primary}><Plus size={19} aria-hidden="true" />Добавить автомобиль</Link>
    </div>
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
};

function AutoMetric({ label, value, icon: Icon, tone }: MetricProps) {
  return <div className={styles.metric}>
    <span className={styles.metricIcon} data-tone={tone}><Icon size={20} aria-hidden="true" /></span>
    <div><strong>{value}</strong><small>{label}</small></div>
  </div>;
}

type AutoScreenProps = {
  item: OwnedAuto;
  today: string;
  /** Whole kopecks as a decimal integer string. */
  monthlyExpenses: string | null;
  averageFuelConsumption: number | null;
  gamification: GamificationSummaryDto;
};

export function AutoScreen({ item, today, monthlyExpenses, averageFuelConsumption, gamification }: AutoScreenProps) {
  const { level, unlockedCount, totalCount, nextUp } = gamification;
  return <>
    <ScreenHeader title={item.nickname || title(item)} backHref="/garage?list=1" action={
      <Link className={styles.settingsAction} href={settingsLink(item)} aria-label="Настройки автомобиля">
        <Ellipsis size={23} aria-hidden="true" />
      </Link>
    } />
    <div className={`${styles.page} ${styles.overview}`}>
      <div className={styles.card} data-archived={item.status === 'ended' || undefined}>
        <AutoCover item={item} detailed />
      </div>
      <section className={styles.metrics} aria-label="Показатели автомобиля">
        <AutoMetric label="Пробег" value={mileage(item)} icon={Gauge} />
        <AutoMetric label="Владение" value={ownershipDuration(item.startedAt, item.endedAt ?? today)} icon={CalendarDays} />
        <AutoMetric label="Расчётный средний расход"
          value={averageFuelConsumption === null ? '—' : formatFuelConsumption(averageFuelConsumption)}
          icon={Fuel} tone="green" />
        <AutoMetric label="Расходы за месяц"
          value={monthlyExpenses === null ? '—' : formatRubles(BigInt(monthlyExpenses))} icon={Coins} tone="orange" />
      </section>
      <Link className={`${styles.panel} ${styles.achievementsCard}`}
        href={autoUrl(item.id, item.ownershipId, '/achievements')}>
        <div className={styles.achievementsTop}>
          <span className={styles.achievements}>
            <Trophy size={21} aria-hidden="true" />
            <span>Мои достижения</span>
          </span>
          <span className={styles.levelPill}>
            {level.level} LVL · {level.title}
          </span>
          <ChevronRight size={19} aria-hidden="true" />
        </div>
        <div className={styles.xpRow}>
          <div className={styles.xpMeta}>
            <span>{number.format(level.totalXp)} XP · получено {unlockedCount} из {totalCount}</span>
            <span>{number.format(level.progressXp)} / {number.format(level.requiredForNext)} XP</span>
          </div>
          <div className={styles.xpTrack} aria-hidden="true">
            <div className={styles.xpFill} style={{ width: `${level.progressPercent}%` }} />
          </div>
        </div>
        {nextUp && (
          <p className={styles.nextAchievement}>
            Ближайшее: <strong>{nextUp.title}</strong> ({number.format(nextUp.currentValue)}/{number.format(nextUp.targetValue)} {nextUp.unitLabel})
          </p>
        )}
      </Link>
    </div>
  </>;
}

type AchievementsScreenProps = {
  item: OwnedAuto;
  collection: GamificationCollectionDto;
  initialTab?: AchievementScope;
};

export function AchievementsScreen({ item, collection, initialTab }: AchievementsScreenProps) {
  return <>
    <ScreenHeader title="Достижения" backHref={ownershipLink(item)} />
    <GamificationCollection
      collection={collection}
      autoLabel={item.nickname || title(item)}
      initialTab={initialTab}
    />
  </>;
}

export function ArchivedAutoDetails({ item }: { item: OwnedAuto }) {
  const specs = [
    ['Марка и модель', title(item)], ['Гос. номер', item.licensePlate], ['VIN', item.vin], ['Поколение', item.generation], ['Год выпуска', item.productionYear],
    ['Код двигателя', item.engineCode], ['Объём двигателя', item.engineVolume ? item.engineVolume + ' л' : null],
    ['Мощность', item.horsepower ? item.horsepower + ' л. с.' : null], ['Топливо', fuelLabel(item.fuelType)],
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
    <BackLink href={item ? ownershipLink(item) : '/garage?list=1'}>{item ? 'К автомобилю' : 'Мой гараж'}</BackLink>
    <div className={styles.editorHeading}>
      <h1>{item ? 'Настройки автомобиля' : 'Добавить автомобиль'}</h1>
      {item && !item.isPrimary && <PrimaryButton id={item.id} />}
    </div>
    {item
      ? <AutoEditorForm item={item} brands={brands} models={models} today={today} supportEmail={supportEmail} />
      : <AutoForms brands={brands} models={models} today={today} supportEmail={supportEmail} />}
  </div>;
}

export function GarageNotFound() {
  return <section className={styles.panel}>
    <h1>Автомобиль не найден</h1>
    <BackLink href="/garage?list=1">Мой гараж</BackLink>
  </section>;
}

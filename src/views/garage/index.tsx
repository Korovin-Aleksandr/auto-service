import { CalendarDays, CarFront, ChevronLeft, ChevronRight, Gauge, Plus, Trophy } from 'lucide-react';
import Link from 'next/link';

import type { CatalogItem, CatalogModel } from '@/entities/auto';
import type { OwnedAuto } from '@/server/garage/autos';

import { AutoForms, PrimaryButton } from './forms';
import styles from './garage.module.css';

const number = new Intl.NumberFormat('ru-RU');
const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });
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

function mileage(item: OwnedAuto) {
  const reading = item.saleMileage ?? item.purchaseMileage;
  if (reading === null) return 'Недостаточно данных';
  return number.format(reading) + ' км';
}

function mileageSource(item: OwnedAuto) {
  if (item.saleMileage !== null) return 'Пробег на дату завершения';
  if (item.purchaseMileage !== null) return 'Пробег при покупке';
  return 'Пробег';
}

function AutoCover({ item, detailed = false }: { item: OwnedAuto; detailed?: boolean }) {
  return <div className={styles.cover}>
    <CarFront className={styles.carMark} size={86} strokeWidth={1.1} aria-hidden="true" />
    <span className={item.status === 'active' ? styles.activeBadge : styles.archiveBadge}>
      {item.status === 'ended' ? 'В архиве' : item.isPrimary ? 'Основной' : 'Активный'}
    </span>
    {detailed && <div className={styles.coverTitle}>
      <h1>{item.nickname || title(item)}</h1>
      {item.nickname && <p>{title(item)}</p>}
      <p className={styles.vin}>VIN {item.vin}</p>
    </div>}
  </div>;
}

function AutoCard({ item }: { item: OwnedAuto }) {
  const specs = [item.productionYear, item.fuelType, item.transmission].filter(Boolean).join(' · ');
  return <Link href={ownershipLink(item)} className={styles.card} data-archived={item.status === 'ended' || undefined}>
    <AutoCover item={item} />
    <div className={styles.cardBody}>
      <div className={styles.cardTitle}>
        <h3>{item.nickname || title(item)}</h3>
        <ChevronRight size={20} aria-hidden="true" />
      </div>
      {item.nickname && <p>{title(item)}</p>}
      <p className={styles.vin}>VIN {item.vin}</p>
      {specs && <p className={styles.muted}>{specs}</p>}
      <div className={styles.reading}><Gauge size={18} aria-hidden="true" />
        <span><strong>{mileage(item)}</strong><small>{mileageSource(item)}</small></span>
      </div>
      {item.endedAt && <p className={styles.muted}>Владение завершено {formatCalendarDate(item.endedAt)}</p>}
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

export function AutoScreen({ item, periods }: { item: OwnedAuto; periods: OwnedAuto[] }) {
  const specs = [
    ['Марка и модель', title(item)], ['Поколение', item.generation], ['Год выпуска', item.productionYear],
    ['Код двигателя', item.engineCode], ['Объём двигателя', item.engineVolume ? item.engineVolume + ' л' : null],
    ['Мощность', item.horsepower ? item.horsepower + ' л. с.' : null], ['Топливо', item.fuelType],
    ['Коробка передач', item.transmission], ['Привод', item.driveType], ['Кузов', item.bodyType], ['Цвет', item.color],
  ];
  return <div className={styles.page}>
    <BackLink href="/garage">Мой гараж</BackLink>
    <div className={styles.card} data-archived={item.status === 'ended' || undefined}>
      <AutoCover item={item} detailed />
    </div>
    {item.status === 'active' && <div className={styles.actions}>
      <Link className={styles.secondary} href={'/garage/' + item.id + '/settings'}>Редактировать</Link>
      {!item.isPrimary && <PrimaryButton id={item.id} />}
    </div>}
    <div className={styles.metrics}>
      <div className={styles.metric}><Gauge size={21} aria-hidden="true" /><div>
        <strong>{mileage(item)}</strong><small>{mileageSource(item)}</small>
      </div></div>
      <div className={styles.metric}><CalendarDays size={21} aria-hidden="true" /><div>
        <strong>{formatCalendarDate(item.startedAt)}</strong><small>Начало владения</small>
      </div></div>
    </div>
    <section className={styles.panel}>
      <h2 className={styles.achievements}><Trophy size={21} aria-hidden="true" />Мои очивки</h2>
      <p className={styles.muted}>Достижения пока недоступны.</p>
    </section>
    <section className={styles.panel}>
      <h2>Характеристики</h2>
      <dl className={styles.specs}>{specs.map(([label, value]) => value === null ? null : <div key={label}>
        <dt>{label}</dt><dd>{value}</dd>
      </div>)}</dl>
    </section>
    <section className={styles.panel}>
      <h2>Владение</h2>
      <p className={styles.muted}>Сведения внесены пользователем и не подтверждены независимо.</p>
      <dl className={styles.specs}>
        {item.endedAt && <div><dt>Завершение</dt><dd>{formatCalendarDate(item.endedAt)}</dd></div>}
        {item.purchaseMileage !== null && <div><dt>Пробег при покупке</dt><dd>{number.format(item.purchaseMileage)} км</dd></div>}
        {item.purchasePrice !== null && <div><dt>Цена покупки</dt><dd>{rubles.format(item.purchasePrice / 100)}</dd></div>}
        {item.salePrice !== null && <div><dt>Цена продажи</dt><dd>{rubles.format(item.salePrice / 100)}</dd></div>}
      </dl>
      {item.description && <p className={styles.description}>{item.description}</p>}
      {periods.length > 1 && <ul className={styles.periods}>
        {periods.map((period) => <li key={period.ownershipId}>
          <Link href={ownershipLink(period)} aria-current={period.ownershipId === item.ownershipId ? 'page' : undefined}>
            {formatCalendarDate(period.startedAt)} — {period.endedAt ? formatCalendarDate(period.endedAt) : 'сейчас'}
          </Link>
        </li>)}
      </ul>}
    </section>
  </div>;
}

export function AutoEditor({ item, brands, models, today, supportEmail }: {
  item?: OwnedAuto;
  brands: CatalogItem[];
  models: CatalogModel[];
  today: string;
  supportEmail?: string;
}) {
  return <div className={styles.page}>
    <BackLink href={item ? ownershipLink(item) : '/garage'}>{item ? 'К автомобилю' : 'Мой гараж'}</BackLink>
    <h1>{item ? 'Настройки автомобиля' : 'Добавить автомобиль'}</h1>
    <AutoForms key={item?.ownershipId} {...{ item, brands, models, today, supportEmail }} />
  </div>;
}

export function GarageNotFound() {
  return <section className={styles.panel}>
    <h1>Автомобиль не найден</h1>
    <BackLink href="/garage">Мой гараж</BackLink>
  </section>;
}

export { CatalogManager, ProfileScreen } from './account';

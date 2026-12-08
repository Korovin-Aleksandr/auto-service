import { Pencil } from 'lucide-react';
import Link from 'next/link';

import { statisticsUrl } from '@/entities/analytics';
import { autoUrl, type OwnedAuto } from '@/entities/auto';
import { formatFuelConsumption, fuelTypeNames, fuelUrl, profileFuelType, type FuelRecordDto } from '@/entities/fuel';
import { FuelForm, RemoveFuel } from '@/features/fuel';
import { formatMoscowTimestamp } from '@/shared/lib/calendar-date';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { HistoryAuto } from '@/widgets/history-navigation';

import styles from './fuel.module.css';

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const liters = (value: string) => number.format(Number(value)) + ' л';
const distance = (value: number) => number.format(value) + ' км';

export const fuelResults = ['added', 'updated'] as const;
type FuelResult = typeof fuelResults[number];
const resultMessages: Record<FuelResult, string> = {
  added: 'Заправка сохранена.', updated: 'Заправка обновлена.',
};

type FuelDetailsProps = {
  auto: OwnedAuto;
  record: FuelRecordDto;
  returnTo?: string;
  result?: FuelResult;
};

export function FuelDetails({ auto, record, returnTo, result }: FuelDetailsProps) {
  const calculation = record.calculation;
  return <div className={styles.screen}>
    <div className={styles.toolbar}>
      <HistoryAuto auto={auto} periods={[]} href={fuelUrl} />
      {auto.status === 'active' && <Link className={styles.primary}
        href={fuelUrl(auto.id, auto.ownershipId, { returnTo, recordId: record.id, edit: record.id })}>
        <Pencil size={17} aria-hidden="true" /> Редактировать
      </Link>}
    </div>
    {result && <p className={styles.success} role="status">{resultMessages[result]}</p>}
    <section className={styles.panel}>
      <h2>Заправка · {fuelTypeNames[record.fuelType]}</h2>
      <p className={styles.muted}><time dateTime={record.refueledAt}>{formatMoscowTimestamp(record.refueledAt)}</time></p>
      <dl className={styles.details}>
        <div><dt>Оплачено</dt><dd>{formatRubles(record.refuelingCost)}</dd></div>
        <div><dt>Количество</dt><dd>{liters(record.liters)}</dd></div>
        <div><dt>Цена за литр</dt><dd>{formatRubles(record.pricePerLiter)}</dd></div>
        {record.odometer !== null && <div><dt>Одометр</dt><dd>{distance(record.odometer)}</dd></div>}
        <div><dt>Пройденное расстояние</dt><dd>{record.distanceKm === null ? '—' : distance(Number(record.distanceKm))}</dd></div>
        <div><dt>Расчётный расход</dt><dd>{calculation ? formatFuelConsumption(calculation.estimatedConsumptionPer100Km) : 'Не рассчитан'}</dd></div>
        {calculation && <>
          <div><dt>Стоимость 1 км</dt><dd>{formatRubles(calculation.estimatedCostPerKm)}</dd></div>
          <div><dt>Стоимость 100 км</dt><dd>{formatRubles(calculation.estimatedCostPer100Km)}</dd></div>
        </>}
        {record.gasStation && <div><dt>АЗС</dt><dd>{record.gasStation}</dd></div>}
      </dl>
      {!calculation && <p className={styles.muted}>Для расчёта расхода нужно пройденное расстояние.</p>}
      {record.description && <p className={styles.description}>{record.description}</p>}
      <Link className={styles.textLink} href={statisticsUrl(auto.id, auto.ownershipId, { tab: 'expenses', period: 'all', category: 'fuel' })}>Расходы на топливо</Link>
    </section>
  </div>;
}

type FuelEditorProps = {
  auto: OwnedAuto;
  statistics: string;
  returnTo?: string;
  today: string;
  initialTime: string;
  record?: FuelRecordDto;
};

export function FuelEditor({ auto, statistics, returnTo, today, initialTime, record }: FuelEditorProps) {
  const base = `/api/autos/${auto.id}/fuel`;
  const query = `?ownershipId=${auto.ownershipId}`;
  const fuelType = record ? profileFuelType(record.fuelType) : profileFuelType(auto.fuelType);
  if (!fuelType) return <section className={styles.panel}>
    <p>Укажите топливо в характеристиках автомобиля, чтобы добавить заправку.</p>
    <Link className={styles.primary} href={autoUrl(auto.id, auto.ownershipId, '/settings')}>Открыть настройки автомобиля</Link>
  </section>;
  const detailUrl = fuelUrl(auto.id, auto.ownershipId, { returnTo: returnTo ?? statistics, result: record ? 'updated' : 'added' });
  return <div className={styles.screen}>
    <HistoryAuto auto={auto} periods={[]} href={fuelUrl} />
    <FuelForm key={record ? `${record.id}:${record.version}` : auto.ownershipId} historyApi={base + query}
      detailUrl={detailUrl} showGasolineGrades={fuelType === 'gasoline'} {...{ today, initialTime, record }} />
    {record && <RemoveFuel apiUrl={`${base}/${record.id}${query}`}
      returnUrl={returnTo ?? statistics} version={record.version} hasOdometer={record.odometer !== null} />}
  </div>;
}

'use client';

import { AlertTriangle, ChevronDown, ChevronUp, Gauge } from 'lucide-react';
import { useState } from 'react';

import { mileageSources } from '@/entities/mileage';
import type { ReportMileagePointDto } from '@/entities/report';
import { formatCalendarDate } from '@/shared/lib/calendar-date';

import styles from './public-report.module.css';

const numberFormat = new Intl.NumberFormat('ru-RU');
const INITIAL_VISIBLE_POINTS = 12;

type ReportMileageHistoryProps = {
  points: ReportMileagePointDto[];
  latestMileage: number | null;
  latestMileageDate: string | null;
  hasMileageAnomaly: boolean;
};

function MileageChart({ points }: { points: ReportMileagePointDto[] }) {
  if (points.length < 2) return null;

  const width = 560;
  const height = 160;
  const padX = 20;
  const padY = 18;
  const values = points.map((p) => p.mileage);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = Math.max(1, maxVal - minVal);

  const coords = points.map((point, index) => {
    const x = padX + (index / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((point.mileage - minVal) / range) * (height - padY * 2);
    return { x, y, point };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${padX},${height - padY} ${polyline} ${(width - padX).toFixed(1)},${height - padY}`;

  return (
    <div className={styles.chartWrap}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={styles.chartSvg}
        role="img"
        aria-label="График изменения зафиксированного пробега"
      >
        <polygon points={area} className={styles.chartArea} />
        <polyline points={polyline} className={styles.chartLine} />
        {coords.map((c) => (
          <circle
            key={c.point.id}
            cx={c.x}
            cy={c.y}
            r={c.point.lowerThanPrevious ? 5 : 3.5}
            className={c.point.lowerThanPrevious ? styles.chartDotWarn : styles.chartDot}
          >
            <title>
              {formatCalendarDate(c.point.recordedAt)}: {numberFormat.format(c.point.mileage)} км
            </title>
          </circle>
        ))}
      </svg>
      <div className={styles.chartAxis}>
        <span>{formatCalendarDate(points[0].recordedAt)} · {numberFormat.format(points[0].mileage)} км</span>
        <span>
          {formatCalendarDate(points[points.length - 1].recordedAt)} ·{' '}
          {numberFormat.format(points[points.length - 1].mileage)} км
        </span>
      </div>
    </div>
  );
}

export function ReportMileageHistory({
  points,
  latestMileage,
  latestMileageDate,
  hasMileageAnomaly,
}: ReportMileageHistoryProps) {
  const [expanded, setExpanded] = useState(false);
  const reversedPoints = [...points].reverse();
  const hasMore = reversedPoints.length > INITIAL_VISIBLE_POINTS;

  return (
    <section className={styles.sectionCard} aria-label="Пробег автомобиля">
      <div className={styles.sectionHead}>
        <div>
          <h2>
            <Gauge size={18} aria-hidden="true" />
            История пробега
          </h2>
          <p className={styles.sectionSub}>
            {latestMileage !== null
              ? `Последний зафиксированный пробег: ${numberFormat.format(latestMileage)} км (${latestMileageDate ? formatCalendarDate(latestMileageDate) : '—'})`
              : 'Показания пробега в журнале не указаны.'}
          </p>
        </div>
        {points.length > 0 && (
          <span className={styles.countPill}>{points.length} запис.</span>
        )}
      </div>

      {hasMileageAnomaly && (
        <div className={styles.warnBox}>
          <AlertTriangle size={17} aria-hidden="true" />
          <p>
            <strong>Обратите внимание (BR-04):</strong> в истории пробега зафиксировано значение ниже предыдущего. Все записи сохранены без изменений.
          </p>
        </div>
      )}

      <MileageChart points={points} />

      {reversedPoints.length > 0 && (
        <>
          <ol className={styles.mileageList}>
            {reversedPoints.map((point, index) => (
              <li
                key={point.id}
                className={styles.mileageRow}
                data-anomaly={point.lowerThanPrevious || undefined}
                data-collapsed={(!expanded && index >= INITIAL_VISIBLE_POINTS) || undefined}
              >
                <span className={styles.mileageDate}>{formatCalendarDate(point.recordedAt)}</span>
                <span className={styles.mileageSource}>{mileageSources[point.source]}</span>
                <strong className={styles.mileageValue}>
                  {numberFormat.format(point.mileage)} км
                  {point.lowerThanPrevious && (
                    <span className={styles.anomalyTag}>Снижение</span>
                  )}
                </strong>
              </li>
            ))}
          </ol>

          {hasMore && (
            <button
              type="button"
              className={`${styles.expandBtn} ${styles.noPrint}`}
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? (
                <>
                  <ChevronUp size={16} aria-hidden="true" />
                  Свернуть до последних {INITIAL_VISIBLE_POINTS}
                </>
              ) : (
                <>
                  <ChevronDown size={16} aria-hidden="true" />
                  Показать все {reversedPoints.length} записей пробега
                </>
              )}
            </button>
          )}
        </>
      )}
    </section>
  );
}

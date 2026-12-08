import styles from './statistics.module.css';

const shortMonth = new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' });
const shortWithYear = new Intl.DateTimeFormat('ru-RU', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const longMonth = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const axisNumber = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 2 });

const left = 44;
const right = 350;
const top = 14;
const bottom = 102;

type ChartPoint = { month: string; value: number; label: string };
type MonthlyChartProps = {
  title: string;
  type: 'line' | 'bars';
  points: ChartPoint[];
  range: { from: string; to: string } | null;
  empty: string;
  total?: string;
};

function monthIndex(value: string) {
  return Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1;
}

function monthDate(index: number) {
  const year = String(Math.floor(index / 12)).padStart(4, '0');
  const month = String(index % 12 + 1).padStart(2, '0');
  return new Date(`${year}-${month}-01T12:00:00Z`);
}

function getScale(points: ChartPoint[], type: MonthlyChartProps['type']) {
  let min = Infinity;
  let max = 0;
  for (const { value } of points) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const span = type === 'bars' ? max : max - min;
  const rawStep = Math.max(span, 0.1) / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const order = rawStep / magnitude;
  const step = (order <= 1 ? 1 : order <= 2 ? 2 : order <= 5 ? 5 : 10) * magnitude;
  const low = type === 'bars' ? 0 : Math.max(0, Math.floor(min / step) - 1);
  const high = Math.max(low + 2, Math.ceil(max / step) + (type === 'line' ? 1 : 0));
  const ticks = Array.from({ length: high - low + 1 }, (_, index) => (low + index) * step);
  const y = (value: number) => bottom - (value / step - low) / (high - low) * (bottom - top);
  return { ticks, y };
}

function ChartPlot({ title, type, points, range }: Pick<MonthlyChartProps, 'title' | 'type' | 'points'> & {
  range: NonNullable<MonthlyChartProps['range']>;
}) {
  const first = monthIndex(range.from);
  const last = monthIndex(range.to);
  const monthCount = last - first + 1;
  const slot = (right - left) / monthCount;
  const x = (month: number) => left + (month - first + 0.5) * slot;
  const { ticks, y } = getScale(points, type);
  const barWidth = Math.max(1, Math.min(42, slot * 0.56));
  const labelCount = Math.min(monthCount, monthCount > 300 ? 4 : 6);
  const labelMonths = Array.from({ length: labelCount }, (_, index) =>
    first + Math.round(index * (monthCount - 1) / Math.max(1, labelCount - 1)));
  const axisMonth = Math.floor(first / 12) === Math.floor(last / 12) ? shortMonth : shortWithYear;
  const coordinates = points.map(({ month, value }) => `${x(monthIndex(month))},${y(value)}`).join(' ');

  return <>
    <svg viewBox="0 0 360 128" className={styles.chart} role="img" aria-label={title}>
      {ticks.map((value) => <g key={value}>
        <line x1={left} x2={right} y1={y(value)} y2={y(value)} className={styles.gridLine} />
        <text x={left - 7} y={y(value) + 3} textAnchor="end">{axisNumber.format(value)}</text>
      </g>)}
      {type === 'line' && points.length > 1 && <polyline points={coordinates} className={styles.line} />}
      {points.map(({ month, value, label }, index) => {
        const monthNumber = monthIndex(month);
        const pointTitle = <title>{longMonth.format(monthDate(monthNumber)) + ' · ' + label}</title>;
        const pointX = x(monthNumber);
        const pointY = y(value);
        return type === 'bars'
          ? <rect key={month} className={styles.bar} data-latest={index === points.length - 1 || undefined}
            x={pointX - barWidth / 2} y={value === 0 ? bottom - 1 : pointY} width={barWidth}
            height={Math.max(1, bottom - pointY)} rx={2}>{pointTitle}</rect>
          : <circle key={month} className={styles.point} cx={pointX} cy={pointY} r={3.5}>{pointTitle}</circle>;
      })}
      {labelMonths.map((month) => <text key={month} x={x(month)} y={122} textAnchor="middle">
        {axisMonth.format(monthDate(month)).replace(/ г\.$/, '').replace('.', '')}
      </text>)}
    </svg>
    <details className={styles.chartValues}>
      <summary>Значения по месяцам</summary>
      <dl>
        {points.map(({ month, label }) => <div key={month}>
          <dt>{longMonth.format(monthDate(monthIndex(month)))}</dt><dd>{label}</dd>
        </div>)}
      </dl>
    </details>
  </>;
}

export function MonthlyChart({ title, type, points, range, empty, total }: MonthlyChartProps) {
  return <section className={styles.panel}>
    <div className={styles.heading}>
      <h2>{title}</h2>
      {total && <strong className={styles.chartTotal}>{total}</strong>}
    </div>
    {range && points.length ? <ChartPlot {...{ title, type, points, range }} /> : <p className={styles.muted}>{empty}</p>}
  </section>;
}

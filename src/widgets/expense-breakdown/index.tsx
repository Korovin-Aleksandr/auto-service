import type { ExpenseCategoryTotalDto } from '@/entities/analytics';
import { expenseCategoryIds, expenseCategoryNames } from '@/entities/expense';
import { formatRubles } from '@/shared/lib/ruble-amount';

import styles from './expense-breakdown.module.css';

const colors = [
  '#1d9e59', '#1768e6', '#8054db', '#e88a20', '#516be6', '#25a8bf', '#da627d', '#a97ee5',
  '#b340a0', '#5a88a9', '#1d9a8b', '#64b555', '#bd7820', '#d85355', '#8ca0bc',
];

export function ExpenseBreakdown({ categories, totalAmount }: { categories: ExpenseCategoryTotalDto[]; totalAmount: string }) {
  const total = BigInt(totalAmount);
  const shares = categories.map(({ categoryId, amount }) => ({ categoryId, amount: BigInt(amount) }))
    .sort((left, right) => left.amount === right.amount ? 0 : left.amount > right.amount ? -1 : 1);
  const hundred = BigInt(100);
  const basisPoints = BigInt(10_000);
  let cumulative = BigInt(0);
  const segments = [];
  for (const { categoryId, amount } of shares) {
    const color = colors[expenseCategoryIds.indexOf(categoryId)];
    const start = total > 0 ? Number((cumulative * basisPoints) / total) / 100 : 0;
    cumulative += amount;
    const end = total > 0 ? Number((cumulative * basisPoints) / total) / 100 : 0;
    const share = total > 0 ? (amount * hundred + total / BigInt(2)) / total : BigInt(0);
    segments.push({ categoryId, amount, color, start, end, share });
  }
  const stops = segments.filter(({ start, end }) => end > start)
    .map(({ color, start, end }) => `${color} ${start}% ${end}%`);

  return <section className={styles.breakdown} aria-labelledby="expense-breakdown-title">
    <h2 id="expense-breakdown-title">Расходы по категориям</h2>
    <div className={styles.chart}>
      <div className={styles.donut} style={stops.length ? { backgroundImage: `conic-gradient(${stops.join(', ')})` } : undefined}>
        <div className={styles.donutCenter}><strong>{formatRubles(total)}</strong><small>Итого</small></div>
      </div>
      {segments.length ? <ul className={styles.legend}>
        {segments.map(({ categoryId, amount, color, share }) => <li key={categoryId}>
          <span className={styles.legendName}>
            <span className={styles.dot} style={{ backgroundColor: color }} aria-hidden="true" />
            {expenseCategoryNames[categoryId]}
          </span>
          <strong>{formatRubles(amount)}</strong>
          <small>{share.toString()}%</small>
        </li>)}
      </ul> : <p className={styles.empty}>Нет расходов за выбранный период.</p>}
    </div>
  </section>;
}

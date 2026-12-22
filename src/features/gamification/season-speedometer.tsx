import { seasonScoreColor } from '@/entities/gamification';

type SeasonSpeedometerProps = {
  score: number;
  size?: 'sm' | 'lg';
  className?: string;
};

export function SeasonSpeedometer({ score, size = 'lg', className }: SeasonSpeedometerProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const color = seasonScoreColor(clamped);
  const r = size === 'sm' ? 32 : 60;
  const cx = size === 'sm' ? 42 : 78;
  const cy = size === 'sm' ? 42 : 72;
  const sw = size === 'sm' ? 7 : 11;
  const halfCirc = Math.PI * r;
  const offset = halfCirc * (1 - clamped / 100);
  const w = size === 'sm' ? 84 : 156;
  const h = size === 'sm' ? 52 : 90;

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className={className}
      role="img"
      aria-label={`Сезонный рейтинг: ${clamped} из 100`}
      style={{ display: 'block', overflow: 'visible', flexShrink: 0 }}
    >
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.14"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke={color}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeDasharray={halfCirc.toFixed(1)}
        strokeDashoffset={offset.toFixed(1)}
      />
      <text
        x={cx}
        y={size === 'sm' ? cy - 2 : cy - 8}
        textAnchor="middle"
        fill="currentColor"
        fontWeight="800"
        fontSize={size === 'sm' ? 16 : 28}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {clamped}
      </text>
      <text
        x={cx}
        y={size === 'sm' ? cy + 9 : cy + 10}
        textAnchor="middle"
        fill="currentColor"
        fillOpacity="0.58"
        fontWeight="600"
        fontSize={size === 'sm' ? 9 : 12}
      >
        из 100
      </text>
    </svg>
  );
}

'use client';
import { useId, useState } from 'react';
import { cash, marketCap, SECONDS, type Range } from '../lib/market';

const money = new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 2 });
const W = 820,
  H = 290,
  L = 12,
  R = 738,
  T = 22,
  B = 250;

export function Chart({
  data,
  range,
  cap,
  positive,
  now,
  baseline,
}: {
  data: number[];
  range: Range;
  cap: boolean;
  positive: boolean;
  now: number | null;
  baseline?: number;
}) {
  const [i, setI] = useState<number | null>(null);
  const raw = useId(),
    gid = 'tossfade' + raw.replace(/[^a-z0-9]/gi, '');
  const refVal = baseline ?? data[0];
  const min = Math.min(...data, refVal),
    max = Math.max(...data, refVal);
  const span = Math.max(max - min, max * 0.036, 8),
    lo = min - span * 0.2,
    hi = max + span * 0.2;
  const x = (j: number) => L + (j * (R - L)) / (data.length - 1);
  const y = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T);
  const line = data.map((v, j) => (j === 0 ? 'M' : 'L') + x(j).toFixed(2) + ' ' + y(v).toFixed(2)).join(' ');
  const fmt = (v: number) => (cap ? money.format(marketCap(v)) : cash(v));
  const times = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    ...(range === '1H' || range === '24H'
      ? ({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const)
      : ({ month: 'numeric', day: 'numeric' } as const)),
  });
  const color = positive ? '#f04452' : '#3182f6';
  const selected = i ?? data.length - 1;
  const refY = y(refVal);
  const pointTime =
    now !== null
      ? times.format(now - (1 - selected / (data.length - 1)) * SECONDS[range] * 1000)
      : '현재';

  return (
    <div className="chartbox">
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        onPointerLeave={() => setI(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect(),
            px = ((e.clientX - r.left) / r.width) * W;
          setI(Math.min(data.length - 1, Math.max(0, Math.round(((px - L) / (R - L)) * (data.length - 1)))));
        }}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor={color} stopOpacity=".22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line className="gridline" x1={L} x2={R} y1={T + (B - T) * t} y2={T + (B - T) * t} />
            <text x={R + 10} y={T + (B - T) * t + 4} className="chart-label">
              {fmt(hi - (hi - lo) * t)}
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <text
            key={t}
            x={L + (R - L) * t}
            y={275}
            className="chart-label"
            textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'}
          >
            {now ? times.format(now - (1 - t) * SECONDS[range] * 1000) : t === 1 ? '현재' : ''}
          </text>
        ))}
        <line
          className="chart-baseline"
          x1={L}
          x2={R}
          y1={refY}
          y2={refY}
          strokeDasharray="4 4"
        />
        <path d={line + ` L ${R} ${B} L ${L} ${B} Z`} fill={`url(#${gid})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {i !== null && (
          <>
            <line x1={x(i)} x2={x(i)} y1={T} y2={B} className="chart-crosshair" strokeDasharray="3 4" />
            <line x1={L} x2={R} y1={y(data[i])} y2={y(data[i])} className="chart-crosshair" strokeDasharray="3 4" />
          </>
        )}
        <circle cx={x(selected)} cy={y(data[selected])} r={4.5} fill={color} stroke="var(--panel)" strokeWidth="2" />
      </svg>
      <input
        className="chart-scrubber"
        type="range"
        min="0"
        max={data.length - 1}
        value={selected}
        aria-label="차트 시점 탐색"
        aria-valuetext={fmt(data[selected]) + ' VP'}
        onChange={(e) => setI(Number(e.target.value))}
        onBlur={() => setI(null)}
      />
      {i !== null && (
        <div
          className="chart-tip"
          aria-hidden="true"
          style={{ left: Math.min(72, Math.max(3, (x(i) / W) * 100)) + '%' }}
        >
          <strong>{fmt(data[i])} VP</strong>
          <span>{pointTime}</span>
        </div>
      )}
    </div>
  );
}

export function Spark({ data, positive }: { data: number[]; positive: boolean }) {
  const min = Math.min(...data),
    span = Math.max(1, Math.max(...data) - min);
  return (
    <svg viewBox="0 0 64 24" aria-hidden="true" className={'spark ' + (positive ? 'rise' : 'fall')}>
      <polyline
        vectorEffect="non-scaling-stroke"
        points={data.map((v, idx) => `${(idx * 64) / (data.length - 1)},${21 - (18 * (v - min)) / span}`).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

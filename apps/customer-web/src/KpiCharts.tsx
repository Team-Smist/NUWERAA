import { useState } from 'react';
import './KpiCharts.css';
export type KpiSlice = { label: string; value: number; color: string };
export const adminStatus: KpiSlice[] = [
  { label: 'ON_TRACK', value: 24, color: '#20a475' },
  { label: 'WARNING', value: 8, color: '#e9a728' },
  { label: 'CRITICAL', value: 3, color: '#e65b61' },
  { label: 'NO_DATA', value: 2, color: '#96a2af' },
  { label: 'STALE', value: 1, color: '#60768c' },
];
export const superStatus: KpiSlice[] = [
  { label: 'ON_TRACK', value: 76, color: '#20a475' },
  { label: 'WARNING', value: 18, color: '#e9a728' },
  { label: 'CRITICAL', value: 9, color: '#e65b61' },
  { label: 'NO_DATA', value: 6, color: '#96a2af' },
  { label: 'STALE', value: 4, color: '#60768c' },
];
export const memberStatus: KpiSlice[] = [
  { label: 'ON_TRACK', value: 2, color: '#20a475' },
  { label: 'WARNING', value: 1, color: '#e9a728' },
  { label: 'STALE', value: 1, color: '#96a2af' },
];
type Mode = 'donut' | 'bars' | 'trend';
export function KpiStatusChart({
  data,
  title = 'KPI status distribution',
  defaultMode = 'donut',
  showTitle = true,
}: {
  data: KpiSlice[];
  title?: string;
  defaultMode?: Mode;
  showTitle?: boolean;
}) {
  const [mode, setMode] = useState<Mode>(defaultMode);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(1, ...data.map((x) => x.value));
  let consumed = 0;
  return (
    <div className="kc-root">
      <div className="kc-toolbar">
        {showTitle && <h3>{title}</h3>}
        <div role="group" aria-label="Chart display mode">
          {(['donut', 'bars', 'trend'] as const).map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => setMode(x)}
              aria-pressed={mode === x}
            >
              {x === 'donut' ? 'Donut' : x === 'bars' ? 'Bars' : 'Trend'}
            </button>
          ))}
        </div>
      </div>
      {mode === 'donut' ? (
        <div className="kc-donut-area">
          <svg
            viewBox="0 0 240 240"
            role="img"
            aria-label={title + ' illustrative status distribution'}
          >
            <circle
              cx="120"
              cy="120"
              r="82"
              fill="none"
              stroke="#e7edf4"
              strokeWidth="29"
            />
            {data.map((item) => {
              const start = consumed;
              consumed += item.value;
              return (
                <circle
                  key={item.label}
                  cx="120"
                  cy="120"
                  r="82"
                  fill="none"
                  stroke={item.color}
                  strokeWidth="29"
                  strokeDasharray={
                    total ? (item.value / total) * 515.22 + ' 515.22' : '0 515.22'
                  }
                  strokeDashoffset={total ? -(start / total) * 515.22 : 0}
                  transform="rotate(-90 120 120)"
                />
              );
            })}
            <text
              x="120"
              y="116"
              textAnchor="middle"
              fontSize="32"
              fontWeight="750"
              fill="#19304d"
            >
              {total}
            </text>
            <text x="120" y="139" textAnchor="middle" fontSize="12" fill="#69809a">
              assignments
            </text>
          </svg>
          <div className="kc-legend">
            {data.map((x) => (
              <div key={x.label}>
                <span>
                  <i style={{ backgroundColor: x.color }} />
                  {x.label}
                </span>
                <strong>
                  {x.value}{' '}
                  <small>({total ? Math.round((x.value / total) * 100) : 0}%)</small>
                </strong>
              </div>
            ))}
          </div>
        </div>
      ) : mode === 'bars' ? (
        <div className="kc-bars">
          {data.map((x) => (
            <div key={x.label}>
              <span>{x.label}</span>
              <div role="img" aria-label={x.label + ' ' + x.value} className="kc-track">
                <div
                  style={{ width: (x.value / max) * 100 + '%', backgroundColor: x.color }}
                />
              </div>
              <strong>{x.value}</strong>
            </div>
          ))}
        </div>
      ) : (
        <div className="kc-trend">
          <svg
            viewBox="0 0 560 210"
            role="img"
            aria-label="Illustrative status count trend; not historical KPI observations"
          >
            <g stroke="#e5edf5" strokeWidth="1">
              {[40, 90, 140, 190].map((y) => (
                <line key={y} x1="35" x2="545" y1={y} y2={y} />
              ))}
            </g>
            {data.map((x) => {
              const values = [0.69, 0.82, 0.76, 0.9, 1].map((v) =>
                Math.max(8, x.value * v),
              );
              return (
                <polyline
                  key={x.label}
                  fill="none"
                  stroke={x.color}
                  strokeWidth="3"
                  points={values
                    .map((v, i) => 45 + i * 124 + ',' + (193 - (v / max) * 145))
                    .join(' ')}
                />
              );
            })}
            <g fill="#69809a" fontSize="11">
              {['P1', 'P2', 'P3', 'P4', 'P5'].map((x, i) => (
                <text key={x} x={45 + i * 124} y="205" textAnchor="middle">
                  {x}
                </text>
              ))}
            </g>
          </svg>
          <p>
            Illustrative distribution trend only; no historical status observations are
            connected.
          </p>
        </div>
      )}
      <p className="kc-caption">
        Sample visualization · NO_DATA and STALE describe data availability, not poor
        performance. WARNING / CRITICAL do not automatically mean TARGET_MISSED.
      </p>
    </div>
  );
}
export function KpiHistoryChart({
  values,
  title = 'KPI performance trend',
  target = 95,
}: {
  values: (number | null)[];
  title?: string;
  target?: number;
}) {
  const width = 560,
    height = 200;
  const pts = values.map((v, i) =>
    v === null
      ? null
      : {
          x: 35 + (i * 490) / Math.max(1, values.length - 1),
          y: 175 - Math.max(0, Math.min(100, v)) * 1.42,
        },
  );
  const segments: { x: number; y: number }[][] = [];
  pts.forEach((p, i) => {
    if (p) {
      if (!segments.length || i === 0 || pts[i - 1] === null) segments.push([]);
      segments[segments.length - 1].push(p);
    }
  });
  return (
    <div className="kc-root">
      <div className="kc-toolbar">
        <h3>{title}</h3>
        <span className="kc-readonly">Read-only · sample observations</span>
      </div>
      <div className="kc-trend">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={title + ' with target ' + target + ' percent and missing-data gaps'}
        >
          {[50, 75, 95, 100].map((v) => (
            <g key={v}>
              <line
                x1="35"
                x2="535"
                y1={175 - v * 1.42}
                y2={175 - v * 1.42}
                stroke="#e3ebf5"
              />
              <text x="2" y={180 - v * 1.42} fill="#647b94" fontSize="11">
                {v}%
              </text>
            </g>
          ))}
          <line
            x1="35"
            x2="535"
            y1={175 - target * 1.42}
            y2={175 - target * 1.42}
            stroke="#e9a728"
            strokeDasharray="5 5"
            strokeWidth="2"
          />
          {segments.map((seg, i) => (
            <polyline
              key={i}
              points={seg.map((p) => p.x + ',' + p.y).join(' ')}
              fill="none"
              stroke="#2764e7"
              strokeWidth="3"
            />
          ))}
          {pts.map((p, i) =>
            p ? (
              <circle key={i} cx={p.x} cy={p.y} r="4" fill="#2764e7" />
            ) : (
              <text
                key={i}
                x={35 + (i * 490) / Math.max(1, values.length - 1)}
                y="160"
                fontSize="10"
                fill="#65758e"
              >
                No data
              </text>
            ),
          )}
          {values.map((_, i) => (
            <text
              key={i}
              x={35 + (i * 490) / Math.max(1, values.length - 1)}
              y="194"
              fill="#647b94"
              fontSize="10"
              textAnchor="middle"
            >
              {'P' + (i + 1)}
            </text>
          ))}
        </svg>
      </div>
      <p className="kc-caption">
        Amber dashed line = target. Gaps represent unavailable observations; charts never
        interpolate NO_DATA or STALE values.
      </p>
    </div>
  );
}

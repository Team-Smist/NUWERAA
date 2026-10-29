import { useState } from 'react';
import './TeamTrendChart.css';
const values = [68, 72, 70, 75, 73, 79, 76, 82, 85, 83, 88, 91];
export function TeamTrendChart() {
  const [windowSize, setWindowSize] = useState<6 | 12>(12);
  const visible = values.slice(-windowSize);
  const width = 700,
    height = 260,
    left = 47,
    right = 18,
    top = 18,
    bottom = 37,
    target = 80;
  const plotW = width - left - right,
    plotH = height - top - bottom;
  const x = (i: number) => left + (i * plotW) / (visible.length - 1);
  const y = (v: number) => top + ((100 - v) * plotH) / 50;
  const line = visible.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const area = `${left},${height - bottom} ${line} ${x(visible.length - 1)},${height - bottom}`;
  return (
    <div className="team-trend-chart">
      <div className="team-trend-heading">
        <div>
          <strong>Observed team KPI trend</strong>
          <span>
            Illustrative normalized performance index · {windowSize} reporting periods
          </span>
        </div>
        <div className="team-trend-controls">
          <div className="team-trend-period" role="group" aria-label="Reporting periods">
            <button
              type="button"
              aria-pressed={windowSize === 6}
              onClick={() => setWindowSize(6)}
            >
              Last 6
            </button>
            <button
              type="button"
              aria-pressed={windowSize === 12}
              onClick={() => setWindowSize(12)}
            >
              Last 12
            </button>
          </div>
          <span className="team-trend-legend">
            <i />
            Performance <b />
            Reference 80
          </span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Sample team performance trend across the selected reporting periods, with a reference line at 80"
      >
        {[50, 60, 70, 80, 90, 100].map((v) => (
          <g key={v}>
            <line x1={left} x2={width - right} y1={y(v)} y2={y(v)} stroke="#e5ecf6" />
            <text
              x={left - 10}
              y={y(v) + 4}
              textAnchor="end"
              fill="#778ba5"
              fontSize="11"
            >
              {v}
            </text>
          </g>
        ))}
        <polygon points={area} fill="#e8f0ff" opacity=".85" />
        <line
          x1={left}
          x2={width - right}
          y1={y(target)}
          y2={y(target)}
          stroke="#e6a23c"
          strokeWidth="2"
          strokeDasharray="6 6"
        />
        <polyline
          points={line}
          fill="none"
          stroke="#2864e7"
          strokeWidth="3.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {values.map((v, i) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(v)}
            r="4"
            fill="#fff"
            stroke="#2864e7"
            strokeWidth="2.5"
          />
        ))}
        {visible.map((_, i) => (
          <text
            key={i}
            x={x(i)}
            y={height - 12}
            fontSize="10"
            textAnchor="middle"
            fill="#7085a2"
          >
            P{i + 13 - windowSize}
          </text>
        ))}
      </svg>
      <div className="team-trend-footer">
        <span>Period {13 - windowSize}</span>
        <strong>Latest: 91 / 100</strong>
        <span>Period 12</span>
      </div>
      <p className="team-trend-note">
        Preview only: illustrative normalized index, not a calculated KPI status or target
        assessment. Real observations will require scope-filtered backend data.
      </p>
    </div>
  );
}

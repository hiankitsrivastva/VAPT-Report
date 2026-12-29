import React, { useState } from 'react';
import { Audit, SeverityLevel } from '../types/vapt';
import {
  computeBurndownSeries,
  computeComplianceHeatmap,
  computeRemediationVelocity,
} from '../utils/analytics';

import {
  SEVERITY_BAR_CLASS,
  SEVERITY_TEXT_CLASS,
} from '../utils/severityColors';

interface AnalyticsDashboardProps {
  audits: Audit[];
  mode?: 'portfolio' | 'audit';
  title?: string;
}

const SEVERITY_ORDER: SeverityLevel[] = [
  'Critical',
  'High',
  'Medium',
  'Low',
  'Info',
];

function heatCellClass(
  count: number,
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
): string {
  if (count === 0) return 'bg-slate-50 text-slate-400';
  if (severity === 'critical') {
    return count >= 3
      ? 'bg-red-950 text-white font-bold'
      : 'bg-red-900/15 text-red-950 font-bold';
  }
  if (severity === 'high') {
    return count >= 3
      ? 'bg-red-600 text-white font-bold'
      : 'bg-red-100 text-red-700 font-bold';
  }
  if (severity === 'medium') {
    return count >= 3
      ? 'bg-orange-600 text-white font-bold'
      : 'bg-orange-100 text-orange-800 font-bold';
  }
  if (severity === 'low') {
    return count >= 3
      ? 'bg-green-700 text-white font-bold'
      : 'bg-green-100 text-green-800 font-bold';
  }
  return count >= 3
    ? 'bg-blue-600 text-white font-bold'
    : 'bg-blue-100 text-blue-800 font-bold';
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  audits,
  mode = 'portfolio',
  title,
}) => {
  const burndown = computeBurndownSeries(audits);
  const heatmap = computeComplianceHeatmap(audits);
  const velocity = computeRemediationVelocity(audits);
  const [hoveredIter, setHoveredIter] = useState<number | null>(null);

  const activePoint =
    hoveredIter !== null
      ? burndown[hoveredIter] || burndown[burndown.length - 1]
      : burndown[burndown.length - 1];

  // SVG Burndown Chart geometry
  const svgWidth = 460;
  const svgHeight = 190;
  const padLeft = 36;
  const padRight = 38;
  const padTop = 18;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const maxY = Math.max(
    1,
    ...burndown.map((p) => p.totalFindings)
  );

  const getX = (idx: number) => {
    if (burndown.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (burndown.length - 1)) * plotW;
  };
  const getY = (val: number) => padTop + plotH - (val / maxY) * plotH;

  const openPath = burndown
    .map((pt, i) => {
      const remaining = pt.openCount + pt.partiallyFixedCount;
      return `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(remaining).toFixed(1)}`;
    })
    .join(' ');

  const closedPath = burndown
    .map((pt, i) => {
      return `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.closedCount).toFixed(1)}`;
    })
    .join(' ');

  const openAreaPath =
    burndown.length > 0
      ? `${openPath} L ${getX(burndown.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, Math.ceil(maxY / 2), maxY];

  return (
    <section
      aria-label={title || 'Executive Security Analytics'}
      className="grid grid-cols-1 xl:grid-cols-12 gap-5"
    >
      {/* 1. Stage 1 -> Retest #N Remediation Burndown Chart */}
      <div className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {mode === 'portfolio'
                ? 'Remediation Burndown (Stage 1 → Retest Loop)'
                : 'Audit Burndown Trajectory'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Open exposure vs. verified closed findings across confirmatory iterations
            </p>
          </div>
          <div className="text-right font-mono tabular-nums text-xs shrink-0">
            <div className="font-bold text-slate-900">
              {activePoint?.label || 'Stage 1'}
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold">
              {activePoint?.closureRatePct ?? 0}% Closed
            </div>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto max-h-52"
            role="img"
            aria-label="Stage 1 to Retest iteration burndown chart"
          >
            {/* Horizontal grid lines */}
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Shaded Remaining Exposure Area */}
            {openAreaPath && (
              <path d={openAreaPath} fill="#fef2f2" opacity="0.85" />
            )}

            {/* Open / Remaining Exposure Line */}
            {openPath && (
              <path
                d={openPath}
                fill="none"
                stroke="#dc2626"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Verified Closed Trajectory Line */}
            {closedPath && (
              <path
                d={closedPath}
                fill="none"
                stroke="#15803d"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Interactive Nodes & X-Axis Labels */}
            {burndown.map((pt, idx) => {
              const cx = getX(idx);
              const openY = getY(pt.openCount + pt.partiallyFixedCount);
              const closedY = getY(pt.closedCount);
              const isHovered =
                hoveredIter === idx ||
                (hoveredIter === null && idx === burndown.length - 1);

              return (
                <g
                  key={pt.label}
                  onMouseEnter={() => setHoveredIter(idx)}
                  onMouseLeave={() => setHoveredIter(null)}
                  className="cursor-pointer"
                >
                  {isHovered && (
                    <line
                      x1={cx}
                      y1={padTop}
                      x2={cx}
                      y2={padTop + plotH}
                      stroke="#94a3b8"
                      strokeDasharray="2 2"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={openY}
                    r={isHovered ? 5 : 3.5}
                    fill="#ffffff"
                    stroke="#dc2626"
                    strokeWidth="2.25"
                  />
                  <circle
                    cx={cx}
                    cy={closedY}
                    r={isHovered ? 5 : 3.5}
                    fill="#ffffff"
                    stroke="#15803d"
                    strokeWidth="2.25"
                  />
                  <text
                    x={cx}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    className={`text-[10px] font-mono ${
                      isHovered
                        ? 'fill-slate-900 font-bold'
                        : 'fill-slate-500'
                    }`}
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Crisp Legend & Hover Readout */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-slate-700 font-medium">
              <span className="inline-block h-0.5 w-3.5 bg-red-600" />
              Remaining Open ({(activePoint?.openCount ?? 0) + (activePoint?.partiallyFixedCount ?? 0)})
            </span>
            <span className="flex items-center gap-1.5 text-slate-700 font-medium">
              <span className="inline-block h-0.5 w-3.5 bg-emerald-700" />
              Verified Closed ({activePoint?.closedCount ?? 0})
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            Total Scope: {activePoint?.totalFindings ?? 0}
          </span>
        </div>
      </div>

      {/* 2. Compliance Control Heatmap */}
      <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Compliance Control Heatmap
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Active framework findings by severity density & remediation rate
          </p>
        </div>

        {heatmap.length === 0 ? (
          <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            Enable compliance frameworks and map findings to populate the control heatmap.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="pb-2 pr-1.5">Framework</th>
                  <th className="pb-2 px-1 text-center font-mono">C</th>
                  <th className="pb-2 px-1 text-center font-mono">H</th>
                  <th className="pb-2 px-1 text-center font-mono">M</th>
                  <th className="pb-2 px-1 text-center font-mono">L/I</th>
                  <th className="pb-2 pl-1.5 text-right font-mono">Closed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {heatmap.map((row) => (
                  <tr key={row.frameworkId}>
                    <td className="py-2 pr-1.5 font-medium text-slate-800 whitespace-nowrap">
                      {row.frameworkLabel}
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono tabular-nums">
                      <span
                        className={`inline-block min-w-[22px] rounded px-1 py-0.5 text-[11px] ${heatCellClass(
                          row.critical,
                          'critical'
                        )}`}
                      >
                        {row.critical}
                      </span>
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono tabular-nums">
                      <span
                        className={`inline-block min-w-[22px] rounded px-1 py-0.5 text-[11px] ${heatCellClass(
                          row.high,
                          'high'
                        )}`}
                      >
                        {row.high}
                      </span>
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono tabular-nums">
                      <span
                        className={`inline-block min-w-[22px] rounded px-1 py-0.5 text-[11px] ${heatCellClass(
                          row.medium,
                          'medium'
                        )}`}
                      >
                        {row.medium}
                      </span>
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono tabular-nums">
                      <span
                        className={`inline-block min-w-[22px] rounded px-1 py-0.5 text-[11px] ${heatCellClass(
                          row.lowInfo,
                          'low'
                        )}`}
                      >
                        {row.lowInfo}
                      </span>
                    </td>
                    <td className="py-2 pl-1.5 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                      {row.complianceScorePct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[11px] text-slate-500">
          <span>{heatmap.length} active framework(s) tracked</span>
          <span className="font-mono tabular-nums">
            C: Critical · H: High · M: Med
          </span>
        </div>
      </div>

      {/* 3. Remediation Velocity & MTTR */}
      <div className="xl:col-span-3 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Remediation Velocity & MTTR
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Mean time to remediate from baseline to verified closure
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Average MTTR
            </div>
            <div className="mt-0.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {velocity.averageMttrDays !== null
                ? `${velocity.averageMttrDays}d`
                : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Crit / High MTTR
            </div>
            <div className="mt-0.5 text-2xl font-bold font-mono tabular-nums text-sky-700">
              {velocity.criticalHighMttrDays !== null
                ? `${velocity.criticalHighMttrDays}d`
                : '—'}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {SEVERITY_ORDER.filter((sev) => velocity.bySeverity[sev].total > 0).map(
            (sev) => {
              const bucket = velocity.bySeverity[sev];
              return (
                <div key={sev} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${SEVERITY_TEXT_CLASS[sev]}`}>
                      {sev}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 text-[11px]">
                      {bucket.closed}/{bucket.total} closed ({bucket.closurePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${SEVERITY_BAR_CLASS[sev]}`}
                      style={{ width: `${bucket.closurePct}%` }}
                    />
                  </div>
                </div>
              );
            }
          )}
        </div>

        <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
          <span>
            Fastest Fix:{' '}
            {velocity.fastestClosureDays !== null
              ? `${velocity.fastestClosureDays}d`
              : '—'}
          </span>
          <span className="font-semibold text-emerald-700">
            {velocity.overallClosureRatePct}% Overall
          </span>
        </div>
      </div>
    </section>
  );
};

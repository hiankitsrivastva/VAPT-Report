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
  if (count === 0) return 'text-slate-300';
  if (severity === 'critical') {
    return count >= 3
      ? 'bg-red-950 text-white font-semibold'
      : 'bg-red-900/15 text-red-950 font-semibold';
  }
  if (severity === 'high') {
    return count >= 3
      ? 'bg-red-600 text-white font-semibold'
      : 'bg-red-100 text-red-700 font-semibold';
  }
  if (severity === 'medium') {
    return count >= 3
      ? 'bg-orange-600 text-white font-semibold'
      : 'bg-orange-100 text-orange-700 font-semibold';
  }
  if (severity === 'low') {
    return count >= 3
      ? 'bg-green-700 text-white font-semibold'
      : 'bg-green-100 text-green-800 font-semibold';
  }
  return count >= 3
    ? 'bg-blue-600 text-white font-semibold'
    : 'bg-blue-100 text-blue-700 font-semibold';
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

  const svgWidth = 440;
  const svgHeight = 180;
  const padLeft = 30;
  const padRight = 34;
  const padTop = 16;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const maxY = Math.max(1, ...burndown.map((p) => p.totalFindings));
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
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.closedCount).toFixed(1)}`)
    .join(' ');

  const openAreaPath =
    burndown.length > 0
      ? `${openPath} L ${getX(burndown.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, Math.ceil(maxY / 2), maxY];

  return (
    <section
      aria-label={title || 'Executive Security Analytics'}
      className="grid grid-cols-1 xl:grid-cols-12 gap-4"
    >
      {/* 1. Remediation Burndown */}
      <div className="xl:col-span-4 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-slate-900 whitespace-nowrap">
            {mode === 'portfolio' ? 'Remediation Burndown' : 'Audit Burndown'}
          </h2>
          <span className="font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
            {activePoint?.label || 'Stage 1'} ·{' '}
            <strong className="text-green-700 font-semibold">
              {activePoint?.closureRatePct ?? 0}% closed
            </strong>
          </span>
        </div>

        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto max-h-48"
          role="img"
          aria-label="Stage 1 to Retest iteration burndown chart"
        >
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="#f1f5f9"
                  strokeWidth="1"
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

          {openAreaPath && (
            <path d={openAreaPath} fill="#fef2f2" opacity="0.7" />
          )}

          {openPath && (
            <path
              d={openPath}
              fill="none"
              stroke="#dc2626"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {closedPath && (
            <path
              d={closedPath}
              fill="none"
              stroke="#15803d"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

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
                    stroke="#cbd5e1"
                    strokeDasharray="2 2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={openY}
                  r={isHovered ? 4.5 : 3}
                  fill="#ffffff"
                  stroke="#dc2626"
                  strokeWidth="2"
                />
                <circle
                  cx={cx}
                  cy={closedY}
                  r={isHovered ? 4.5 : 3}
                  fill="#ffffff"
                  stroke="#15803d"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={svgHeight - 8}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    isHovered ? 'fill-slate-900 font-semibold' : 'fill-slate-400'
                  }`}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3 bg-red-600" />
              Open {(activePoint?.openCount ?? 0) + (activePoint?.partiallyFixedCount ?? 0)}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3 bg-green-700" />
              Closed {activePoint?.closedCount ?? 0}
            </span>
          </div>
          <span className="font-mono tabular-nums">
            {activePoint?.totalFindings ?? 0} total
          </span>
        </div>
      </div>

      {/* 2. Compliance Heatmap */}
      <div className="xl:col-span-5 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-slate-900 whitespace-nowrap">
            Compliance Heatmap
          </h2>
          <span className="text-[11px] text-slate-400 font-mono whitespace-nowrap">
            {heatmap.length} frameworks
          </span>
        </div>

        {heatmap.length === 0 ? (
          <div className="flex-1 flex items-center justify-center py-8 text-center text-xs text-slate-400">
            Enable compliance frameworks in an audit to view coverage.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                  <th className="pb-2 pr-2 font-medium">Framework</th>
                  <th className="pb-2 px-1 text-center font-mono font-medium">C</th>
                  <th className="pb-2 px-1 text-center font-mono font-medium">H</th>
                  <th className="pb-2 px-1 text-center font-mono font-medium">M</th>
                  <th className="pb-2 px-1 text-center font-mono font-medium">L/I</th>
                  <th className="pb-2 pl-2 text-right font-mono font-medium">Closed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {heatmap.map((row) => (
                  <tr key={row.frameworkId}>
                    <td className="py-1.5 pr-2 text-slate-700 font-medium whitespace-nowrap">
                      {row.frameworkLabel}
                    </td>
                    <td className="py-1 px-1 text-center font-mono tabular-nums">
                      <span
                        className={`inline-flex h-5 min-w-[24px] items-center justify-center rounded px-1 text-[11px] ${heatCellClass(
                          row.critical,
                          'critical'
                        )}`}
                      >
                        {row.critical}
                      </span>
                    </td>
                    <td className="py-1 px-1 text-center font-mono tabular-nums">
                      <span
                        className={`inline-flex h-5 min-w-[24px] items-center justify-center rounded px-1 text-[11px] ${heatCellClass(
                          row.high,
                          'high'
                        )}`}
                      >
                        {row.high}
                      </span>
                    </td>
                    <td className="py-1 px-1 text-center font-mono tabular-nums">
                      <span
                        className={`inline-flex h-5 min-w-[24px] items-center justify-center rounded px-1 text-[11px] ${heatCellClass(
                          row.medium,
                          'medium'
                        )}`}
                      >
                        {row.medium}
                      </span>
                    </td>
                    <td className="py-1 px-1 text-center font-mono tabular-nums">
                      <span
                        className={`inline-flex h-5 min-w-[24px] items-center justify-center rounded px-1 text-[11px] ${heatCellClass(
                          row.lowInfo,
                          'low'
                        )}`}
                      >
                        {row.lowInfo}
                      </span>
                    </td>
                    <td className="py-1.5 pl-2 text-right font-mono tabular-nums text-slate-700 font-medium whitespace-nowrap">
                      {row.complianceScorePct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span>C Critical · H High · M Medium</span>
          <span className="font-mono">L/I Low & Info</span>
        </div>
      </div>

      {/* 3. MTTR & Closure Velocity */}
      <div className="xl:col-span-3 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
        <h2 className="text-[13px] font-semibold text-slate-900 whitespace-nowrap">
          Remediation Velocity
        </h2>

        <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="text-[11px] text-slate-500">Avg MTTR</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 tracking-tight">
              {velocity.averageMttrDays !== null
                ? `${velocity.averageMttrDays}d`
                : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Crit / High</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 tracking-tight">
              {velocity.criticalHighMttrDays !== null
                ? `${velocity.criticalHighMttrDays}d`
                : '—'}
            </div>
          </div>
        </div>

        <div className="space-y-3 flex-1">
          {SEVERITY_ORDER.filter((sev) => velocity.bySeverity[sev].total > 0).map(
            (sev) => {
              const bucket = velocity.bySeverity[sev];
              return (
                <div key={sev} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-medium ${SEVERITY_TEXT_CLASS[sev]}`}>
                      {sev}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 text-[11px]">
                      {bucket.closed}/{bucket.total}
                    </span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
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

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
          <span>
            Fastest{' '}
            {velocity.fastestClosureDays !== null
              ? `${velocity.fastestClosureDays}d`
              : '—'}
          </span>
          <span className="font-semibold text-green-700">
            {velocity.overallClosureRatePct}% closed
          </span>
        </div>
      </div>
    </section>
  );
};

import { Audit, Finding, SeverityLevel } from '../types/vapt';

export interface BurndownPoint {
  label: string;
  iteration: number;
  totalFindings: number;
  openCount: number;
  partiallyFixedCount: number;
  closedCount: number;
  closureRatePct: number;
}

export interface ComplianceHeatmapRow {
  frameworkId: string;
  frameworkLabel: string;
  totalMapped: number;
  critical: number;
  high: number;
  medium: number;
  lowInfo: number;
  openCount: number;
  closedCount: number;
  complianceScorePct: number;
}

export interface RemediationVelocityMetrics {
  averageMttrDays: number | null;
  criticalHighMttrDays: number | null;
  fastestClosureDays: number | null;
  closedCount: number;
  totalCount: number;
  overallClosureRatePct: number;
  bySeverity: Record<
    SeverityLevel,
    { total: number; closed: number; open: number; closurePct: number }
  >;
}

function diffDays(startIso?: string, endIso?: string): number | null {
  if (!startIso || !endIso) return null;
  const s = Date.parse(startIso);
  const e = Date.parse(endIso);
  if (Number.isNaN(s) || Number.isNaN(e)) return null;
  const delta = Math.round((e - s) / (1000 * 60 * 60 * 24));
  return Math.max(1, delta);
}

/**
 * Computes Stage 1 -> Retest #1 -> ... -> Retest #N burndown trajectory
 * for one or more audits.
 */
export function computeBurndownSeries(audits: Audit[]): BurndownPoint[] {
  const allFindings = audits.flatMap((a) => a.findings);
  if (allFindings.length === 0) {
    return [
      {
        label: 'Stage 1',
        iteration: 0,
        totalFindings: 0,
        openCount: 0,
        partiallyFixedCount: 0,
        closedCount: 0,
        closureRatePct: 0,
      },
    ];
  }

  let maxIter = 0;
  for (const a of audits) {
    maxIter = Math.max(maxIter, a.currentIteration, a.iterations.length);
    for (const f of a.findings) {
      for (const r of f.retestHistory) {
        maxIter = Math.max(maxIter, r.iterationNumber);
      }
    }
  }

  const points: BurndownPoint[] = [];

  for (let iter = 0; iter <= maxIter; iter++) {
    let openCount = 0;
    let partiallyFixedCount = 0;
    let closedCount = 0;

    for (const f of allFindings) {
      let statusAtIter = f.stage1Status;

      if (iter > 0) {
        const sortedHistory = [...f.retestHistory].sort(
          (a, b) => a.iterationNumber - b.iterationNumber
        );
        const applicable = sortedHistory.filter(
          (entry) => entry.iterationNumber <= iter
        );
        if (applicable.length > 0) {
          statusAtIter = applicable[applicable.length - 1].status;
        } else if (iter === maxIter) {
          // If finding was closed directly without explicit iteration record at final step
          statusAtIter = f.currentStatus;
        }
      }

      if (statusAtIter === 'Closed' || statusAtIter === 'Risk Accepted') {
        closedCount++;
      } else if (statusAtIter === 'Partially Fixed') {
        partiallyFixedCount++;
      } else {
        openCount++;
      }
    }

    const totalFindings = allFindings.length;
    const closureRatePct = Math.round((closedCount / totalFindings) * 100);

    points.push({
      label: iter === 0 ? 'Stage 1' : `Retest #${iter}`,
      iteration: iter,
      totalFindings,
      openCount,
      partiallyFixedCount,
      closedCount,
      closureRatePct,
    });
  }

  return points;
}

/**
 * Computes a compliance control heatmap across enabled frameworks.
 */
export function computeComplianceHeatmap(
  audits: Audit[]
): ComplianceHeatmapRow[] {
  const frameworks: {
    id: string;
    label: string;
    enabled: (a: Audit) => boolean;
    hasMapping: (f: Finding) => boolean;
  }[] = [
    {
      id: 'owasp',
      label: 'OWASP Standards',
      enabled: (a) => a.complianceSettings.owasp,
      hasMapping: (f) => Boolean(f.compliance.owasp?.trim()),
    },
    {
      id: 'cweMitre',
      label: 'CWE & MITRE',
      enabled: (a) => a.complianceSettings.cweMitre,
      hasMapping: (f) =>
        Boolean(f.compliance.cweId?.trim() || f.compliance.mitreAttack?.trim()),
    },
    {
      id: 'certIn',
      label: 'CERT-In',
      enabled: (a) => a.complianceSettings.certIn,
      hasMapping: (f) => Boolean(f.compliance.certInCategory?.trim()),
    },
    {
      id: 'iso27001',
      label: 'ISO 27001:2022',
      enabled: (a) => a.complianceSettings.iso27001,
      hasMapping: (f) => Boolean(f.compliance.iso27001?.trim()),
    },
    {
      id: 'pciDss',
      label: 'PCI-DSS v4.0',
      enabled: (a) => a.complianceSettings.pciDss,
      hasMapping: (f) => Boolean(f.compliance.pciDss?.trim()),
    },
    {
      id: 'nist80053',
      label: 'NIST 800-53',
      enabled: (a) => a.complianceSettings.nist80053,
      hasMapping: (f) => Boolean(f.compliance.nist80053?.trim()),
    },
    {
      id: 'soc2',
      label: 'SOC 2',
      enabled: (a) => a.complianceSettings.soc2,
      hasMapping: (f) => Boolean(f.compliance.soc2?.trim()),
    },
  ];

  const rows: ComplianceHeatmapRow[] = [];

  for (const fw of frameworks) {
    const matchingFindings: Finding[] = [];
    for (const a of audits) {
      if (!fw.enabled(a)) continue;
      for (const f of a.findings) {
        if (fw.hasMapping(f)) {
          matchingFindings.push(f);
        }
      }
    }

    if (matchingFindings.length === 0) continue;

    let critical = 0;
    let high = 0;
    let medium = 0;
    let lowInfo = 0;
    let closedCount = 0;

    for (const f of matchingFindings) {
      if (f.severity === 'Critical') critical++;
      else if (f.severity === 'High') high++;
      else if (f.severity === 'Medium') medium++;
      else lowInfo++;

      if (f.currentStatus === 'Closed' || f.currentStatus === 'Risk Accepted') {
        closedCount++;
      }
    }

    const totalMapped = matchingFindings.length;
    rows.push({
      frameworkId: fw.id,
      frameworkLabel: fw.label,
      totalMapped,
      critical,
      high,
      medium,
      lowInfo,
      openCount: totalMapped - closedCount,
      closedCount,
      complianceScorePct: Math.round((closedCount / totalMapped) * 100),
    });
  }

  return rows.sort((a, b) => b.openCount - a.openCount || b.totalMapped - a.totalMapped);
}

/**
 * Computes Mean Time to Remediate (MTTR) and remediation velocity by severity.
 */
export function computeRemediationVelocity(
  audits: Audit[]
): RemediationVelocityMetrics {
  const bySeverity: RemediationVelocityMetrics['bySeverity'] = {
    Critical: { total: 0, closed: 0, open: 0, closurePct: 0 },
    High: { total: 0, closed: 0, open: 0, closurePct: 0 },
    Medium: { total: 0, closed: 0, open: 0, closurePct: 0 },
    Low: { total: 0, closed: 0, open: 0, closurePct: 0 },
    Info: { total: 0, closed: 0, open: 0, closurePct: 0 },
  };

  const allDurations: number[] = [];
  const critHighDurations: number[] = [];
  let totalCount = 0;
  let closedCount = 0;

  for (const audit of audits) {
    const baselineDate = audit.stage1DeliveryDate || audit.startDate;
    for (const f of audit.findings) {
      totalCount++;
      const bucket = bySeverity[f.severity];
      bucket.total++;

      const isClosed =
        f.currentStatus === 'Closed' || f.currentStatus === 'Risk Accepted';
      if (isClosed) {
        closedCount++;
        bucket.closed++;
        const closedDate =
          f.closureDate ||
          f.retestHistory.find((r) => r.status === 'Closed')?.date ||
          audit.closureDate;
        const days = diffDays(baselineDate, closedDate);
        if (days !== null) {
          allDurations.push(days);
          if (f.severity === 'Critical' || f.severity === 'High') {
            critHighDurations.push(days);
          }
        }
      } else {
        bucket.open++;
      }
    }
  }

  (Object.keys(bySeverity) as SeverityLevel[]).forEach((sev) => {
    const b = bySeverity[sev];
    b.closurePct = b.total > 0 ? Math.round((b.closed / b.total) * 100) : 0;
  });

  const avg = (arr: number[]): number | null =>
    arr.length > 0
      ? Number((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(1))
      : null;

  return {
    averageMttrDays: avg(allDurations),
    criticalHighMttrDays: avg(critHighDurations),
    fastestClosureDays:
      allDurations.length > 0 ? Math.min(...allDurations) : null,
    closedCount,
    totalCount,
    overallClosureRatePct:
      totalCount > 0 ? Math.round((closedCount / totalCount) * 100) : 0,
    bySeverity,
  };
}

/**
 * Pure helper for keyboard J / K triage stepping across a filtered finding list.
 */
export function getNextFindingIdByKey(
  findingIds: string[],
  currentId: string,
  direction: 'next' | 'prev'
): string | null {
  if (findingIds.length === 0) return null;
  const idx = findingIds.indexOf(currentId);
  if (idx === -1) return findingIds[0];
  if (direction === 'next') {
    return findingIds[Math.min(findingIds.length - 1, idx + 1)];
  }
  return findingIds[Math.max(0, idx - 1)];
}

import { Audit, Finding, FindingStatus } from '../types/vapt';
import { computeClosureReadiness } from './cvss';

export interface IterationHistorySummary {
  iterationNumber: number;
  title: string;
  date: string;
  leadTester: string;
  closedCount: number;
  totalCount: number;
  percentage: number;
}

/**
 * Reconstructs a faithful, non-mutating point-in-time snapshot of an audit
 * "as of Retest #targetIteration".
 *
 * - Keeps only iterations and finding retestHistory entries with iterationNumber <= targetIteration.
 * - Rolls each finding's currentStatus back to its latest status at or before targetIteration,
 *   or falls back to its locked stage1Status if untouched by that round.
 * - Clears closureDate when a finding was not Closed at round targetIteration.
 */
export function buildAuditSnapshotAtIteration(
  audit: Audit,
  targetIteration: number
): Audit {
  const k = Math.max(0, Math.floor(targetIteration));

  const filteredIterations = audit.iterations
    .filter((iter) => iter.iterationNumber <= k)
    .sort((a, b) => a.iterationNumber - b.iterationNumber)
    .map((iter) => ({ ...iter }));

  const snapshotFindings: Finding[] = audit.findings.map((finding) => {
    const historyUpToK = finding.retestHistory
      .filter((entry) => entry.iterationNumber <= k)
      .sort((a, b) => a.iterationNumber - b.iterationNumber)
      .map((entry) => ({
        ...entry,
        pocs: entry.pocs.map((p) => ({ ...p })),
      }));

    const latestEntry = historyUpToK[historyUpToK.length - 1];
    const resolvedStatus: FindingStatus = latestEntry
      ? latestEntry.status
      : finding.stage1Status;

    const resolvedClosureDate =
      resolvedStatus === 'Closed'
        ? latestEntry?.date || finding.closureDate
        : undefined;

    return {
      ...finding,
      affectedHosts: finding.affectedHosts.map((h) => ({ ...h })),
      pocs: finding.pocs.map((p) => ({ ...p })),
      compliance: { ...finding.compliance },
      retestHistory: historyUpToK,
      currentStatus: resolvedStatus,
      closureDate: resolvedClosureDate,
      clientRetestRequest: undefined,
    };
  });

  const readiness = computeClosureReadiness(
    snapshotFindings,
    audit.riskAcceptedOverride
  );
  const matchingIter = filteredIterations.find((i) => i.iterationNumber === k);

  return {
    ...audit,
    currentIteration: k,
    stage:
      k === 0
        ? 'Stage 1'
        : readiness.isReadyForClosure
        ? 'Closed'
        : 'Stage 2',
    reportVersion: k === 0 ? 'v1.0-SNAPSHOT' : `v2.${k}-SNAPSHOT`,
    closureDate:
      readiness.isReadyForClosure && matchingIter
        ? matchingIter.completedAt || matchingIter.startedAt
        : undefined,
    iterations: filteredIterations,
    findings: snapshotFindings,
  };
}

/**
 * Returns newest-first summary metadata for every recorded Stage 2 retest round (1..maxIter),
 * computing accurate point-in-time closure counts for each round.
 */
export function getRetestIterationHistorySummaries(
  audit: Audit
): IterationHistorySummary[] {
  const iterNumbers = new Set<number>();

  for (const iter of audit.iterations) {
    if (iter.iterationNumber > 0) iterNumbers.add(iter.iterationNumber);
  }
  for (const f of audit.findings) {
    for (const entry of f.retestHistory) {
      if (entry.iterationNumber > 0) iterNumbers.add(entry.iterationNumber);
    }
  }

  const sortedDesc = Array.from(iterNumbers).sort((a, b) => b - a);
  const iterMetaByNum = new Map(
    audit.iterations.map((iter) => [iter.iterationNumber, iter])
  );

  return sortedDesc.map((num) => {
    const snapshot = buildAuditSnapshotAtIteration(audit, num);
    const readiness = computeClosureReadiness(
      snapshot.findings,
      snapshot.riskAcceptedOverride
    );
    const meta = iterMetaByNum.get(num);

    // Fallback metadata from finding retest entries if audit.iterations is sparse
    let fallbackDate = '';
    let fallbackTester = '';
    if (!meta) {
      for (const f of audit.findings) {
        const hit = f.retestHistory.find((r) => r.iterationNumber === num);
        if (hit) {
          if (hit.date && hit.date > fallbackDate) fallbackDate = hit.date;
          if (!fallbackTester && hit.testerName) fallbackTester = hit.testerName;
        }
      }
    }

    return {
      iterationNumber: num,
      title: meta?.title || `Retest Iteration #${num}`,
      date: meta?.completedAt || meta?.startedAt || fallbackDate || 'Recorded',
      leadTester: meta?.leadTester || fallbackTester || audit.leadAuditor,
      closedCount: readiness.closedCount,
      totalCount: readiness.total,
      percentage: readiness.percentage,
    };
  });
}

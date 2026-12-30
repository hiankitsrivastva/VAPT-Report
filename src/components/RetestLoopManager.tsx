import React, { useState } from 'react';
import {
  Lock,
  Plus,
  CheckCircle2,
  AlertTriangle,
  FileText,
  FileSpreadsheet,
  Award,
  Upload,
  Clock,
  ArrowRight,
} from 'lucide-react';
import {
  Audit,
  ClientOrganization,
  BrandingSettings,
  Finding,
  FindingStatus,
  PoCEvidence,
} from '../types/vapt';
import { computeClosureReadiness } from '../utils/cvss';
import {
  generateWordReportDocx,
  generateExcelTrackerXlsx,
} from '../utils/reportExporter';
import { makeTerminalSvgDataUrl } from '../data/seedData';

interface RetestLoopManagerProps {
  audit: Audit;
  client: ClientOrganization;
  branding: BrandingSettings;
  onUpdateAudit: (updated: Audit) => void;
}

export const RetestLoopManager: React.FC<RetestLoopManagerProps> = ({
  audit,
  client,
  branding,
  onUpdateAudit,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'open' | 'requested'>(
    'all'
  );
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(
    audit.findings[0]?.id || null
  );
  const [newStatus, setNewStatus] = useState<FindingStatus>('Closed');
  const [testerRemarks, setTesterRemarks] = useState(
    'Verified patch in latest build. Parameterized queries and strict authorization controls confirmed.'
  );
  const [attachedRetestPocs, setAttachedRetestPocs] = useState<PoCEvidence[]>(
    []
  );
  const [exportingMsg, setExportingMsg] = useState<string | null>(null);

  const readiness = computeClosureReadiness(
    audit.findings,
    audit.riskAcceptedOverride
  );

  const filteredFindings = audit.findings.filter((f) => {
    if (filterMode === 'open') return f.currentStatus !== 'Closed';
    if (filterMode === 'requested') return Boolean(f.clientRetestRequest?.pending);
    return true;
  });

  const activeFinding =
    audit.findings.find((f) => f.id === selectedFindingId) ||
    filteredFindings[0] ||
    null;

  const handleLockStage1AndStartStage2 = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextIterNum = Math.max(1, audit.currentIteration + 1);
    const updated: Audit = {
      ...audit,
      stage: 'Stage 2',
      stage1Locked: true,
      stage1DeliveryDate: audit.stage1DeliveryDate || today,
      currentIteration: nextIterNum,
      reportVersion: `v2.${nextIterNum} (Retest Iteration #${nextIterNum})`,
      iterations:
        audit.iterations.length === 0
          ? [
              {
                iterationNumber: 1,
                title: 'Stage 2 — Confirmatory Retest Iteration #1',
                startedAt: today,
                leadTester: audit.leadAuditor,
                notes: 'Initial confirmatory retesting loop started after Stage 1 delivery.',
              },
            ]
          : audit.iterations,
    };
    onUpdateAudit(updated);
  };

  const handleStartNewIteration = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextIter =
      Math.max(
        audit.currentIteration,
        ...audit.iterations.map((i) => i.iterationNumber),
        0
      ) + 1;

    const updatedIterations = audit.iterations.map((it) =>
      it.iterationNumber === audit.currentIteration && !it.completedAt
        ? { ...it, completedAt: today }
        : it
    );

    updatedIterations.push({
      iterationNumber: nextIter,
      title: `Stage 2 — Confirmatory Retest Iteration #${nextIter}`,
      startedAt: today,
      leadTester: audit.leadAuditor,
      notes: `Confirmatory retesting cycle #${nextIter} verifying remaining open findings and client retest requests.`,
    });

    onUpdateAudit({
      ...audit,
      stage: 'Stage 2',
      currentIteration: nextIter,
      reportVersion: `v2.${nextIter} (Retest Iteration #${nextIter})`,
      iterations: updatedIterations,
    });
  };

  const handleAddSampleConfirmatoryPoC = (finding: Finding) => {
    const nextNum = attachedRetestPocs.length + 1;
    const poc: PoCEvidence = {
      id: `rt-poc-${Date.now()}`,
      orderNumber: nextNum,
      filename: `${nextNum}.png`,
      caption: `Retest #${Math.max(1, audit.currentIteration)} PoC ${nextNum} — Confirmatory Verification for ${finding.findingCode}`,
      dataUrl: makeTerminalSvgDataUrl(
        `Retest #${Math.max(1, audit.currentIteration)} Verification — ${finding.findingCode}`,
        `Re-evaluating ${finding.assetName} (${finding.title})`,
        [
          `Target: ${finding.assetName}`,
          `Verification Outcome: ${newStatus.toUpperCase()}`,
          newStatus === 'Closed'
            ? 'HTTP/2 403 Forbidden / Input Sanitized [FIXED & VERIFIED]'
            : 'Vulnerability Partially Reproducible on Secondary Endpoint',
        ],
        newStatus === 'Closed' ? '#16a34a' : '#d97706'
      ),
    };
    setAttachedRetestPocs([...attachedRetestPocs, poc]);
  };

  const handleUploadRetestImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = () => {
        const orderNum = attachedRetestPocs.length + idx + 1;
        setAttachedRetestPocs((prev) => [
          ...prev,
          {
            id: `rt-poc-${Date.now()}-${idx}`,
            orderNumber: orderNum,
            filename: file.name,
            caption: `Retest #${Math.max(1, audit.currentIteration)} PoC ${orderNum} (${file.name})`,
            dataUrl: String(reader.result || ''),
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRecordRetestOutcome = (finding: Finding) => {
    const today = new Date().toISOString().slice(0, 10);
    const activeIter = Math.max(1, audit.currentIteration);

    const existingHistoryWithoutSameIter = finding.retestHistory.filter(
      (r) => r.iterationNumber !== activeIter
    );

    const updatedFinding: Finding = {
      ...finding,
      currentStatus: newStatus,
      closureDate: newStatus === 'Closed' ? today : undefined,
      affectedHosts: finding.affectedHosts.map((h) => ({
        ...h,
        status: newStatus,
      })),
      clientRetestRequest: finding.clientRetestRequest
        ? { ...finding.clientRetestRequest, pending: false }
        : undefined,
      retestHistory: [
        ...existingHistoryWithoutSameIter,
        {
          iterationNumber: activeIter,
          date: today,
          testerName: audit.leadAuditor,
          status: newStatus,
          testerRemarks: testerRemarks.trim() || `Marked ${newStatus} in Retest #${activeIter}.`,
          clientFixNotes: finding.clientRetestRequest?.fixNotes,
          pocs: attachedRetestPocs,
        },
      ].sort((a, b) => a.iterationNumber - b.iterationNumber),
    };

    const nextFindings = audit.findings.map((f) =>
      f.id === finding.id ? updatedFinding : f
    );

    const nextReadiness = computeClosureReadiness(
      nextFindings,
      audit.riskAcceptedOverride
    );

    onUpdateAudit({
      ...audit,
      stage: nextReadiness.isReadyForClosure
        ? 'Closed'
        : audit.stage === 'Stage 1'
        ? 'Stage 2'
        : audit.stage,
      currentIteration: activeIter,
      closureDate: nextReadiness.isReadyForClosure ? today : audit.closureDate,
      findings: nextFindings,
    });

    setAttachedRetestPocs([]);
  };

  const handleMarkAllRemainingClosed = () => {
    const today = new Date().toISOString().slice(0, 10);
    const activeIter = Math.max(1, audit.currentIteration);

    const nextFindings: Finding[] = audit.findings.map((f) => {
      if (f.currentStatus === 'Closed') return f;
      return {
        ...f,
        currentStatus: 'Closed',
        closureDate: today,
        affectedHosts: f.affectedHosts.map((h) => ({ ...h, status: 'Closed' })),
        clientRetestRequest: f.clientRetestRequest
          ? { ...f.clientRetestRequest, pending: false }
          : undefined,
        retestHistory: [
          ...f.retestHistory.filter((r) => r.iterationNumber !== activeIter),
          {
            iterationNumber: activeIter,
            date: today,
            testerName: audit.leadAuditor,
            status: 'Closed',
            testerRemarks: `Verified complete remediation in Retest Iteration #${activeIter}. All attack vectors mitigated.`,
            pocs: [],
          },
        ],
      };
    });

    onUpdateAudit({
      ...audit,
      stage: 'Closed',
      currentIteration: activeIter,
      closureDate: today,
      reportVersion: 'v3.0-FINAL-CLOSURE',
      findings: nextFindings,
    });
  };

  const triggerWordExport = async (type: 'draft' | 'formal' | 'closure') => {
    setExportingMsg(`Generating ${type.toUpperCase()} Word (.docx) Report...`);
    await generateWordReportDocx(audit, client, branding, type);
    setExportingMsg(null);
  };

  return (
    <div className="space-y-6">
      {/* Stage 1 -> Stage 2 Lifecycle Banner & Closure Readiness Gate */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Stage 1 & Stage 2 Progression Card */}
        <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Two-Stage VAPT Audit Lifecycle
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                {audit.stage === 'Stage 1'
                  ? 'Stage 1 — Initial Baseline Assessment'
                  : audit.stage === 'Closed'
                  ? `Stage 2 Complete — 100% Closed (${audit.iterations.length} Retest Iterations)`
                  : `Stage 2 — Confirmatory Retesting Loop (Iteration #${audit.currentIteration})`}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!audit.stage1Locked ? (
                <button
                  type="button"
                  onClick={handleLockStage1AndStartStage2}
                  className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Lock className="h-3.5 w-3.5 text-slate-300" />
                  Lock Stage 1 Baseline & Transition to Stage 2
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartNewIteration}
                  className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Next Retest Iteration (#{audit.currentIteration + 1})
                </button>
              )}
            </div>
          </div>

          {/* Chronological Iteration Timeline */}
          <div className="border-t border-slate-200 pt-4">
            <div className="text-xs font-semibold text-slate-700 mb-3">
              Engagement Timeline & Deliverable Snapshots
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">Stage 1 Baseline</span>
                  <span className="font-mono text-slate-500">
                    {audit.stage1DeliveryDate || audit.startDate}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {audit.findings.length} initial findings baseline ({audit.stage1Locked ? 'Snapshot Locked' : 'In Progress'}).
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => triggerWordExport('formal')}
                    className="flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <FileText className="h-3 w-3 text-sky-600" />
                    Stage 1 .DOCX
                  </button>
                  <button
                    type="button"
                    onClick={() => generateExcelTrackerXlsx(audit, client, branding)}
                    className="flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <FileSpreadsheet className="h-3 w-3 text-emerald-600" />
                    Stage 1 .XLSX
                  </button>
                </div>
              </div>

              {audit.iterations.map((iter) => (
                <div
                  key={iter.iterationNumber}
                  className="rounded-lg border border-sky-200 bg-sky-50/40 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900">
                      Retest Iteration #{iter.iterationNumber}
                    </span>
                    <span className="font-mono text-slate-500">
                      {iter.completedAt || iter.startedAt}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">{iter.notes}</p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => triggerWordExport('draft')}
                      className="flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <FileText className="h-3 w-3 text-amber-600" />
                      Draft .DOCX
                    </button>
                    <button
                      type="button"
                      onClick={() => generateExcelTrackerXlsx(audit, client, branding)}
                      className="flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <FileSpreadsheet className="h-3 w-3 text-emerald-600" />
                      Iter #{iter.iterationNumber} .XLSX
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 100% Closure Readiness Gate Card */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Closure Gate (100% Required)
              </span>
              <span className="font-mono text-sm font-bold tabular-nums text-slate-900">
                {readiness.closedCount} / {readiness.total} Closed ({readiness.percentage}%)
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full transition-all ${
                  readiness.isReadyForClosure ? 'bg-emerald-600' : 'bg-sky-600'
                }`}
                style={{ width: `${readiness.percentage}%` }}
              />
            </div>

            <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
              <span>Closed: <strong className="font-mono text-emerald-700">{readiness.closedCount}</strong></span>
              <span>·</span>
              <span>Partially Fixed: <strong className="font-mono text-amber-700">{readiness.partiallyFixedCount}</strong></span>
              <span>·</span>
              <span>Open: <strong className="font-mono text-red-700">{readiness.openCount}</strong></span>
              {readiness.riskAcceptedCount > 0 && (
                <>
                  <span>·</span>
                  <span>Risk Accepted: <strong className="font-mono text-slate-800">{readiness.riskAcceptedCount}</strong></span>
                </>
              )}
            </div>

            <label className="flex items-start gap-2 pt-1 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(audit.riskAcceptedOverride)}
                onChange={(e) =>
                  onUpdateAudit({
                    ...audit,
                    riskAcceptedOverride: e.target.checked,
                  })
                }
                className="mt-0.5 rounded border-slate-200"
              />
              <span>
                Allow formal CISO sign-off override for <code className="font-mono">Risk Accepted</code> exceptions
              </span>
            </label>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            {!readiness.isReadyForClosure && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    {readiness.total - readiness.closedCount} finding(s) must be closed to unlock Final Closure Report.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleMarkAllRemainingClosed}
                  className="rounded bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
                >
                  Verify & Close All
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={!readiness.isReadyForClosure}
              onClick={() => triggerWordExport('closure')}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
            >
              <Award className="h-4 w-4" />
              {readiness.isReadyForClosure
                ? 'Generate Final Closure Report & Certificate (.DOCX)'
                : 'Closure Report Locked Until 100% Closed'}
            </button>
          </div>
        </div>
      </div>

      {exportingMsg && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-900">
          {exportingMsg}
        </div>
      )}

      {/* Retesting Workbench Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List of Findings for Retesting */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Findings Retest Queue
            </h3>
            <div className="flex items-center gap-1 rounded-lg bg-slate-200/80 p-1">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  filterMode === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600'
                }`}
              >
                All ({audit.findings.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('open')}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  filterMode === 'open'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600'
                }`}
              >
                Still Open ({readiness.total - readiness.closedCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('requested')}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  filterMode === 'requested'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600'
                }`}
              >
                Client Retest Req (
                {audit.findings.filter((f) => f.clientRetestRequest?.pending).length})
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {filteredFindings.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No findings match the current retest filter.
              </div>
            ) : (
              filteredFindings.map((f) => {
                const isSelected = activeFinding?.id === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFindingId(f.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      isSelected ? 'bg-slate-100/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono">
                      <span>
                        {f.findingCode} · {f.severity} ({f.cvssScore.toFixed(1)})
                      </span>
                      <span
                        className={`font-semibold ${
                          f.currentStatus === 'Closed'
                            ? 'text-emerald-700'
                            : f.currentStatus === 'Partially Fixed'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {f.currentStatus}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {f.title}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      <span>Stage 1: {f.stage1Status}</span>
                      {f.retestHistory.map((r) => (
                        <span key={r.iterationNumber}>
                          {' '}
                          → Retest {r.iterationNumber}: {r.status}
                        </span>
                      ))}
                    </div>
                    {f.clientRetestRequest?.pending && (
                      <div className="mt-2 rounded bg-sky-100/80 px-2.5 py-1 text-xs font-medium text-sky-900 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-sky-700 shrink-0" />
                        <span>Client requested retest: {f.clientRetestRequest.patchVersionOrCommit || 'Patch deployed'}</span>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Finding Retest Recorder & History */}
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-6">
          {activeFinding ? (
            <>
              <div className="border-b border-slate-200 pb-4">
                <div className="text-xs font-mono text-slate-500">
                  {activeFinding.findingCode} · {activeFinding.assetName} · CVSS {activeFinding.cvssScore.toFixed(1)} ({activeFinding.severity})
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  {activeFinding.title}
                </h3>

                {/* Chronological Status Chain */}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-200">
                  <span className="font-semibold">Chronological History:</span>
                  <span className="font-mono">Stage 1: {activeFinding.stage1Status}</span>
                  {activeFinding.retestHistory.map((rt) => (
                    <React.Fragment key={rt.iterationNumber}>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-mono font-semibold">
                        Retest #{rt.iterationNumber}: {rt.status} ({rt.date})
                      </span>
                    </React.Fragment>
                  ))}
                </div>

                {activeFinding.clientRetestRequest && (
                  <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3.5 space-y-1">
                    <div className="text-xs font-bold text-sky-950">
                      Client Fix Notes & Retest Submission ({activeFinding.clientRetestRequest.requestedAt})
                    </div>
                    <div className="text-xs text-sky-900">
                      <strong>Submitted by:</strong> {activeFinding.clientRetestRequest.requestedBy} ({activeFinding.clientRetestRequest.patchVersionOrCommit})
                    </div>
                    <div className="text-xs text-sky-900">
                      <strong>Fix Notes:</strong> {activeFinding.clientRetestRequest.fixNotes}
                    </div>
                  </div>
                )}
              </div>

              {/* Record Confirmatory Retest Iteration Entry */}
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-slate-900">
                  Record Retest Iteration #{Math.max(1, audit.currentIteration)} Verification Result
                </h4>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Updated Finding Status
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        'Closed',
                        'Partially Fixed',
                        'Open',
                        'Reopened',
                        'Risk Accepted',
                      ] as FindingStatus[]
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setNewStatus(st)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          newStatus === st
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="retest-remarks-textarea"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Pentester Retest Remarks & Confirmatory Technical Notes
                  </label>
                  <textarea
                    id="retest-remarks-textarea"
                    rows={3}
                    value={testerRemarks}
                    onChange={(e) => setTesterRemarks(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                {/* Confirmatory Retest PoCs */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Numbered Confirmatory Retest PoCs ({attachedRetestPocs.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddSampleConfirmatoryPoC(activeFinding)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        + Capture Verification Terminal Screenshot
                      </button>
                      <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload Retest PoC Images</span>
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          onChange={handleUploadRetestImage}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {attachedRetestPocs.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      {attachedRetestPocs.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1.5"
                        >
                          <img
                            src={p.dataUrl}
                            alt={p.caption}
                            className="w-full h-28 object-cover rounded border border-slate-200"
                          />
                          <div className="text-[11px] font-medium text-slate-700 truncate">
                            {p.caption}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleRecordRetestOutcome(activeFinding)}
                  className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Save Retest #{Math.max(1, audit.currentIteration)} Result ({newStatus})
                </button>
              </div>

              {/* Prior Retest Iteration History List */}
              {activeFinding.retestHistory.length > 0 && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Recorded Retest Iteration Log
                  </h4>
                  {activeFinding.retestHistory.map((rt) => (
                    <div
                      key={rt.iterationNumber}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900">
                          Retest Iteration #{rt.iterationNumber} — Status: {rt.status}
                        </span>
                        <span className="font-mono text-slate-500">
                          {rt.date} · {rt.testerName}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">{rt.testerRemarks}</p>
                      {rt.pocs && rt.pocs.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {rt.pocs.map((p) => (
                            <div key={p.id} className="space-y-1">
                              <img
                                src={p.dataUrl}
                                alt={p.caption}
                                className="w-full h-28 object-cover rounded border border-slate-200"
                              />
                              <div className="text-[11px] text-slate-600">{p.caption}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">
              Select a finding from the queue to record retest observations.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

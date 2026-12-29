import React, { useState } from 'react';
import {
  ShieldCheck,
  Download,
  FileText,
  FileSpreadsheet,
  Award,
  CheckCircle2,
  Send,
  ChevronDown,
  ChevronUp,
  Lock,
  ArrowLeft,
  Copy,
  Check,
} from 'lucide-react';
import {
  ClientOrganization,
  Audit,
  BrandingSettings,
  Finding,
  SeverityLevel,
} from '../types/vapt';
import { computeClosureReadiness } from '../utils/cvss';
import {
  SEVERITY_SOFT_CARD_CLASS,
  SEVERITY_TEXT_CLASS,
} from '../utils/severityColors';
import {
  generateWordReportDocx,
  generateExcelTrackerXlsx,
} from '../utils/reportExporter';

interface ClientPortalViewProps {
  client: ClientOrganization;
  clients: ClientOrganization[];
  clientAudits: Audit[];
  branding: BrandingSettings;
  onSelectClient: (clientId: string) => void;
  onSubmitRetestRequest: (
    auditId: string,
    findingId: string,
    payload: {
      requestedBy: string;
      fixNotes: string;
      patchVersionOrCommit: string;
    }
  ) => void;
  onExitPortal: () => void;
}

export const ClientPortalView: React.FC<ClientPortalViewProps> = ({
  client,
  clients,
  clientAudits,
  branding,
  onSelectClient,
  onSubmitRetestRequest,
  onExitPortal,
}) => {
  const [selectedAuditId, setSelectedAuditId] = useState<string>(
    clientAudits[0]?.id || ''
  );
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedFindingId, setExpandedFindingId] = useState<string | null>(
    clientAudits[0]?.findings[0]?.id || null
  );
  const [retestFormFindingId, setRetestFormFindingId] = useState<string | null>(
    null
  );
  const [fixNotes, setFixNotes] = useState(
    'Implemented strict server-side ownership validation and parameterized query bindings in production build.'
  );
  const [patchCommit, setPatchCommit] = useState('Release v4.20.1 / PR #842');
  const [requestedBy, setRequestedBy] = useState(client.primaryContactName);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pinVerified, setPinVerified] = useState(true);
  const [pinInput, setPinInput] = useState('');

  const activeAudit =
    clientAudits.find((a) => a.id === selectedAuditId) || clientAudits[0];

  const shareableUrl = `${window.location.origin}/portal/${client.portalToken}`;

  const handleCopyPortalLink = () => {
    navigator.clipboard?.writeText(shareableUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (!pinVerified && client.portalPin) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-950 p-6 text-white space-y-4">
          <div className="flex items-center gap-2 text-sky-400">
            <Lock className="h-5 w-5" />
            <span className="text-xs font-mono uppercase tracking-wider">
              PIN-Protected Client Portal
            </span>
          </div>
          <h1 className="text-lg font-bold">{client.name} — Security Portal</h1>
          <p className="text-xs text-slate-400">
            Enter the 4-digit client access PIN (Demo PIN: <code className="text-sky-300 font-mono">{client.portalPin}</code>) to unlock VAPT deliverables and retest workflows.
          </p>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder={`Enter PIN (${client.portalPin})`}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white font-mono"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPinVerified(true)}
              className="w-full rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Unlock Client Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!activeAudit) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-slate-600">No audits available for this client.</p>
        <button
          type="button"
          onClick={onExitPortal}
          className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
        >
          Return to Auditor Workspace
        </button>
      </div>
    );
  }

  const readiness = computeClosureReadiness(
    activeAudit.findings,
    activeAudit.riskAcceptedOverride
  );

  const filteredFindings = activeAudit.findings.filter((f) => {
    if (severityFilter !== 'ALL' && f.severity !== severityFilter) return false;
    if (statusFilter !== 'ALL' && f.currentStatus !== statusFilter) return false;
    if (
      searchQuery.trim() &&
      !f.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !f.assetName.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !f.findingCode.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const severityCounts: Record<SeverityLevel, number> = {
    Critical: 0,
    High: 0,
    Medium: 0,
    Low: 0,
    Info: 0,
  };
  for (const f of activeAudit.findings) {
    severityCounts[f.severity]++;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract (3 zones separated by gap-8) */}
      <header className="flex items-center justify-between gap-3 sm:gap-8 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-900 text-white">
        <a
          href="#portal"
          onClick={(e) => {
            e.preventDefault();
          }}
          className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap truncate max-w-[195px] sm:max-w-none"
        >
          {branding.auditFirmName} — Client Portal
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          {clients.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onSelectClient(c.id);
                setSelectedAuditId('');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                c.id === client.id ? 'text-white underline underline-offset-4' : ''
              }`}
            >
              {c.name}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onExitPortal}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Exit Client Preview
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8 space-y-8">
        {/* Client Header & Shareable Link Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <div className="text-xs font-mono text-slate-500">
              /portal/{client.portalToken} · Access PIN: {client.portalPin || 'None'} · Primary CISO Contact: {client.primaryContactName}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              {client.name} — Multi-Audit Security & Retesting Portal
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPortalLink}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied Portal Link
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-600" />
                  Copy Shareable Portal Link
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPinVerified(false)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              Test PIN Lock Screen
            </button>
          </div>
        </div>

        {/* Multi-Audit Selector Tabs for the Organization */}
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Concurrent Engagements for {client.name} ({clientAudits.length} Audits)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {clientAudits.map((aud) => {
              const audReady = computeClosureReadiness(
                aud.findings,
                aud.riskAcceptedOverride
              );
              const isSelected = aud.id === activeAudit.id;
              return (
                <button
                  key={aud.id}
                  type="button"
                  onClick={() => {
                    setSelectedAuditId(aud.id);
                    setExpandedFindingId(aud.findings[0]?.id || null);
                  }}
                  className={`text-left rounded-xl border p-4 transition-all ${
                    isSelected
                      ? 'border-slate-900 bg-white shadow-sm ring-1 ring-slate-900'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs text-slate-500 flex items-center justify-between">
                    <span>{aud.assessmentType}</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {aud.stage === 'Stage 2'
                        ? `Stage 2 — Retest #${aud.currentIteration}`
                        : aud.stage}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-slate-900">
                    {aud.title}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
                    <span>{aud.scopeAssets.length} In-Scope Assets</span>
                    <span>
                      {audReady.closedCount}/{audReady.total} Closed ({audReady.percentage}%)
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Audit Summary & Downloads Center */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Posture & Progress */}
          <div className="lg:col-span-1 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Remediation Posture
              </h2>
              <span className="font-mono text-xs font-semibold text-slate-700">
                {activeAudit.reportVersion}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-600">Findings Closed</span>
                <span className="font-mono font-bold text-slate-900">
                  {readiness.closedCount} / {readiness.total} ({readiness.percentage}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full ${
                    readiness.isReadyForClosure ? 'bg-emerald-600' : 'bg-sky-600'
                  }`}
                  style={{ width: `${readiness.percentage}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2 pt-2 text-center">
              {(['Critical', 'High', 'Medium', 'Low', 'Info'] as SeverityLevel[]).map(
                (sev) => (
                  <div
                    key={sev}
                    className={`rounded-lg border p-2 ${SEVERITY_SOFT_CARD_CLASS[sev].box}`}
                  >
                    <div
                      className={`text-xs font-bold font-mono tabular-nums ${SEVERITY_SOFT_CARD_CLASS[sev].count}`}
                    >
                      {severityCounts[sev]}
                    </div>
                    <div
                      className={`text-[10px] font-medium ${SEVERITY_SOFT_CARD_CLASS[sev].label}`}
                    >
                      {sev}
                    </div>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Client Downloads Center organized by Stage */}
          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 text-sky-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Official Deliverables & Downloads Center (One-Click .DOCX & .XLSX)
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                Organized by Lifecycle Stage
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Stage 1 Package */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between space-y-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    1. Stage 1 Report & Baseline Tracker
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Formal initial assessment Word report and baseline vulnerability spreadsheet.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      generateWordReportDocx(
                        activeAudit,
                        client,
                        branding,
                        'formal'
                      )
                    }
                    className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <FileText className="h-3.5 w-3.5 text-sky-400" />
                    Download Formal Report (.DOCX)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      generateExcelTrackerXlsx(activeAudit, client, branding)
                    }
                    className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    Download Excel Tracker (.XLSX)
                  </button>
                </div>
              </div>

              {/* Stage 2 Iterations Package */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between space-y-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    2. Stage 2 Iteration Trackers & Drafts
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Working review draft with inline discussion notes and multi-iteration status columns.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      generateWordReportDocx(
                        activeAudit,
                        client,
                        branding,
                        'draft'
                      )
                    }
                    className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <FileText className="h-3.5 w-3.5 text-amber-600" />
                    Download Review Draft (.DOCX)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      generateExcelTrackerXlsx(activeAudit, client, branding)
                    }
                    className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    Retest Iteration #{activeAudit.currentIteration} (.XLSX)
                  </button>
                </div>
              </div>

              {/* Final Closure Package */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between space-y-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    3. Final Closure Report & Certificate
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Unlocked when 100% of vulnerabilities are verified Closed ({readiness.closedCount}/{readiness.total}).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!readiness.isReadyForClosure}
                  onClick={() =>
                    generateWordReportDocx(
                      activeAudit,
                      client,
                      branding,
                      'closure'
                    )
                  }
                  className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500"
                >
                  <Award className="h-3.5 w-3.5" />
                  {readiness.isReadyForClosure
                    ? 'Download Closure Report (.DOCX)'
                    : 'Locked (Requires 100% Closed)'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Findings List with "Mark Fixed & Request Retest" */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-base font-bold text-slate-900">
              Interactive Findings & Retest Request Queue ({filteredFindings.length})
            </h2>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by ID, Title, or Asset/IP..."
                aria-label="Filter client portal findings"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 w-56"
              />
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                aria-label="Filter by severity"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="ALL">All Severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="ALL">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Partially Fixed">Partially Fixed</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {filteredFindings.map((f) => {
              const isExpanded = expandedFindingId === f.id;
              const isRequesting = retestFormFindingId === f.id;
              return (
                <div key={f.id} className="p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                        <span className="font-bold text-slate-900">{f.findingCode}</span>
                        <span>·</span>
                        <span className={`font-bold ${SEVERITY_TEXT_CLASS[f.severity]}`}>
                          {f.severity.toUpperCase()} (CVSS {f.cvssScore.toFixed(1)})
                        </span>
                        <span>·</span>
                        <span>Target: {f.assetName}</span>
                        <span>·</span>
                        <span
                          className={`font-bold ${
                            f.currentStatus === 'Closed'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          Status: {f.currentStatus}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {f.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      {f.currentStatus !== 'Closed' && (
                        <button
                          type="button"
                          onClick={() =>
                            setRetestFormFindingId(
                              isRequesting ? null : f.id
                            )
                          }
                          className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {f.clientRetestRequest?.pending
                            ? 'Update Retest Request'
                            : 'Mark Fixed & Request Retest'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFindingId(isExpanded ? null : f.id)
                        }
                        className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        {isExpanded ? (
                          <>
                            Hide Details <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Technical Details & PoCs <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {f.clientRetestRequest?.pending && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950 flex items-center justify-between">
                      <div>
                        <strong>Retest Queued for Pentester:</strong> {f.clientRetestRequest.fixNotes} ({f.clientRetestRequest.patchVersionOrCommit})
                      </div>
                      <span className="font-mono text-sky-700">
                        Submitted {f.clientRetestRequest.requestedAt}
                      </span>
                    </div>
                  )}

                  {/* Mark Fixed & Request Retest Form */}
                  {isRequesting && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3">
                      <div className="text-xs font-bold text-slate-900">
                        Submit Remediation Evidence & Queue Finding for Stage 2 Retesting
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Submitted By (Developer / SecOps Lead)
                          </label>
                          <input
                            type="text"
                            value={requestedBy}
                            onChange={(e) => setRequestedBy(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Release Version / Commit Hash
                          </label>
                          <input
                            type="text"
                            value={patchCommit}
                            onChange={(e) => setPatchCommit(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-900"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Engineering Fix Notes / Patch Description
                        </label>
                        <textarea
                          rows={2}
                          value={fixNotes}
                          onChange={(e) => setFixNotes(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setRetestFormFindingId(null)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSubmitRetestRequest(activeAudit.id, f.id, {
                              requestedBy,
                              fixNotes,
                              patchVersionOrCommit: patchCommit,
                            });
                            setRetestFormFindingId(null);
                          }}
                          className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          Queue for Next Pentester Retest Iteration
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Expanded Technical Details */}
                  {isExpanded && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <div className="font-bold text-slate-900 mb-1">
                            Technical Description
                          </div>
                          <p className="text-slate-700 leading-relaxed">
                            {f.description}
                          </p>
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 mb-1">
                            Business & Security Impact
                          </div>
                          <p className="text-slate-700 leading-relaxed">
                            {f.businessImpact}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-200 pt-4">
                        <div>
                          <div className="font-bold text-slate-900 mb-1">
                            Steps to Reproduce
                          </div>
                          <pre className="whitespace-pre-wrap font-sans text-slate-700 leading-relaxed">
                            {f.stepsToReproduce}
                          </pre>
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 mb-1">
                            Recommended Engineering Remediation
                          </div>
                          <p className="text-slate-700 leading-relaxed">
                            {f.remediation}
                          </p>
                        </div>
                      </div>

                      {f.pocs.length > 0 && (
                        <div className="border-t border-slate-200 pt-4 space-y-2">
                          <div className="font-bold text-slate-900">
                            Proof of Concept Screenshots ({f.pocs.length})
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {f.pocs.map((p) => (
                              <div
                                key={p.id}
                                className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5"
                              >
                                <img
                                  src={p.dataUrl}
                                  alt={p.caption}
                                  className="w-full h-auto rounded border border-slate-200"
                                />
                                <div className="text-[11px] font-medium text-slate-600">
                                  {p.caption}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};

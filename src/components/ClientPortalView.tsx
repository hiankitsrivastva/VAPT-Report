import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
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
  Search,
  Building2,
  ChevronLeft,
  ChevronRight,
  History,
  X,
} from 'lucide-react';
import {
  ClientOrganization,
  Audit,
  AuditStage,
  AssessmentType,
  BrandingSettings,
  Finding,
  SeverityLevel,
} from '../types/vapt';
import { computeClosureReadiness } from '../utils/cvss';
import { paginateItems } from '../utils/portfolioScale';
import {
  SEVERITY_SOFT_CARD_CLASS,
  SEVERITY_TEXT_CLASS,
} from '../utils/severityColors';
import {
  generateWordReportDocx,
  generateExcelTrackerXlsx,
} from '../utils/reportExporter';
import {
  buildAuditSnapshotAtIteration,
  getRetestIterationHistorySummaries,
} from '../utils/iterationSnapshot';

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
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const switcherRef = useRef<HTMLDivElement>(null);
  const switcherInputRef = useRef<HTMLInputElement>(null);

  // Scalable Concurrent Engagements table controls
  const [auditSearchQuery, setAuditSearchQuery] = useState('');
  const [auditStageFilter, setAuditStageFilter] = useState<'ALL' | AuditStage>('ALL');
  const [auditTypeFilter, setAuditTypeFilter] = useState<'ALL' | AssessmentType>('ALL');
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(5);

  // Stage 2 Iteration History modal state
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [lastDownloadedKey, setLastDownloadedKey] = useState<string | null>(
    null
  );
  const downloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedAuditId(clientAudits[0]?.id || '');
    setExpandedFindingId(clientAudits[0]?.findings[0]?.id || null);
    setRequestedBy(client.primaryContactName);
    setAuditSearchQuery('');
    setAuditStageFilter('ALL');
    setAuditTypeFilter('ALL');
    setAuditPage(1);
  }, [client.id, client.primaryContactName, clientAudits]);

  useEffect(() => {
    setAuditPage(1);
  }, [auditSearchQuery, auditStageFilter, auditTypeFilter, auditPageSize]);

  useEffect(() => {
    if (!switcherOpen) return;
    setTimeout(() => switcherInputRef.current?.focus(), 10);
    const onDocClick = (e: MouseEvent) => {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setSwitcherOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [switcherOpen]);

  const { visibleSwitcherClients, totalMatchingClients } = useMemo(() => {
    const q = switcherQuery.trim().toLowerCase();
    const matches = q
      ? clients.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.industry.toLowerCase().includes(q) ||
            c.primaryContactName.toLowerCase().includes(q)
        )
      : clients;
    return {
      visibleSwitcherClients: matches.slice(0, 15),
      totalMatchingClients: matches.length,
    };
  }, [clients, switcherQuery]);

  const activeAudit =
    clientAudits.find((a) => a.id === selectedAuditId) || clientAudits[0];

  useEffect(() => {
    setHistoryModalOpen(false);
    setLastDownloadedKey(null);
  }, [activeAudit?.id]);

  useEffect(() => {
    if (!historyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHistoryModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [historyModalOpen]);

  useEffect(() => {
    return () => {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
      }
    };
  }, []);

  const iterationHistory = useMemo(
    () => (activeAudit ? getRetestIterationHistorySummaries(activeAudit) : []),
    [activeAudit]
  );

  const markDownloaded = (key: string) => {
    setLastDownloadedKey(key);
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
    }
    downloadTimerRef.current = window.setTimeout(() => {
      setLastDownloadedKey((prev) => (prev === key ? null : prev));
    }, 2500);
  };

  const handleSnapshotDownload = (
    iterationNumber: number,
    format: 'docx' | 'xlsx'
  ) => {
    if (!activeAudit) return;
    const snapshot = buildAuditSnapshotAtIteration(activeAudit, iterationNumber);
    if (format === 'docx') {
      void generateWordReportDocx(snapshot, client, branding, 'draft');
    } else {
      generateExcelTrackerXlsx(snapshot, client, branding);
    }
    markDownloaded(`${iterationNumber}-${format}`);
  };

  const auditRows = useMemo(() => {
    return clientAudits.map((aud) => {
      const readiness = computeClosureReadiness(
        aud.findings,
        aud.riskAcceptedOverride
      );
      let openCriticalCount = 0;
      let openHighCount = 0;
      let pendingRetestCount = 0;
      for (const f of aud.findings) {
        if (f.currentStatus !== 'Closed') {
          if (f.severity === 'Critical') openCriticalCount++;
          else if (f.severity === 'High') openHighCount++;
        }
        if (f.clientRetestRequest?.pending) pendingRetestCount++;
      }
      return {
        audit: aud,
        readiness,
        openCriticalCount,
        openHighCount,
        pendingRetestCount,
      };
    });
  }, [clientAudits]);

  const stageCounts = useMemo(() => {
    const counts: Record<'ALL' | AuditStage, number> = {
      ALL: auditRows.length,
      'Stage 1': 0,
      'Stage 2': 0,
      Closed: 0,
    };
    for (const row of auditRows) {
      counts[row.audit.stage]++;
    }
    return counts;
  }, [auditRows]);

  const availableAssessmentTypes = useMemo(() => {
    const set = new Set<AssessmentType>();
    for (const aud of clientAudits) {
      set.add(aud.assessmentType);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [clientAudits]);

  const filteredAuditRows = useMemo(() => {
    const q = auditSearchQuery.trim().toLowerCase();
    return auditRows.filter(({ audit }) => {
      if (auditStageFilter !== 'ALL' && audit.stage !== auditStageFilter) {
        return false;
      }
      if (
        auditTypeFilter !== 'ALL' &&
        audit.assessmentType !== auditTypeFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${audit.title} ${audit.assessmentType} ${audit.reportVersion} ${audit.leadAuditor}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditRows, auditSearchQuery, auditStageFilter, auditTypeFilter]);

  const auditPagination = useMemo(
    () => paginateItems(filteredAuditRows, auditPage, auditPageSize),
    [filteredAuditRows, auditPage, auditPageSize]
  );

  const isSelectedVisibleOnPage = Boolean(
    activeAudit &&
      auditPagination.pageItems.some((r) => r.audit.id === activeAudit.id)
  );

  const handleJumpToSelectedAudit = () => {
    if (!activeAudit) return;
    setAuditSearchQuery('');
    setAuditStageFilter('ALL');
    setAuditTypeFilter('ALL');
    const idx = auditRows.findIndex((r) => r.audit.id === activeAudit.id);
    if (idx >= 0) {
      setAuditPage(Math.floor(idx / auditPageSize) + 1);
    } else {
      setAuditPage(1);
    }
  };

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
      {/* Crisp Minimal Light Portal Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 px-4 sm:px-6 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <a
          href="#portal"
          onClick={(e) => {
            e.preventDefault();
          }}
          className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap truncate max-w-[210px] sm:max-w-none"
        >
          {branding.auditFirmName}
        </a>

        {/* Searchable Client Switcher (Scales cleanly to 100+ clients) */}
        <div ref={switcherRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setSwitcherOpen((prev) => !prev);
              setSwitcherQuery('');
            }}
            aria-haspopup="listbox"
            aria-expanded={switcherOpen}
            aria-label="Switch preview client"
            className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors max-w-[260px] sm:max-w-[320px]"
          >
            <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="truncate font-semibold">{client.name}</span>
            {clients.length > 1 && (
              <span className="hidden sm:inline font-mono text-[10px] text-slate-400 shrink-0">
                ({clients.length})
              </span>
            )}
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          </button>

          {switcherOpen && (
            <div
              role="dialog"
              aria-label="Select client portal"
              className="absolute left-1/2 -translate-x-1/2 sm:left-0 sm:translate-x-0 mt-1.5 w-[300px] sm:w-[340px] rounded-lg border border-slate-200 bg-white shadow-xl z-40 overflow-hidden"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  ref={switcherInputRef}
                  type="text"
                  value={switcherQuery}
                  onChange={(e) => setSwitcherQuery(e.target.value)}
                  placeholder={`Search ${clients.length} clients...`}
                  aria-label="Search clients in portal switcher"
                  className="flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              <div
                role="listbox"
                className="max-h-72 overflow-y-auto divide-y divide-slate-100"
              >
                {visibleSwitcherClients.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-slate-500">
                    No clients matching "{switcherQuery}".
                  </div>
                ) : (
                  visibleSwitcherClients.map((c) => {
                    const isCurrent = c.id === client.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="option"
                        aria-selected={isCurrent}
                        onClick={() => {
                          onSelectClient(c.id);
                          setSelectedAuditId('');
                          setSwitcherOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors ${
                          isCurrent ? 'bg-slate-100' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {c.industry} · {c.primaryContactName}
                          </div>
                        </div>
                        {isCurrent && (
                          <Check className="h-3.5 w-3.5 text-slate-900 shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-mono text-slate-500 flex items-center justify-between">
                <span>
                  Showing {visibleSwitcherClients.length} of {totalMatchingClients}
                </span>
                <span>Esc to close</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExitPortal}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Exit Preview
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 sm:px-8 py-8 space-y-8">
        {/* Client Header & Actions */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <div className="text-xs font-mono text-slate-400">
              /portal/{client.portalToken} · PIN {client.portalPin || 'None'} · {client.primaryContactName}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
              {client.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPortalLink}
              className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-green-700" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-500" />
                  Copy Link
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPinVerified(false)}
              className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              Test PIN Lock Screen
            </button>
          </div>
        </div>

        {/* Always-On Scalable Concurrent Engagements Table (Handles 1 to 50+ Audits) */}
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          {/* Compact Header */}
          <div className="border-b border-slate-100 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                Concurrent Engagements
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-400">
                ({clientAudits.length})
              </span>
              <span className="text-slate-300 hidden sm:inline">·</span>
              <span className="text-xs text-slate-500 truncate max-w-[320px]">
                Viewing:{' '}
                <strong className="font-medium text-slate-900">
                  {activeAudit.title}
                </strong>
              </span>
            </div>

            {!isSelectedVisibleOnPage && (
              <button
                type="button"
                onClick={handleJumpToSelectedAudit}
                className="text-xs font-medium text-slate-700 hover:text-slate-950 underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Jump to selected
              </button>
            )}
          </div>

          {/* Stage Tabs + Search + Assessment Type Filter */}
          <div className="border-b border-slate-100 bg-slate-50/50 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter engagements by lifecycle stage"
              className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-0.5"
            >
              {(['ALL', 'Stage 1', 'Stage 2', 'Closed'] as const).map((st) => {
                const isActive = auditStageFilter === st;
                const label = st === 'ALL' ? 'All' : st;
                return (
                  <button
                    key={st}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setAuditStageFilter(st)}
                    className={`px-2.5 py-1 rounded text-xs transition-colors whitespace-nowrap tabular-nums ${
                      isActive
                        ? 'bg-white text-slate-900 font-semibold shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    {label} ({stageCounts[st]})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={auditSearchQuery}
                  onChange={(e) => setAuditSearchQuery(e.target.value)}
                  placeholder="Search audit, type, or auditor..."
                  aria-label="Search client engagements"
                  className="w-56 rounded-md border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
                />
                {auditSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setAuditSearchQuery('')}
                    aria-label="Clear engagement search"
                    className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                value={auditTypeFilter}
                onChange={(e) =>
                  setAuditTypeFilter(e.target.value as 'ALL' | AssessmentType)
                }
                aria-label="Filter engagements by assessment type"
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="ALL">All Types</option>
                {availableAssessmentTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Compact Selectable Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pl-5 pr-3 font-medium whitespace-nowrap">
                    Engagement
                  </th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">
                    Stage
                  </th>
                  <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
                    Assets
                  </th>
                  <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
                    Open C / H
                  </th>
                  <th className="py-2.5 pl-3 pr-5 text-right font-medium whitespace-nowrap">
                    Closure
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {auditPagination.pageItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-8 text-center text-xs text-slate-500"
                    >
                      <div>No engagements match your current filters.</div>
                      <button
                        type="button"
                        onClick={() => {
                          setAuditSearchQuery('');
                          setAuditStageFilter('ALL');
                          setAuditTypeFilter('ALL');
                        }}
                        className="mt-2 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Clear Filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  auditPagination.pageItems.map(
                    ({
                      audit: aud,
                      readiness: audReady,
                      openCriticalCount,
                      openHighCount,
                      pendingRetestCount,
                    }) => {
                      const isSelected = aud.id === activeAudit.id;
                      return (
                        <tr
                          key={aud.id}
                          tabIndex={0}
                          role="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setSelectedAuditId(aud.id);
                            setExpandedFindingId(aud.findings[0]?.id || null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedAuditId(aud.id);
                              setExpandedFindingId(aud.findings[0]?.id || null);
                            }
                          }}
                          className={`cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900 focus-visible:-outline-offset-2 ${
                            isSelected
                              ? 'bg-slate-100/80'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-2.5 pl-5 pr-3 min-w-[220px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`inline-flex h-4 w-4 items-center justify-center rounded-full border shrink-0 ${
                                  isSelected
                                    ? 'border-slate-900 bg-slate-900 text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                                aria-hidden="true"
                              >
                                {isSelected && <Check className="h-2.5 w-2.5" />}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`truncate ${
                                      isSelected
                                        ? 'font-semibold text-slate-950'
                                        : 'font-medium text-slate-900'
                                    }`}
                                  >
                                    {aud.title}
                                  </span>
                                  {pendingRetestCount > 0 && (
                                    <span className="text-[11px] font-medium text-blue-600 whitespace-nowrap shrink-0">
                                      · {pendingRetestCount} retest req
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {aud.assessmentType} · {aud.reportVersion}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-700 font-mono tabular-nums whitespace-nowrap">
                            {aud.stage === 'Stage 2'
                              ? `Stage 2 · #${aud.currentIteration}`
                              : aud.stage}
                          </td>
                          <td className="py-2.5 px-3 text-right text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {aud.scopeAssets.length}
                          </td>
                          <td className="py-2.5 px-3 text-right text-xs font-mono tabular-nums whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                openCriticalCount > 0
                                  ? SEVERITY_TEXT_CLASS.Critical
                                  : 'text-slate-300'
                              }`}
                            >
                              {openCriticalCount}C
                            </span>{' '}
                            <span className="text-slate-200">/</span>{' '}
                            <span
                              className={`font-semibold ${
                                openHighCount > 0
                                  ? SEVERITY_TEXT_CLASS.High
                                  : 'text-slate-300'
                              }`}
                            >
                              {openHighCount}H
                            </span>
                          </td>
                          <td className="py-2.5 pl-3 pr-5 text-right text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <div className="hidden sm:block w-14 h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                                <div
                                  className="h-full bg-green-700"
                                  style={{ width: `${audReady.percentage}%` }}
                                />
                              </div>
                              <span>
                                {audReady.closedCount}/{audReady.total} (
                                {audReady.percentage}%)
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    }
                  )
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="border-t border-slate-100 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-3 font-mono tabular-nums">
              <span>
                Showing {auditPagination.startIndex}–{auditPagination.endIndex}{' '}
                of {auditPagination.total}
              </span>
              <select
                value={auditPageSize}
                onChange={(e) => setAuditPageSize(Number(e.target.value))}
                aria-label="Engagements per page"
                className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700"
              >
                <option value={5}>5 / page</option>
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 font-mono tabular-nums">
              <button
                type="button"
                disabled={auditPagination.page <= 1}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                aria-label="Previous engagements page"
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-2">
                Page {auditPagination.page} / {auditPagination.totalPages}
              </span>
              <button
                type="button"
                disabled={auditPagination.page >= auditPagination.totalPages}
                onClick={() =>
                  setAuditPage((p) =>
                    Math.min(auditPagination.totalPages, p + 1)
                  )
                }
                aria-label="Next engagements page"
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Active Audit Summary & Downloads Center */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Posture & Progress */}
          <div className="lg:col-span-1 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Remediation Posture
              </h2>
              <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                {activeAudit.reportVersion}
              </div>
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
                    Latest working draft and retest tracker, plus on-demand snapshots for prior rounds.
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void generateWordReportDocx(
                          activeAudit,
                          client,
                          branding,
                          'draft'
                        );
                        markDownloaded('latest-docx');
                      }}
                      className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <FileText className="h-3.5 w-3.5 text-amber-600" />
                      {activeAudit.currentIteration > 0
                        ? `Latest Review Draft #${activeAudit.currentIteration} (.DOCX)`
                        : 'Download Review Draft (.DOCX)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        generateExcelTrackerXlsx(activeAudit, client, branding);
                        markDownloaded('latest-xlsx');
                      }}
                      className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 tabular-nums"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                      {activeAudit.currentIteration > 0
                        ? `Latest Retest Tracker #${activeAudit.currentIteration} (.XLSX)`
                        : 'Baseline Tracker #0 (.XLSX)'}
                    </button>
                  </div>

                  {iterationHistory.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setHistoryModalOpen(true)}
                      className="w-full flex items-center justify-between pt-2 border-t border-slate-200/80 text-[11px] font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5 text-slate-500" />
                        <span>View Iteration History</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums">
                        {iterationHistory.length}{' '}
                        {iterationHistory.length === 1 ? 'round' : 'rounds'}
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      </span>
                    </button>
                  ) : (
                    <p className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-500">
                      Baseline only · no prior retest rounds
                    </p>
                  )}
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

      {historyModalOpen && activeAudit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setHistoryModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="iteration-history-modal-title"
            className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <h3
                  id="iteration-history-modal-title"
                  className="text-sm font-bold text-slate-900"
                >
                  Stage 2 Iteration History
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 truncate">
                  {activeAudit.title}
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span className="tabular-nums">
                    {iterationHistory.length}{' '}
                    {iterationHistory.length === 1 ? 'round' : 'rounds'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close iteration history"
                onClick={() => setHistoryModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-5 py-2.5 whitespace-nowrap">Round</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Date</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">
                      Lead Tester
                    </th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Closure</th>
                    <th className="px-5 py-2.5 text-right whitespace-nowrap">
                      Snapshot Exports
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {iterationHistory.map((item) => {
                    const docxKey = `${item.iterationNumber}-docx`;
                    const xlsxKey = `${item.iterationNumber}-xlsx`;
                    const isLatest =
                      item.iterationNumber === activeAudit.currentIteration;
                    return (
                      <tr
                        key={item.iterationNumber}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            Retest #{item.iterationNumber}
                          </span>
                          {isLatest && (
                            <span className="ml-2 text-[11px] font-medium text-slate-500">
                              Latest
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {item.date}
                        </td>
                        <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                          {item.leadTester}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                          {item.closedCount}/{item.totalCount} closed
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleSnapshotDownload(
                                  item.iterationNumber,
                                  'docx'
                                )
                              }
                              title={`Download Draft snapshot as of Retest #${item.iterationNumber}`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
                            >
                              {lastDownloadedKey === docxKey ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  Saved
                                </>
                              ) : (
                                '.docx'
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSnapshotDownload(
                                  item.iterationNumber,
                                  'xlsx'
                                )
                              }
                              title={`Download Tracker snapshot as of Retest #${item.iterationNumber}`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
                            >
                              {lastDownloadedKey === xlsxKey ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  Saved
                                </>
                              ) : (
                                '.xlsx'
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <p className="text-[11px] text-slate-500">
                Snapshot exports recreate each round as of that iteration with{' '}
                <span className="font-mono text-slate-600">_SNAPSHOT</span>{' '}
                filenames.
              </p>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

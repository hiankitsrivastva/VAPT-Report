import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Shield,
  FolderPlus,
  Sparkles,
  Calculator,
  BookOpen,
  FileText,
  FileSpreadsheet,
  Printer,
  Award,
  Layers,
  Server,
  CheckSquare,
  RefreshCw,
  Plus,
  Trash2,
  Edit3,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Menu,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Copy,
  Search,
  Command,
  BarChart3,
  Users,
  Check,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  VAPTWorkspaceState,
  Audit,
  Finding,
  AssessmentType,
  SeverityLevel,
  FindingStatus,
  PoCEvidence,
  ScopeAsset,
  ComplianceSettings,
  ReusableLibraryItem,
  ReportTemplate,
  NotificationPreferences,
  NotificationTarget,
} from './types/vapt';
import { INITIAL_VAPT_STATE, makeTerminalSvgDataUrl } from './data/seedData';
import {
  computeClosureReadiness,
  getContextualOwaspLabel,
  groupFindingsByAsset,
} from './utils/cvss';
import { getNextFindingIdByKey } from './utils/analytics';
import {
  SEVERITY_BADGE_CLASS,
  SEVERITY_TEXT_CLASS,
} from './utils/severityColors';
import {
  generateWordReportDocx,
  generateExcelTrackerXlsx,
} from './utils/reportExporter';
import { CVSSCalculatorModal } from './components/CVSSCalculatorModal';
import { PoCAnnotatorModal } from './components/PoCAnnotatorModal';
import { PoCFolderImporter } from './components/PoCFolderImporter';
import { RetestLoopManager } from './components/RetestLoopManager';
import { ClientPortalView } from './components/ClientPortalView';
import {
  AddLibraryToReportModal,
  BatchInsertResult,
} from './components/AddLibraryToReportModal';
import { partitionLibraryDuplicates } from './utils/libraryDuplicate';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { ClientsDirectoryView } from './components/ClientsDirectoryView';
import { ReportTemplateStudio } from './components/ReportTemplateStudio';
import { DEFAULT_REPORT_TEMPLATES } from './utils/reportTemplates';
import { paginateItems } from './utils/portfolioScale';
import {
  EnterpriseSidebar,
  MainSection,
  AuditTab,
} from './components/EnterpriseSidebar';
import { NotificationsCenter } from './components/NotificationsCenter';
import {
  MAX_STORED_EVENTS,
  createEventNotification,
} from './utils/notifications';
import { PaginatedA4Report } from './components/PaginatedA4Report';
import { LogoUploadControl } from './components/LogoUploadControl';

const STORAGE_KEY = 'aegis_vapt_workspace_v1';
const SIDEBAR_COLLAPSED_KEY = 'aegis_vapt_sidebar_collapsed';

const ASSESSMENT_TYPES: AssessmentType[] = [
  'Web Application',
  'Mobile App (Android / iOS)',
  'Network & Infrastructure',
  'API Security',
  'Cloud & Config Review',
  'Source Code Review',
];

const AUDIT_TAB_LABELS: Record<AuditTab, string> = {
  findings: 'Findings & AI Writeup',
  importer: 'PoC Folder & ZIP Importer',
  retesting: 'Stage 2 Retesting Loop',
  scope: 'Scope & Asset Inventory',
  compliance: 'Scoring & Compliance Matrix',
  deliverables: '3 Word Templates & Excel Engine',
};

export default function App() {
  const [state, setState] = useState<VAPTWorkspaceState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.clients?.length && parsed?.audits?.length) {
          return parsed;
        }
      }
    } catch {
      // fall through to seed data
    }
    return INITIAL_VAPT_STATE;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('localStorage quota warning:', e);
    }
  }, [state]);

  const [clientPortalMode, setClientPortalMode] = useState<boolean>(() =>
    window.location.pathname.startsWith('/portal/')
  );
  const [selectedClientId, setSelectedClientId] = useState<string>(
    state.clients[0]?.id || 'client-apex'
  );
  const [selectedAuditId, setSelectedAuditId] = useState<string>(
    state.audits[0]?.id || 'audit-apex-web-customer'
  );
  const [mainSection, setMainSection] = useState<MainSection>('portfolio');
  const [auditTab, setAuditTab] = useState<AuditTab>('findings');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [showAuditAnalytics, setShowAuditAnalytics] = useState(false);
  const [deliverablesTemplateId, setDeliverablesTemplateId] = useState(
    'preset-formal-vapt'
  );
  const [showDeliverablesPreview, setShowDeliverablesPreview] = useState(false);
  const deliverablesPrintRef = useRef<(() => void) | null>(null);

  // Findings tab sub-states
  const [groupingMode, setGroupingMode] = useState<'vulnerability' | 'asset'>(
    'vulnerability'
  );
  const [findingSearchQuery, setFindingSearchQuery] = useState('');
  const [findingSeverityFilter, setFindingSeverityFilter] = useState('ALL');
  const [findingStatusFilter, setFindingStatusFilter] = useState('ALL');
  const [selectedFindingId, setSelectedFindingId] = useState<string>(
    state.audits[0]?.findings[0]?.id || ''
  );
  const [selectedFindingIds, setSelectedFindingIds] = useState<string[]>([]);
  const [bulkOwnerInput, setBulkOwnerInput] = useState('');
  const [showCvssModal, setShowCvssModal] = useState(false);
  const [annotatingPoc, setAnnotatingPoc] = useState<PoCEvidence | null>(null);
  const [aiGeneratingId, setAiGeneratingId] = useState<string | null>(null);
  const [batchAiRunning, setBatchAiRunning] = useState(false);
  const [aiStatusBanner, setAiStatusBanner] = useState<{
    type: 'info' | 'success' | 'error';
    message: string;
  } | null>(null);

  // Portfolio filters & pagination (scales cleanly to 100+ clients / 500+ audits)
  const [portfolioSearch, setPortfolioSearch] = useState('');
  const [portfolioStageFilter, setPortfolioStageFilter] = useState('ALL');
  const [portfolioPage, setPortfolioPage] = useState(1);
  const [portfolioPageSize, setPortfolioPageSize] = useState(10);
  const [portfolioSortBy, setPortfolioSortBy] = useState<
    'risk_desc' | 'client_asc' | 'title_asc' | 'closure_asc'
  >('risk_desc');

  // Knowledge Base / Library filters & modal
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryCategoryFilter, setLibraryCategoryFilter] = useState('ALL');
  const [showNewLibraryModal, setShowNewLibraryModal] = useState(false);
  const [newLibTitle, setNewLibTitle] = useState('');
  const [newLibCategory, setNewLibCategory] =
    useState<AssessmentType>('Web Application');
  const [newLibSeverity, setNewLibSeverity] = useState<SeverityLevel>('High');
  const [newLibDesc, setNewLibDesc] = useState('');
  const [newLibImpact, setNewLibImpact] = useState('');
  const [newLibRemediation, setNewLibRemediation] = useState('');
  const [selectedLibraryIds, setSelectedLibraryIds] = useState<string[]>([]);
  const [libraryInsertItems, setLibraryInsertItems] = useState<
    ReusableLibraryItem[]
  >([]);
  const [lastLibraryTargetClientId, setLastLibraryTargetClientId] =
    useState('');
  const [lastLibraryTargetAuditId, setLastLibraryTargetAuditId] = useState('');

  // Undo recovery snapshot for single/bulk finding deletes and bulk status/severity edits
  const [undoSnapshot, setUndoSnapshot] = useState<{
    auditId: string;
    label: string;
    previousFindings: Finding[];
    previousSelectedFindingId: string;
    previousSelectedFindingIds: string[];
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  // Scope bulk paste
  const [bulkScopeText, setBulkScopeText] = useState('');
  const [scopeSearch, setScopeSearch] = useState('');

  // New Audit Modal
  const [showNewAuditModal, setShowNewAuditModal] = useState(false);
  const [newAuditTitle, setNewAuditTitle] = useState('');
  const [newAuditClientId, setNewAuditClientId] = useState(selectedClientId);
  const [newAuditClientSearch, setNewAuditClientSearch] = useState('');
  const [newAuditType, setNewAuditType] =
    useState<AssessmentType>('Web Application');

  // New Client Modal
  const [showNewClientModal, setShowNewClientModal] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientIndustry, setNewClientIndustry] = useState(
    'FinTech & Payments'
  );
  const [newClientContact, setNewClientContact] = useState('');

  const pinnedClientIds = state.pinnedClientIds || [];

  const handleTogglePinClient = (clientId: string) => {
    setState((prev) => {
      const current = prev.pinnedClientIds || [];
      const exists = current.includes(clientId);
      return {
        ...prev,
        pinnedClientIds: exists
          ? current.filter((id) => id !== clientId)
          : [...current, clientId],
      };
    });
  };

  const handleUpdateClientLogo = (
    clientId: string,
    logoDataUrl: string | undefined
  ) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) =>
        c.id === clientId ? { ...c, logoDataUrl } : c
      ),
    }));
  };

  const customReportTemplates = state.reportTemplates || [];

  const pushEventNotification = (
    input: Parameters<typeof createEventNotification>[0]
  ) => {
    const evt = createEventNotification(input);
    setState((prev) => ({
      ...prev,
      notifications: [evt, ...(prev.notifications || [])].slice(
        0,
        MAX_STORED_EVENTS
      ),
    }));
  };

  const handleMarkNotificationsRead = (ids: string[]) => {
    if (ids.length === 0) return;
    setState((prev) => ({
      ...prev,
      notificationReadIds: Array.from(
        new Set([...(prev.notificationReadIds || []), ...ids])
      ),
    }));
  };

  const handleDismissNotification = (id: string) => {
    setState((prev) => ({
      ...prev,
      notificationDismissedIds: Array.from(
        new Set([...(prev.notificationDismissedIds || []), id])
      ),
    }));
  };

  const handleClearReadEventNotifications = () => {
    setState((prev) => {
      const readSet = new Set(prev.notificationReadIds || []);
      const remainingEvents = (prev.notifications || []).filter(
        (evt) => !readSet.has(evt.id)
      );
      const liveReadIds = (prev.notificationReadIds || []).filter((id) =>
        id.startsWith('live:')
      );
      return {
        ...prev,
        notifications: remainingEvents,
        notificationReadIds: liveReadIds,
      };
    });
  };

  const handleUpdateNotificationPrefs = (next: NotificationPreferences) => {
    setState((prev) => ({
      ...prev,
      notificationPrefs: next,
    }));
  };

  const handleNavigateFromNotification = (target: NotificationTarget) => {
    setClientPortalMode(false);
    if (target.section === 'audit' && target.auditId) {
      const aud = state.audits.find((a) => a.id === target.auditId);
      if (aud) {
        setSelectedClientId(target.clientId || aud.clientId);
        setSelectedAuditId(aud.id);
        setMainSection('audit');
        const mappedTab: AuditTab =
          target.auditTab === 'retest'
            ? 'retesting'
            : target.auditTab === 'deliverables'
            ? 'deliverables'
            : 'findings';
        setAuditTab(mappedTab);
        if (target.findingId) {
          setFindingSearchQuery('');
          setFindingSeverityFilter('ALL');
          setFindingStatusFilter('ALL');
          setGroupingMode('vulnerability');
          setSelectedFindingId(target.findingId);
        } else {
          setSelectedFindingId(aud.findings[0]?.id || '');
        }
        return;
      }
    }
    setMainSection(target.section);
  };

  const handleSaveReportTemplate = (template: ReportTemplate) => {
    const existed = (state.reportTemplates || []).some(
      (t) => t.id === template.id
    );
    setState((prev) => {
      const current = prev.reportTemplates || [];
      const exists = current.some((t) => t.id === template.id);
      return {
        ...prev,
        reportTemplates: exists
          ? current.map((t) => (t.id === template.id ? template : t))
          : [...current, template],
      };
    });
    pushEventNotification({
      categoryLabel: 'Template',
      title: `${existed ? 'Updated' : 'Saved'} template: ${template.name}`,
      detail: `${template.category} · ${template.sections.filter((s) => s.enabled).length} enabled section(s)`,
      severity: 'info',
      target: { section: 'templates' },
    });
  };

  const handleDeleteReportTemplate = (templateId: string) => {
    setState((prev) => ({
      ...prev,
      reportTemplates: (prev.reportTemplates || []).filter(
        (t) => t.id !== templateId
      ),
    }));
  };

  const clientById = useMemo(
    () => new Map(state.clients.map((c) => [c.id, c])),
    [state.clients]
  );

  const activeAudit =
    state.audits.find((a) => a.id === selectedAuditId) || state.audits[0];
  const activeClient =
    clientById.get(activeAudit?.clientId || '') ||
    clientById.get(selectedClientId) ||
    state.clients[0];

  useEffect(() => {
    setPortfolioPage(1);
  }, [portfolioSearch, portfolioStageFilter, portfolioSortBy, portfolioPageSize]);

  const filteredPortfolioRows = useMemo(() => {
    const q = portfolioSearch.trim().toLowerCase();
    const rows = state.audits
      .map((aud) => {
        const client = clientById.get(aud.clientId);
        const readiness = computeClosureReadiness(
          aud.findings,
          aud.riskAcceptedOverride
        );
        const crit = aud.findings.filter((f) => f.severity === 'Critical').length;
        const high = aud.findings.filter((f) => f.severity === 'High').length;
        const med = aud.findings.filter((f) => f.severity === 'Medium').length;
        const openCritHigh = aud.findings.filter(
          (f) =>
            f.currentStatus !== 'Closed' &&
            (f.severity === 'Critical' || f.severity === 'High')
        ).length;
        const hasRetestReq = aud.findings.some(
          (f) => f.clientRetestRequest?.pending
        );
        return {
          audit: aud,
          client,
          readiness,
          crit,
          high,
          med,
          openCritHigh,
          hasRetestReq,
        };
      })
      .filter((row) => {
        if (!row.client) return false;
        if (
          portfolioStageFilter !== 'ALL' &&
          row.audit.stage !== portfolioStageFilter
        ) {
          return false;
        }
        if (q) {
          const hay =
            `${row.audit.title} ${row.client.name} ${row.client.industry} ${row.audit.assessmentType}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    rows.sort((a, b) => {
      switch (portfolioSortBy) {
        case 'client_asc':
          return (
            (a.client?.name || '').localeCompare(b.client?.name || '') ||
            a.audit.title.localeCompare(b.audit.title)
          );
        case 'title_asc':
          return a.audit.title.localeCompare(b.audit.title);
        case 'closure_asc':
          return (
            a.readiness.percentage - b.readiness.percentage ||
            b.openCritHigh - a.openCritHigh
          );
        case 'risk_desc':
        default:
          return (
            b.openCritHigh - a.openCritHigh ||
            Number(b.hasRetestReq) - Number(a.hasRetestReq) ||
            (a.client?.name || '').localeCompare(b.client?.name || '')
          );
      }
    });

    return rows;
  }, [state.audits, clientById, portfolioSearch, portfolioStageFilter, portfolioSortBy]);

  const portfolioPagination = useMemo(
    () => paginateItems(filteredPortfolioRows, portfolioPage, portfolioPageSize),
    [filteredPortfolioRows, portfolioPage, portfolioPageSize]
  );

  const matchingNewAuditClients = useMemo(() => {
    const q = newAuditClientSearch.trim().toLowerCase();
    const matches = q
      ? state.clients.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.industry.toLowerCase().includes(q)
        )
      : state.clients;
    return {
      visible: matches.slice(0, 12),
      total: matches.length,
    };
  }, [state.clients, newAuditClientSearch]);

  const filteredAuditFindings = (activeAudit?.findings || []).filter((f) => {
    if (
      findingSeverityFilter !== 'ALL' &&
      f.severity !== findingSeverityFilter
    ) {
      return false;
    }
    if (
      findingStatusFilter !== 'ALL' &&
      f.currentStatus !== findingStatusFilter
    ) {
      return false;
    }
    if (findingSearchQuery.trim()) {
      const q = findingSearchQuery.toLowerCase();
      return (
        f.title.toLowerCase().includes(q) ||
        f.findingCode.toLowerCase().includes(q) ||
        f.assetName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeFinding =
    activeAudit?.findings.find((f) => f.id === selectedFindingId) ||
    filteredAuditFindings[0] ||
    activeAudit?.findings[0] ||
    null;

  // Persist sidebar rail state
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
    } catch {
      // ignore storage failure
    }
  }, [sidebarCollapsed]);

  // Clear bulk selections when switching audits
  useEffect(() => {
    setSelectedFindingIds([]);
  }, [selectedAuditId]);

  // Global keyboard shortcuts: Ctrl/Cmd+K (Command Palette) & J/K (Findings triage)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (
        commandPaletteOpen ||
        showCvssModal ||
        annotatingPoc ||
        showNewAuditModal ||
        showNewClientModal ||
        showNewLibraryModal ||
        clientPortalMode
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase();
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (
        mainSection === 'audit' &&
        auditTab === 'findings' &&
        groupingMode === 'vulnerability' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        const key = e.key.toLowerCase();
        if (key === 'j' || key === 'k') {
          const ids = filteredAuditFindings.map((f) => f.id);
          const nextId = getNextFindingIdByKey(
            ids,
            activeFinding?.id || '',
            key === 'j' ? 'next' : 'prev'
          );
          if (nextId) {
            e.preventDefault();
            setSelectedFindingId(nextId);
          }
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    commandPaletteOpen,
    showCvssModal,
    annotatingPoc,
    showNewAuditModal,
    showNewClientModal,
    showNewLibraryModal,
    clientPortalMode,
    mainSection,
    auditTab,
    groupingMode,
    filteredAuditFindings,
    activeFinding,
  ]);

  // Portfolio KPIs
  const totalActiveClients = state.clients.length;
  const stage1AuditsCount = state.audits.filter(
    (a) => a.stage === 'Stage 1'
  ).length;
  const stage2AuditsCount = state.audits.filter(
    (a) => a.stage === 'Stage 2'
  ).length;
  const allFindings = state.audits.flatMap((a) => a.findings);
  const openCritHighCount = allFindings.filter(
    (f) =>
      f.currentStatus !== 'Closed' &&
      (f.severity === 'Critical' || f.severity === 'High')
  ).length;
  const pendingRetestRequestsCount = allFindings.filter((f) =>
    Boolean(f.clientRetestRequest?.pending)
  ).length;
  const auditsReadyForClosureCount = state.audits.filter(
    (a) =>
      computeClosureReadiness(a.findings, a.riskAcceptedOverride)
        .isReadyForClosure
  ).length;

  const globalSevCounts: Record<SeverityLevel, number> = {
    Critical: allFindings.filter((f) => f.severity === 'Critical').length,
    High: allFindings.filter((f) => f.severity === 'High').length,
    Medium: allFindings.filter((f) => f.severity === 'Medium').length,
    Low: allFindings.filter((f) => f.severity === 'Low').length,
    Info: allFindings.filter((f) => f.severity === 'Info').length,
  };
  const globalClosedCount = allFindings.filter(
    (f) => f.currentStatus === 'Closed'
  ).length;

  const updateAudit = (updatedAudit: Audit) => {
    setState((prev) => ({
      ...prev,
      audits: prev.audits.map((a) =>
        a.id === updatedAudit.id ? updatedAudit : a
      ),
    }));
  };

  const updateFinding = (updatedFinding: Finding) => {
    if (!activeAudit) return;
    updateAudit({
      ...activeAudit,
      findings: activeAudit.findings.map((f) =>
        f.id === updatedFinding.id ? updatedFinding : f
      ),
    });
  };

  const handleSelectAudit = (auditId: string, tab: AuditTab = 'findings') => {
    const target = state.audits.find((a) => a.id === auditId);
    if (!target) return;
    setSelectedAuditId(target.id);
    setSelectedClientId(target.clientId);
    setSelectedFindingId(target.findings[0]?.id || '');
    setMainSection('audit');
    setAuditTab(tab);
  };

  const handleSelectFindingFromPalette = (
    auditId: string,
    findingId: string
  ) => {
    const target = state.audits.find((a) => a.id === auditId);
    if (!target) return;
    setSelectedAuditId(target.id);
    setSelectedClientId(target.clientId);
    setFindingSearchQuery('');
    setFindingSeverityFilter('ALL');
    setFindingStatusFilter('ALL');
    setGroupingMode('vulnerability');
    setSelectedFindingId(findingId);
    setMainSection('audit');
    setAuditTab('findings');
  };

  const toggleFindingCheckbox = (findingId: string) => {
    setSelectedFindingIds((prev) =>
      prev.includes(findingId)
        ? prev.filter((id) => id !== findingId)
        : [...prev, findingId]
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredAuditFindings.map((f) => f.id);
    const allSelected =
      filteredIds.length > 0 &&
      filteredIds.every((id) => selectedFindingIds.includes(id));
    if (allSelected) {
      setSelectedFindingIds((prev) =>
        prev.filter((id) => !filteredIds.includes(id))
      );
    } else {
      setSelectedFindingIds(Array.from(new Set([...selectedFindingIds, ...filteredIds])));
    }
  };

  const recordUndoSnapshot = (
    audit: Audit,
    label: string,
    prevSelectedId: string,
    prevSelectedIds: string[]
  ) => {
    setUndoSnapshot({
      auditId: audit.id,
      label,
      previousFindings: audit.findings,
      previousSelectedFindingId: prevSelectedId,
      previousSelectedFindingIds: prevSelectedIds,
    });
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoSnapshot(null);
      undoTimerRef.current = null;
    }, 8000);
  };

  const handleUndoLastFindingChange = () => {
    if (!undoSnapshot) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const snap = undoSnapshot;
    setState((prev) => ({
      ...prev,
      audits: prev.audits.map((aud) =>
        aud.id === snap.auditId
          ? { ...aud, findings: snap.previousFindings }
          : aud
      ),
    }));
    if (selectedAuditId === snap.auditId) {
      setSelectedFindingId(snap.previousSelectedFindingId);
      setSelectedFindingIds(snap.previousSelectedFindingIds);
    }
    setUndoSnapshot(null);
    setAiStatusBanner({
      type: 'info',
      message: `Restored findings prior to "${snap.label}".`,
    });
  };

  const handleBulkUpdateStatus = (status: FindingStatus) => {
    if (!activeAudit || selectedFindingIds.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const count = selectedFindingIds.length;
    recordUndoSnapshot(
      activeAudit,
      `Set ${count} finding${count === 1 ? '' : 's'} to ${status}`,
      selectedFindingId,
      selectedFindingIds
    );
    updateAudit({
      ...activeAudit,
      findings: activeAudit.findings.map((f) =>
        selectedFindingIds.includes(f.id)
          ? {
              ...f,
              currentStatus: status,
              closureDate: status === 'Closed' ? f.closureDate || today : f.closureDate,
            }
          : f
      ),
    });
    setAiStatusBanner({
      type: 'success',
      message: `Updated lifecycle status to "${status}" across ${count} selected finding(s).`,
    });
  };

  const handleBulkUpdateSeverity = (severity: SeverityLevel) => {
    if (!activeAudit || selectedFindingIds.length === 0) return;
    const count = selectedFindingIds.length;
    recordUndoSnapshot(
      activeAudit,
      `Set ${count} finding${count === 1 ? '' : 's'} to ${severity}`,
      selectedFindingId,
      selectedFindingIds
    );
    updateAudit({
      ...activeAudit,
      findings: activeAudit.findings.map((f) =>
        selectedFindingIds.includes(f.id) ? { ...f, severity } : f
      ),
    });
    setAiStatusBanner({
      type: 'success',
      message: `Updated severity rating to "${severity}" across ${count} selected finding(s).`,
    });
  };

  const handleBulkAssignOwner = () => {
    if (!activeAudit || selectedFindingIds.length === 0 || !bulkOwnerInput.trim())
      return;
    const owner = bulkOwnerInput.trim();
    const count = selectedFindingIds.length;
    updateAudit({
      ...activeAudit,
      findings: activeAudit.findings.map((f) =>
        selectedFindingIds.includes(f.id) ? { ...f, remediationOwner: owner } : f
      ),
    });
    setBulkOwnerInput('');
    setAiStatusBanner({
      type: 'success',
      message: `Assigned remediation owner "${owner}" to ${count} selected finding(s).`,
    });
  };

  const handleBulkGenerateSelectedWithAI = async () => {
    if (!activeAudit || selectedFindingIds.length === 0) return;
    const targets = activeAudit.findings.filter((f) =>
      selectedFindingIds.includes(f.id)
    );
    if (targets.length === 0) return;
    setBatchAiRunning(true);
    for (const f of targets) {
      await handleGenerateFindingWithAI(f);
    }
    setBatchAiRunning(false);
  };

  const handleBulkDeleteSelected = () => {
    if (!activeAudit || selectedFindingIds.length === 0) return;
    const remaining = activeAudit.findings.filter(
      (f) => !selectedFindingIds.includes(f.id)
    );
    if (remaining.length === 0) {
      setAiStatusBanner({
        type: 'error',
        message: 'Cannot delete all findings from an engagement at once.',
      });
      return;
    }
    const deletedCount = activeAudit.findings.length - remaining.length;
    recordUndoSnapshot(
      activeAudit,
      `Deleted ${deletedCount} finding${deletedCount === 1 ? '' : 's'}`,
      selectedFindingId,
      selectedFindingIds
    );
    updateAudit({
      ...activeAudit,
      findings: remaining,
    });
    setSelectedFindingIds([]);
    setSelectedFindingId(remaining[0]?.id || '');
    setAiStatusBanner({
      type: 'info',
      message: `Removed ${deletedCount} selected finding(s) from ${activeAudit.title}.`,
    });
  };

  // Call Server-Side Gemini API (/api/ai/generate-finding)
  const handleGenerateFindingWithAI = async (finding: Finding) => {
    if (!activeAudit) return;
    setAiGeneratingId(finding.id);
    setAiStatusBanner({
      type: 'info',
      message: `Sending "${finding.title}" (${finding.pocs.length} PoC screenshot(s) + enabled compliance checkboxes) to Gemini AI...`,
    });

    try {
      const response = await fetch('/api/ai/generate-finding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assessmentType: activeAudit.assessmentType,
          assetName: finding.assetName,
          vulnerabilityFolderName: finding.folderRawName || finding.title,
          currentTitle: finding.title,
          stepsToReproduce: finding.stepsToReproduce,
          complianceSettings: activeAudit.complianceSettings,
          pocImages: finding.pocs.map((p) => ({
            filename: p.filename,
            caption: p.caption,
            dataUrl: p.dataUrl,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
            'Gemini API request failed. Check your API key in Settings > Secrets.'
        );
      }

      const aiResult = data.finding;
      const validSeverity: SeverityLevel = [
        'Critical',
        'High',
        'Medium',
        'Low',
        'Info',
      ].includes(aiResult.severity)
        ? aiResult.severity
        : finding.severity;

      const updatedPocs = finding.pocs.map((p, idx) => ({
        ...p,
        caption:
          Array.isArray(aiResult.pocCaptions) && aiResult.pocCaptions[idx]
            ? `PoC ${p.orderNumber} — ${aiResult.pocCaptions[idx]}`
            : p.caption,
      }));

      const enriched: Finding = {
        ...finding,
        title: aiResult.title || finding.title,
        severity: validSeverity,
        cvssScore:
          typeof aiResult.cvssScore === 'number'
            ? Number(aiResult.cvssScore.toFixed(1))
            : finding.cvssScore,
        cvssVector: aiResult.cvssVector || finding.cvssVector,
        description: aiResult.description || finding.description,
        businessImpact: aiResult.businessImpact || finding.businessImpact,
        stepsToReproduce: aiResult.stepsToReproduce || finding.stepsToReproduce,
        remediation: aiResult.remediation || finding.remediation,
        pocs: updatedPocs,
        compliance: {
          ...finding.compliance,
          ...(aiResult.compliance || {}),
        },
      };

      updateFinding(enriched);
      setAiStatusBanner({
        type: 'success',
        message: `Gemini AI populated writeup, CVSS vector (${enriched.cvssScore.toFixed(
          1
        )} ${enriched.severity}), and checked compliance mappings for [${
          enriched.findingCode
        }].`,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to connect to Gemini AI service.';
      setAiStatusBanner({
        type: 'error',
        message: msg,
      });
    } finally {
      setAiGeneratingId(null);
    }
  };

  const handleBatchGenerateAllFindingsWithAI = async () => {
    if (!activeAudit || activeAudit.findings.length === 0) return;
    setBatchAiRunning(true);
    for (const f of activeAudit.findings) {
      await handleGenerateFindingWithAI(f);
    }
    setBatchAiRunning(false);
  };

  const handleAddNewFinding = () => {
    if (!activeAudit) return;
    const prefix = activeAudit.title
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4))
      .join('-');
    const nextNum = String(activeAudit.findings.length + 1).padStart(3, '0');
    const defaultHost =
      activeAudit.scopeAssets[0]?.identifier || 'target.application.local';

    const created: Finding = {
      id: `finding-${Date.now()}`,
      findingCode: `${prefix || 'VAPT'}-${nextNum}`,
      assetName: defaultHost,
      affectedHosts: [
        {
          ipOrUrl: defaultHost,
          portProtocol: '443/HTTPS',
          status: 'Open',
          evidenceNote: 'Initial observation',
        },
      ],
      folderRawName: 'Broken_Authentication_Token_Leakage',
      title: 'Improper Session Token Invalidations on Logout',
      severity: 'Medium',
      cvssVersion: '3.1',
      cvssScore: 6.5,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N',
      stage1Status: 'Open',
      currentStatus: 'Open',
      description:
        'Server-side JWT bearer tokens remain active and usable until natural TTL expiration even after the user invokes `/api/auth/logout`.',
      businessImpact:
        'Allows replay of captured bearer tokens from shared workstations or browser caches.',
      stepsToReproduce:
        '1. Authenticate and copy Bearer token.\n2. Click Logout.\n3. Replay GET /api/profile with the token and observe 200 OK.',
      remediation:
        'Maintain a Redis token revocation blocklist or bind tokens to a server-side session state record revoked upon logout.',
      pocs: [
        {
          id: `poc-${Date.now()}`,
          orderNumber: 1,
          filename: '1.png',
          caption: 'PoC 1 — Post-logout JWT replay returning HTTP 200 OK',
          dataUrl: makeTerminalSvgDataUrl(
            'PoC 1 — Post-Logout Token Replay',
            'GET /api/v1/profile (Token replayed 10 mins after /logout)',
            ['HTTP/2 200 OK [VULNERABLE - TOKEN NOT REVOKED]'],
            '#d97706'
          ),
        },
      ],
      compliance: {
        owasp: 'A07:2021 - Identification and Authentication Failures',
        cweId: 'CWE-613: Insufficient Session Expiration',
      },
      retestHistory: [],
    };

    const updated: Audit = {
      ...activeAudit,
      findings: [...activeAudit.findings, created],
    };
    updateAudit(updated);
    setSelectedFindingId(created.id);
  };

  const handleCloneFinding = (finding: Finding) => {
    if (!activeAudit) return;
    const prefix = activeAudit.title
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4))
      .join('-');
    const nextNum = String(activeAudit.findings.length + 1).padStart(3, '0');
    const cloned: Finding = {
      ...finding,
      id: `finding-clone-${Date.now()}`,
      findingCode: `${prefix || 'VAPT'}-${nextNum}`,
      title: `${finding.title} (Copy)`,
    };
    updateAudit({
      ...activeAudit,
      findings: [...activeAudit.findings, cloned],
    });
    setSelectedFindingId(cloned.id);
  };

  const handleDeleteFinding = (findingId: string) => {
    if (!activeAudit) return;
    const target = activeAudit.findings.find((f) => f.id === findingId);
    recordUndoSnapshot(
      activeAudit,
      target ? `Deleted ${target.findingCode}` : 'Deleted 1 finding',
      selectedFindingId,
      selectedFindingIds
    );
    const remaining = activeAudit.findings.filter((f) => f.id !== findingId);
    updateAudit({
      ...activeAudit,
      findings: remaining,
    });
    setSelectedFindingIds((prev) => prev.filter((id) => id !== findingId));
    setSelectedFindingId(remaining[0]?.id || '');
  };

  const handleSaveFindingToLibrary = (finding: Finding) => {
    if (!activeAudit) return;
    const item: ReusableLibraryItem = {
      id: `lib-${Date.now()}`,
      title: finding.title,
      category: activeAudit.assessmentType,
      severity: finding.severity,
      cvssVersion: finding.cvssVersion,
      cvssScore: finding.cvssScore,
      cvssVector: finding.cvssVector,
      description: finding.description,
      businessImpact: finding.businessImpact,
      remediation: finding.remediation,
      compliance: { ...finding.compliance },
    };
    setState((prev) => ({
      ...prev,
      library: [item, ...prev.library],
    }));
    setAiStatusBanner({
      type: 'success',
      message: `Saved "${finding.title}" to the Reusable Vulnerability Knowledge Base.`,
    });
  };

  const handleCreateCustomLibraryItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLibTitle.trim()) return;
    const score =
      newLibSeverity === 'Critical'
        ? 9.1
        : newLibSeverity === 'High'
        ? 7.8
        : newLibSeverity === 'Medium'
        ? 5.4
        : 3.1;
    const created: ReusableLibraryItem = {
      id: `lib-custom-${Date.now()}`,
      title: newLibTitle.trim(),
      category: newLibCategory,
      severity: newLibSeverity,
      cvssVersion: '3.1',
      cvssScore: score,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N',
      description:
        newLibDesc.trim() ||
        'Standardized vulnerability description template.',
      businessImpact:
        newLibImpact.trim() ||
        'Potential compromise of confidentiality, integrity, or availability.',
      remediation:
        newLibRemediation.trim() ||
        'Enforce defense-in-depth validation and security controls.',
      compliance: {
        owasp: 'OWASP Top 10:2021',
        cweId: 'CWE-200',
      },
    };
    setState((prev) => ({
      ...prev,
      library: [created, ...prev.library],
    }));
    setShowNewLibraryModal(false);
    setNewLibTitle('');
    setNewLibDesc('');
    setNewLibImpact('');
    setNewLibRemediation('');
  };

  const handleInsertLibraryItemToAudit = (item: ReusableLibraryItem) => {
    setLibraryInsertItems([item]);
  };

  const handleConfirmInsertLibraryItems = (
    itemsToAdd: ReusableLibraryItem[],
    targetClientId: string,
    targetAuditId: string,
    targetHost: string,
    skipDuplicates: boolean
  ): BatchInsertResult => {
    const targetAudit = state.audits.find((a) => a.id === targetAuditId);
    if (!targetAudit || itemsToAdd.length === 0) {
      return { inserted: [], skippedCount: 0 };
    }

    const { uniqueItems, duplicateItems } = partitionLibraryDuplicates(
      itemsToAdd,
      targetAudit.findings
    );
    const finalItems = skipDuplicates ? uniqueItems : itemsToAdd;
    const skippedCount = skipDuplicates ? duplicateItems.length : 0;

    if (finalItems.length === 0) {
      return { inserted: [], skippedCount };
    }

    const host =
      targetHost.trim() ||
      targetAudit.scopeAssets[0]?.identifier ||
      'target.application.local';
    const baseCount = targetAudit.findings.length;
    const stamp = Date.now();

    const createdFindings: Finding[] = finalItems.map((item, idx) => {
      const nextNum = String(baseCount + idx + 1).padStart(3, '0');
      return {
        id: `finding-lib-${stamp}-${idx}`,
        findingCode: `LIB-${nextNum}`,
        assetName: host,
        affectedHosts: [{ ipOrUrl: host, status: 'Open' }],
        title: item.title,
        severity: item.severity,
        cvssVersion: item.cvssVersion,
        cvssScore: item.cvssScore,
        cvssVector: item.cvssVector,
        stage1Status: 'Open',
        currentStatus: 'Open',
        description: item.description,
        businessImpact: item.businessImpact,
        stepsToReproduce: `1. Target ${host}.\n2. Verify ${item.title}.`,
        remediation: item.remediation,
        pocs: [],
        compliance: { ...item.compliance },
        retestHistory: [],
      };
    });

    setState((prev) => ({
      ...prev,
      audits: prev.audits.map((aud) =>
        aud.id === targetAuditId
          ? { ...aud, findings: [...aud.findings, ...createdFindings] }
          : aud
      ),
    }));
    setLastLibraryTargetClientId(targetClientId);
    setLastLibraryTargetAuditId(targetAuditId);

    const addedLibIds = new Set(finalItems.map((i) => i.id));
    setSelectedLibraryIds((prev) => prev.filter((id) => !addedLibIds.has(id)));

    const targetClientName =
      clientById.get(targetClientId)?.name || 'Client';
    pushEventNotification({
      categoryLabel: 'Report Update',
      title: `Added ${createdFindings.length} finding${createdFindings.length === 1 ? '' : 's'} to ${targetAudit.title}`,
      detail: `${targetClientName} · Host ${host}${skippedCount > 0 ? ` · Skipped ${skippedCount} duplicate(s)` : ''}`,
      severity: 'success',
      target: {
        section: 'audit',
        clientId: targetClientId,
        auditId: targetAuditId,
        auditTab: 'findings',
        findingId: createdFindings[0]?.id,
      },
    });

    return { inserted: createdFindings, skippedCount };
  };

  const handleOpenInsertedFinding = (
    clientId: string,
    auditId: string,
    findingId: string
  ) => {
    setSelectedClientId(clientId);
    setSelectedAuditId(auditId);
    setSelectedFindingId(findingId);
    setMainSection('audit');
    setAuditTab('findings');
  };

  const handleAddNewVulnToReport = (clientId: string, auditId: string) => {
    const targetAudit = state.audits.find((a) => a.id === auditId);
    if (!targetAudit) return;
    const prefix = targetAudit.title
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4))
      .join('-');
    const nextNum = String(targetAudit.findings.length + 1).padStart(3, '0');
    const defaultHost =
      targetAudit.scopeAssets[0]?.identifier || 'target.application.local';
    const created: Finding = {
      id: `finding-${Date.now()}`,
      findingCode: `${prefix || 'VAPT'}-${nextNum}`,
      assetName: defaultHost,
      affectedHosts: [
        {
          ipOrUrl: defaultHost,
          portProtocol: '443/HTTPS',
          status: 'Open',
          evidenceNote: 'Initial observation',
        },
      ],
      title: 'New Security Finding',
      severity: 'Medium',
      cvssVersion: '3.1',
      cvssScore: 5.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
      stage1Status: 'Open',
      currentStatus: 'Open',
      description: '',
      businessImpact: '',
      stepsToReproduce: `1. Target ${defaultHost}.\n2. Document reproduction steps.`,
      remediation: '',
      pocs: [],
      compliance: {},
      retestHistory: [],
    };
    setState((prev) => ({
      ...prev,
      audits: prev.audits.map((aud) =>
        aud.id === auditId
          ? { ...aud, findings: [...aud.findings, created] }
          : aud
      ),
    }));
    setSelectedClientId(clientId);
    setSelectedAuditId(auditId);
    setSelectedFindingId(created.id);
    setMainSection('audit');
    setAuditTab('findings');
  };

  const handleBulkAddScopeAssets = () => {
    if (!activeAudit || !bulkScopeText.trim()) return;
    const lines = bulkScopeText
      .split(/[\r\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const added: ScopeAsset[] = lines.map((identifier, idx) => ({
      id: `scope-${Date.now()}-${idx}`,
      identifier,
      hostname: identifier.replace(/^https?:\/\//, '').split('/')[0],
      assetType: identifier.startsWith('http')
        ? 'Web URL'
        : /^\d+\.\d+\.\d+\.\d+/.test(identifier)
        ? 'IP / Host'
        : 'Mobile Package',
      environment: 'Production',
      criticality: 'High',
      osOrTechStack: 'Discovered Target',
    }));

    updateAudit({
      ...activeAudit,
      scopeAssets: [...activeAudit.scopeAssets, ...added],
    });
    setBulkScopeText('');
  };

  const handleCreateNewAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAuditTitle.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const created: Audit = {
      id: `audit-${Date.now()}`,
      clientId: newAuditClientId,
      title: newAuditTitle.trim(),
      assessmentType: newAuditType,
      stage: 'Stage 1',
      currentIteration: 0,
      stage1Locked: false,
      reportVersion: 'v1.0-DRAFT',
      startDate: today,
      leadAuditor: 'Ankit Srivastva, OSCP',
      reviewerName: 'Vikramaditya Rao, CISSP',
      methodologySummary: `${newAuditType} assessment aligned with OWASP, CWE, and CVSS v3.1/v4.0 standards.`,
      executiveSummaryText: `Stage 1 baseline security assessment for ${newAuditTitle.trim()}.`,
      complianceSettings: {
        cvss: true,
        owasp: true,
        cweMitre: true,
        certIn: false,
        iso27001: false,
        pciDss: false,
        nist80053: false,
        soc2: false,
      },
      scopeAssets: [],
      findings: [],
      iterations: [],
    };

    setState((prev) => ({
      ...prev,
      audits: [created, ...prev.audits],
    }));
    const clientName = clientById.get(created.clientId)?.name || 'Client';
    pushEventNotification({
      categoryLabel: 'New Report',
      title: `Created report: ${created.title}`,
      detail: `${clientName} · ${created.assessmentType}`,
      severity: 'info',
      target: {
        section: 'audit',
        clientId: created.clientId,
        auditId: created.id,
        auditTab: 'findings',
      },
    });
    setSelectedAuditId(created.id);
    setSelectedClientId(created.clientId);
    setShowNewAuditModal(false);
    setNewAuditTitle('');
    setMainSection('audit');
    setAuditTab('findings');
  };

  const handleCreateNewClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    const slug = newClientName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const created = {
      id: `client-${Date.now()}`,
      name: newClientName.trim(),
      industry: newClientIndustry.trim() || 'Enterprise Technology',
      primaryContactName: newClientContact.trim() || 'CISO Office',
      primaryContactEmail: `security@${slug}.com`,
      portalToken: `${slug}-vapt-2026`,
      portalPin: '7291',
      headquarters: 'Mumbai, India',
    };
    setState((prev) => ({
      ...prev,
      clients: [...prev.clients, created],
    }));
    setSelectedClientId(created.id);
    setShowNewClientModal(false);
    setNewClientName('');
  };

  const handleExportJsonBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aegis_vapt_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (parsed.clients && parsed.audits) {
          setState(parsed);
          setSelectedClientId(parsed.clients[0]?.id || '');
          setSelectedAuditId(parsed.audits[0]?.id || '');
        }
      } catch (err) {
        console.error('Invalid JSON backup:', err);
      }
    };
    reader.readAsText(file);
  };

  // If in Client Portal Preview mode, render ClientPortalView
  if (clientPortalMode && activeClient) {
    const clientAudits = state.audits.filter(
      (a) => a.clientId === activeClient.id
    );
    return (
      <ClientPortalView
        client={activeClient}
        clients={state.clients}
        clientAudits={clientAudits}
        branding={state.branding}
        onSelectClient={(cId) => {
          setSelectedClientId(cId);
          const firstAud = state.audits.find((a) => a.clientId === cId);
          if (firstAud) setSelectedAuditId(firstAud.id);
        }}
        onSubmitRetestRequest={(audId, findId, payload) => {
          const targetAudit = state.audits.find((a) => a.id === audId);
          if (!targetAudit) return;
          const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
          const updatedFindings = targetAudit.findings.map((f) =>
            f.id === findId
              ? {
                  ...f,
                  clientRetestRequest: {
                    requestedAt: nowStr,
                    requestedBy: payload.requestedBy,
                    fixNotes: payload.fixNotes,
                    patchVersionOrCommit: payload.patchVersionOrCommit,
                    pending: true,
                  },
                }
              : f
          );
          updateAudit({
            ...targetAudit,
            findings: updatedFindings,
          });
          const reqFinding = targetAudit.findings.find((f) => f.id === findId);
          pushEventNotification({
            categoryLabel: 'Retest Request',
            title: reqFinding
              ? `${reqFinding.findingCode}: ${reqFinding.title}`
              : 'New client retest request',
            detail: `${activeClient.name} · ${targetAudit.title} · Requested by ${payload.requestedBy}`,
            severity: 'warning',
            target: {
              section: 'audit',
              clientId: activeClient.id,
              auditId: audId,
              auditTab: 'retest',
              findingId: findId,
            },
          });
        }}
        onExitPortal={() => setClientPortalMode(false)}
      />
    );
  }

  const auditReadiness = activeAudit
    ? computeClosureReadiness(
        activeAudit.findings,
        activeAudit.riskAcceptedOverride
      )
    : null;

  const assetGroups = activeAudit
    ? groupFindingsByAsset(activeAudit.findings)
    : [];

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-900 flex">
      {/* =====================================================================
          ENTERPRISE SIDEBAR MENU (Desktop w-72 + Mobile Slide-Over Drawer)
          ===================================================================== */}
      <EnterpriseSidebar
        clients={state.clients}
        audits={state.audits}
        branding={state.branding}
        activeClient={activeClient}
        activeAudit={activeAudit}
        pinnedClientIds={pinnedClientIds}
        mainSection={mainSection}
        auditTab={auditTab}
        libraryCount={state.library.length}
        templateCount={DEFAULT_REPORT_TEMPLATES.length + customReportTemplates.length}
        mobileOpen={mobileSidebarOpen}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectSection={(sec) => setMainSection(sec)}
        onSelectAudit={(audId, tab) => handleSelectAudit(audId, tab || 'findings')}
        onSelectAuditTab={(tab) => {
          setMainSection('audit');
          setAuditTab(tab);
        }}
        onOpenNewClientModal={() => setShowNewClientModal(true)}
        onOpenNewAuditModal={(cId) => {
          setNewAuditClientId(cId || selectedClientId || state.clients[0]?.id || '');
          setNewAuditClientSearch('');
          setShowNewAuditModal(true);
        }}
        onOpenClientPortal={(cId) => {
          setSelectedClientId(cId);
          const firstAud = state.audits.find((a) => a.clientId === cId);
          if (firstAud) setSelectedAuditId(firstAud.id);
          setClientPortalMode(true);
        }}
        onExportJson={handleExportJsonBackup}
        onImportJson={handleImportJsonBackup}
        onResetSeedData={() => {
          localStorage.removeItem(STORAGE_KEY);
          setState(INITIAL_VAPT_STATE);
          setSelectedClientId(INITIAL_VAPT_STATE.clients[0].id);
          setSelectedAuditId(INITIAL_VAPT_STATE.audits[0].id);
        }}
      />

      {/* =====================================================================
          RIGHT WORKSPACE VIEWPORT (Contextual Top Bar + Main Content Canvas)
          ===================================================================== */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Minimal Single-Row Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 no-print shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open sidebar navigation"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-[13px] text-slate-500 truncate"
            >
              <button
                type="button"
                onClick={() => setMainSection('portfolio')}
                className="hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                Portfolio
              </button>

              {mainSection === 'portfolio' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">
                    Overview
                  </span>
                </>
              )}

              {mainSection === 'clients' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">
                    Clients Directory ({state.clients.length})
                  </span>
                </>
              )}

              {mainSection === 'audit' && activeClient && activeAudit && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                  <span className="hidden sm:inline truncate max-w-[160px]">
                    {activeClient.name}
                  </span>
                  <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-slate-300 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setAuditTab('findings')}
                    className="font-semibold text-slate-900 hover:underline truncate max-w-[260px]"
                  >
                    {activeAudit.title}
                  </button>
                </>
              )}

              {mainSection === 'library' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">
                    Knowledge Base
                  </span>
                </>
              )}

              {mainSection === 'templates' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">
                    Report Templates
                  </span>
                </>
              )}

              {mainSection === 'branding' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">
                    Branding & Signatory
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Search or jump to any client or engagement"
              className="hidden md:flex items-center justify-between gap-4 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-500 hover:border-slate-300 hover:bg-white hover:text-slate-800 transition-colors w-[240px]"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {activeAudit ? activeAudit.title : 'Jump to engagement...'}
                </span>
              </span>
              <kbd className="font-mono text-[10px] text-slate-400 shrink-0">
                Ctrl+K
              </kbd>
            </button>

            <NotificationsCenter
              clients={state.clients}
              audits={state.audits}
              events={state.notifications || []}
              readIds={state.notificationReadIds || []}
              dismissedIds={state.notificationDismissedIds || []}
              prefs={state.notificationPrefs}
              onMarkRead={handleMarkNotificationsRead}
              onDismiss={handleDismissNotification}
              onClearReadEvents={handleClearReadEventNotifications}
              onUpdatePrefs={handleUpdateNotificationPrefs}
              onNavigate={handleNavigateFromNotification}
            />

            <button
              type="button"
              onClick={() => setClientPortalMode(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5 text-slate-300" />
              Client Portal
            </button>
          </div>
        </header>

        {/* Main Scrollable Content Canvas */}
        <main className="flex-1 p-5 sm:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {/* =================================================================
              SECTION 1: PORTFOLIO OVERVIEW
              ================================================================= */}
          {mainSection === 'portfolio' && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Portfolio Overview
                  </h1>
                  <p className="text-sm text-slate-500 mt-1">
                    Active engagements, remediation progress, and deliverables across all clients.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewClientModal(true)}
                    className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-200 transition-colors whitespace-nowrap"
                  >
                    New Client
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewAuditModal(true)}
                    className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    New Engagement
                  </button>
                </div>
              </div>

              {/* Unified Hairline KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-5 rounded-lg border border-slate-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-100 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMainSection('clients')}
                  className="p-5 text-left hover:bg-slate-50/80 transition-colors"
                >
                  <div className="text-xs text-slate-500">Clients</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                    {totalActiveClients}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {state.audits.length} active audits
                  </div>
                </button>

                <div className="p-5">
                  <div className="text-xs text-slate-500">Stage 1 / Stage 2</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                    {stage1AuditsCount} / {stage2AuditsCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Baseline · Retesting
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-xs text-slate-500">Open Crit & High</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-red-600">
                    {openCritHighCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Across open scopes
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-xs text-slate-500">Retest Requests</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-blue-600">
                    {pendingRetestRequestsCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    From Client Portal
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-xs text-slate-500">Ready for Closure</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-green-700">
                    {auditsReadyForClosureCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    100% verified closed
                  </div>
                </div>
              </div>

              {/* Analytics Row */}
              <AnalyticsDashboard
                audits={state.audits}
                mode="portfolio"
                title="Portfolio Executive Visual Analytics"
              />

              {/* Engagements Section with Flat Filter Toolbar */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-500">
                    <span className="font-sans font-semibold text-sm text-slate-900 mr-1">
                      Engagements
                    </span>
                    <span className={`font-semibold ${SEVERITY_TEXT_CLASS.Critical}`}>
                      {globalSevCounts.Critical} Critical
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${SEVERITY_TEXT_CLASS.High}`}>
                      {globalSevCounts.High} High
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${SEVERITY_TEXT_CLASS.Medium}`}>
                      {globalSevCounts.Medium} Medium
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${SEVERITY_TEXT_CLASS.Low}`}>
                      {globalSevCounts.Low} Low
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${SEVERITY_TEXT_CLASS.Info}`}>
                      {globalSevCounts.Info} Info
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {globalClosedCount}/{allFindings.length} Closed
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={portfolioSearch}
                        onChange={(e) => setPortfolioSearch(e.target.value)}
                        placeholder="Search client or audit..."
                        aria-label="Search portfolio engagements"
                        className="rounded-md border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 w-56"
                      />
                    </div>
                    <select
                      value={portfolioStageFilter}
                      onChange={(e) => setPortfolioStageFilter(e.target.value)}
                      aria-label="Filter engagements by lifecycle stage"
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      <option value="ALL">All Stages</option>
                      <option value="Stage 1">Stage 1</option>
                      <option value="Stage 2">Stage 2</option>
                      <option value="Closed">Closed</option>
                    </select>
                    <select
                      value={portfolioSortBy}
                      onChange={(e) =>
                        setPortfolioSortBy(
                          e.target.value as
                            | 'risk_desc'
                            | 'client_asc'
                            | 'title_asc'
                            | 'closure_asc'
                        )
                      }
                      aria-label="Sort portfolio engagements"
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      <option value="risk_desc">Sort: Highest Risk</option>
                      <option value="client_asc">Sort: Client A–Z</option>
                      <option value="title_asc">Sort: Engagement A–Z</option>
                      <option value="closure_asc">Sort: Lowest Closure %</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setMainSection('clients')}
                      className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      All Clients ({state.clients.length})
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Flat Paginated Engagements Table (Scales cleanly to 100+ clients) */}
                <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                          <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">Client</th>
                          <th className="py-2.5 px-2.5 font-medium whitespace-nowrap">Engagement</th>
                          <th className="py-2.5 px-2.5 font-medium whitespace-nowrap">Type</th>
                          <th className="py-2.5 px-2 font-medium whitespace-nowrap">Stage</th>
                          <th className="py-2.5 px-2 text-right font-medium whitespace-nowrap">Assets</th>
                          <th className="py-2.5 px-2 text-right font-medium whitespace-nowrap">Severity</th>
                          <th className="py-2.5 px-2 text-right font-medium whitespace-nowrap">Closed</th>
                          <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[13px]">
                        {portfolioPagination.pageItems.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-12 px-5 text-center text-xs text-slate-500"
                            >
                              No engagements match your current search or stage filter.
                            </td>
                          </tr>
                        ) : (
                          portfolioPagination.pageItems.map(
                            ({ audit: aud, client, readiness, crit, high, med, hasRetestReq }) => {
                              if (!client) return null;
                              return (
                                <tr
                                  key={aud.id}
                                  className="hover:bg-slate-50/70 transition-colors"
                                >
                                  <td className="py-2.5 pl-4 pr-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedClientId(client.id);
                                        setSelectedAuditId(aud.id);
                                        setClientPortalMode(true);
                                      }}
                                      title="Open Client Portal"
                                      className="text-left group"
                                    >
                                      <div className="text-xs font-semibold text-slate-900 group-hover:underline truncate max-w-[155px]">
                                        {client.name}
                                      </div>
                                      <div className="text-[11px] text-slate-400 truncate max-w-[155px]">
                                        {client.industry}
                                      </div>
                                    </button>
                                  </td>
                                  <td className="py-2.5 px-2.5 font-medium text-slate-900">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSelectAudit(aud.id, 'findings')
                                      }
                                      className="text-left text-xs font-medium hover:underline line-clamp-2 max-w-[200px]"
                                    >
                                      {aud.title}
                                    </button>
                                    {hasRetestReq && (
                                      <div className="text-[11px] font-medium text-blue-600 mt-0.5 whitespace-nowrap">
                                        Retest requested
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-[11px] text-slate-500 max-w-[130px] truncate">
                                    {aud.assessmentType}
                                  </td>
                                  <td className="py-2.5 px-2 text-xs font-mono text-slate-600 whitespace-nowrap">
                                    {aud.stage === 'Stage 2'
                                      ? `Stage 2 · #${aud.currentIteration}`
                                      : aud.stage}
                                  </td>
                                  <td className="py-2.5 px-2 text-right text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                    {aud.scopeAssets.length}
                                  </td>
                                  <td className="py-2.5 px-2 text-right text-xs font-mono tabular-nums whitespace-nowrap">
                                    <span className={`${SEVERITY_TEXT_CLASS.Critical} font-semibold`}>
                                      {crit}C
                                    </span>{' '}
                                    <span className="text-slate-300">/</span>{' '}
                                    <span className={`${SEVERITY_TEXT_CLASS.High} font-semibold`}>
                                      {high}H
                                    </span>{' '}
                                    <span className="text-slate-300">/</span>{' '}
                                    <span className={`${SEVERITY_TEXT_CLASS.Medium} font-semibold`}>
                                      {med}M
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-2 text-right text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                    {readiness.closedCount}/{readiness.total}{' '}
                                    <span className="text-slate-400">
                                      ({readiness.percentage}%)
                                    </span>
                                  </td>
                                  <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSelectAudit(aud.id, 'findings')
                                        }
                                        className="rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                                      >
                                        Open
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSelectAudit(aud.id, 'retesting')
                                        }
                                        className="rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                                      >
                                        Retest
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          generateWordReportDocx(
                                            aud,
                                            client,
                                            state.branding,
                                            readiness.isReadyForClosure
                                              ? 'closure'
                                              : 'formal'
                                          )
                                        }
                                        className="rounded-md px-1.5 py-1 text-[11px] font-mono font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                                      >
                                        .docx
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          generateExcelTrackerXlsx(
                                            aud,
                                            client,
                                            state.branding
                                          )
                                        }
                                        className="rounded-md px-1.5 py-1 text-[11px] font-mono font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                                      >
                                        .xlsx
                                      </button>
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
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span>
                        {portfolioPagination.startIndex}–{portfolioPagination.endIndex} of{' '}
                        {portfolioPagination.total} engagement(s)
                      </span>
                      <select
                        value={portfolioPageSize}
                        onChange={(e) => setPortfolioPageSize(Number(e.target.value))}
                        aria-label="Engagements per page"
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700"
                      >
                        <option value={10}>10 / page</option>
                        <option value={25}>25 / page</option>
                        <option value={50}>50 / page</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5 font-mono tabular-nums">
                      <button
                        type="button"
                        disabled={portfolioPagination.page <= 1}
                        onClick={() => setPortfolioPage((p) => Math.max(1, p - 1))}
                        aria-label="Previous engagements page"
                        className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-2">
                        Page {portfolioPagination.page} / {portfolioPagination.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={
                          portfolioPagination.page >= portfolioPagination.totalPages
                        }
                        onClick={() =>
                          setPortfolioPage((p) =>
                            Math.min(portfolioPagination.totalPages, p + 1)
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
              </div>
            </div>
          )}

          {/* =================================================================
              SECTION 1B: CLIENTS DIRECTORY (100+ Clients Scale View)
              ================================================================= */}
          {mainSection === 'clients' && (
            <ClientsDirectoryView
              clients={state.clients}
              audits={state.audits}
              branding={state.branding}
              pinnedClientIds={pinnedClientIds}
              onTogglePinClient={handleTogglePinClient}
              onSelectAudit={(audId, tab) =>
                handleSelectAudit(audId, tab || 'findings')
              }
              onOpenClientPortal={(cId) => {
                setSelectedClientId(cId);
                const firstAud = state.audits.find((a) => a.clientId === cId);
                if (firstAud) setSelectedAuditId(firstAud.id);
                setClientPortalMode(true);
              }}
              onOpenNewClientModal={() => setShowNewClientModal(true)}
              onOpenNewAuditModal={(cId) => {
                setNewAuditClientId(
                  cId || selectedClientId || state.clients[0]?.id || ''
                );
                setNewAuditClientSearch('');
                setShowNewAuditModal(true);
              }}
              onUpdateClientLogo={handleUpdateClientLogo}
            />
          )}

          {/* =================================================================
              SECTION 2: ACTIVE AUDIT WORKSPACE
              ================================================================= */}
          {mainSection === 'audit' && activeAudit && activeClient && (
            <div className="space-y-6">
              {/* Clean Borderless Audit Header & Underline Tabs */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {activeClient.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeAudit.assessmentType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {activeAudit.stage === 'Stage 2'
                          ? `Stage 2 · Iter #${activeAudit.currentIteration}`
                          : activeAudit.stage}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {activeAudit.scopeAssets.length} assets
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-medium text-green-700">
                        {auditReadiness?.closedCount}/{auditReadiness?.total} closed
                      </span>
                    </div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                      {activeAudit.title}
                    </h1>
                  </div>

                  {/* Compact Deliverable Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 no-print">
                    <button
                      type="button"
                      onClick={() => setShowAuditAnalytics((prev) => !prev)}
                      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        showAuditAnalytics
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                      Analytics
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        generateWordReportDocx(
                          activeAudit,
                          activeClient,
                          state.branding,
                          'draft'
                        )
                      }
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Draft .docx
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        generateWordReportDocx(
                          activeAudit,
                          activeClient,
                          state.branding,
                          'formal'
                        )
                      }
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Formal .docx
                    </button>
                    {auditReadiness?.isReadyForClosure && (
                      <button
                        type="button"
                        onClick={() =>
                          generateWordReportDocx(
                            activeAudit,
                            activeClient,
                            state.branding,
                            'closure'
                          )
                        }
                        className="flex items-center gap-1 rounded-md bg-green-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-green-800 whitespace-nowrap"
                      >
                        <Award className="h-3.5 w-3.5" />
                        Closure .docx
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        generateExcelTrackerXlsx(
                          activeAudit,
                          activeClient,
                          state.branding
                        )
                      }
                      className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      Export .xlsx
                    </button>
                  </div>
                </div>

                {/* Minimal Underline Tab Bar */}
                <div className="flex items-center gap-6 border-b border-slate-200 overflow-x-auto no-print">
                  {(
                    [
                      { id: 'findings', label: `Findings (${activeAudit.findings.length})` },
                      { id: 'importer', label: 'PoC Import' },
                      { id: 'retesting', label: `Retesting (#${activeAudit.currentIteration})` },
                      { id: 'scope', label: `Scope (${activeAudit.scopeAssets.length})` },
                      { id: 'compliance', label: 'Compliance' },
                      { id: 'deliverables', label: 'Reports' },
                    ] as { id: AuditTab; label: string }[]
                  ).map((t) => {
                    const active = auditTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setAuditTab(t.id)}
                        className={`-mb-px border-b-2 pb-2.5 text-[13px] transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-slate-900 font-semibold text-slate-900'
                            : 'border-transparent font-medium text-slate-500 hover:text-slate-900 hover:border-slate-200'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {showAuditAnalytics && (
                <AnalyticsDashboard
                  audits={[activeAudit]}
                  mode="audit"
                  title={`${activeAudit.title} Analytics`}
                />
              )}

              {aiStatusBanner && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-4 ${
                    aiStatusBanner.type === 'error'
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : aiStatusBanner.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      : 'border-sky-200 bg-sky-50 text-sky-950'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {aiStatusBanner.type === 'error' ? (
                      <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                    <span>{aiStatusBanner.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiStatusBanner(null)}
                    className="text-xs font-semibold underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* =============================================================
                  TAB 1: FINDINGS & AI WRITEUP WORKBENCH
                  ============================================================= */}
              {auditTab === 'findings' && (
                <div className="space-y-6">
                  {/* Flat View Mode Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setGroupingMode('vulnerability')}
                        className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          groupingMode === 'vulnerability'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5" />
                        By Vulnerability
                      </button>
                      <button
                        type="button"
                        onClick={() => setGroupingMode('asset')}
                        className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          groupingMode === 'asset'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Server className="h-3.5 w-3.5" />
                        By Asset ({assetGroups.length})
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddNewFinding}
                        className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Finding
                      </button>
                      <button
                        type="button"
                        disabled={batchAiRunning}
                        onClick={handleBatchGenerateAllFindingsWithAI}
                        className="flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-slate-300" />
                        {batchAiRunning ? 'Generating...' : 'Generate All (AI)'}
                      </button>
                    </div>
                  </div>

                  {groupingMode === 'asset' ? (
                    /* GROUP BY ASSET / IP VIEW (Essential for 200+ Asset Network Scans) */
                    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                      <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Host-Centric Vulnerability Matrix ({assetGroups.length}{' '}
                            Affected Hosts / IPs)
                          </h3>
                          <p className="text-xs text-slate-600">
                            Pivoted by IP / Hostname so network and infrastructure teams can remediate all findings per target server.
                          </p>
                        </div>
                      </div>
                      <div className="overflow-x-auto max-h-[620px]">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              <th className="py-3 px-6">
                                Target Asset / IP Address
                              </th>
                              <th className="py-3 px-4">Hostname / FQDN</th>
                              <th className="py-3 px-4 text-right">
                                Vuln Count
                              </th>
                              <th className="py-3 px-6">
                                Mapped Vulnerabilities on Host
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {assetGroups.map((grp) => (
                              <tr
                                key={grp.assetIdentifier}
                                className="hover:bg-slate-50"
                              >
                                <td className="py-3 px-6 font-mono font-bold text-slate-900">
                                  {grp.assetIdentifier}
                                </td>
                                <td className="py-3 px-4 font-mono text-slate-600">
                                  {grp.hostname || '—'}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                                  {grp.findings.length}
                                </td>
                                <td className="py-3 px-6">
                                  <div className="flex flex-wrap gap-2">
                                    {grp.findings.map((gf, idx) => (
                                      <button
                                        key={`${gf.findingId}-${idx}`}
                                        type="button"
                                        onClick={() => {
                                          setSelectedFindingId(gf.findingId);
                                          setGroupingMode('vulnerability');
                                        }}
                                        className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-left hover:border-slate-400"
                                      >
                                        <span className="font-mono font-bold text-slate-900">
                                          {gf.findingCode}
                                        </span>{' '}
                                        ·{' '}
                                        <span
                                          className={`font-semibold ${SEVERITY_TEXT_CLASS[gf.severity]}`}
                                        >
                                          {gf.severity}
                                        </span>{' '}
                                        · {gf.title}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    /* GROUP BY VULNERABILITY SPLIT EDITOR */
                    <div className="space-y-4">
                      {/* Bulk Finding Operations Bar (visible when 1+ findings checked) */}
                      {selectedFindingIds.length > 0 && (
                        <div className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                            <span className="font-mono text-slate-900 tabular-nums">
                              {selectedFindingIds.length} selected
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-medium text-slate-600">
                              Bulk Operations
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              defaultValue=""
                              aria-label="Bulk update finding status"
                              onChange={(e) => {
                                if (e.target.value) {
                                  handleBulkUpdateStatus(
                                    e.target.value as FindingStatus
                                  );
                                  e.target.value = '';
                                }
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                            >
                              <option value="" disabled>
                                Set Status...
                              </option>
                              <option value="Open">Open</option>
                              <option value="Partially Fixed">
                                Partially Fixed
                              </option>
                              <option value="Closed">Closed</option>
                              <option value="Reopened">Reopened</option>
                              <option value="Risk Accepted">
                                Risk Accepted
                              </option>
                            </select>

                            <select
                              defaultValue=""
                              aria-label="Bulk update finding severity"
                              onChange={(e) => {
                                if (e.target.value) {
                                  handleBulkUpdateSeverity(
                                    e.target.value as SeverityLevel
                                  );
                                  e.target.value = '';
                                }
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                            >
                              <option value="" disabled>
                                Set Severity...
                              </option>
                              <option value="Critical">Critical</option>
                              <option value="High">High</option>
                              <option value="Medium">Medium</option>
                              <option value="Low">Low</option>
                              <option value="Info">Info</option>
                            </select>

                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={bulkOwnerInput}
                                onChange={(e) =>
                                  setBulkOwnerInput(e.target.value)
                                }
                                placeholder="Assign owner (e.g. AppSec Team)"
                                aria-label="Bulk remediation owner"
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 w-44"
                              />
                              <button
                                type="button"
                                onClick={handleBulkAssignOwner}
                                disabled={!bulkOwnerInput.trim()}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                              >
                                Assign
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={batchAiRunning}
                              onClick={handleBulkGenerateSelectedWithAI}
                              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-slate-300" />
                              AI Writeup ({selectedFindingIds.length})
                            </button>

                            <button
                              type="button"
                              onClick={handleBulkDeleteSelected}
                              className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                            >
                              Delete
                            </button>

                            <button
                              type="button"
                              onClick={() => setSelectedFindingIds([])}
                              className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-1.5"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-lg border border-slate-200 bg-white overflow-hidden lg:divide-x divide-slate-100 items-stretch">
                        {/* Left Vulnerability Queue */}
                        <div className="lg:col-span-4 flex flex-col border-b lg:border-b-0 border-slate-200">
                          <div className="border-b border-slate-100 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold uppercase tracking-wider text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={
                                    filteredAuditFindings.length > 0 &&
                                    filteredAuditFindings.every((f) =>
                                      selectedFindingIds.includes(f.id)
                                    )
                                  }
                                  onChange={toggleSelectAllFiltered}
                                  aria-label="Select all filtered findings"
                                  className="h-3.5 w-3.5 rounded border-slate-200 text-sky-600 focus:ring-sky-500"
                                />
                                <span>
                                  Queue ({filteredAuditFindings.length} /{' '}
                                  {activeAudit.findings.length})
                                </span>
                              </label>
                              <span
                                className="font-mono text-[10px] text-slate-500"
                                title="Press J for next finding, K for previous finding"
                              >
                                J / K step
                              </span>
                            </div>

                            <div className="relative">
                              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                              <input
                                type="text"
                                value={findingSearchQuery}
                                onChange={(e) =>
                                  setFindingSearchQuery(e.target.value)
                                }
                                placeholder="Search ID, title, or host..."
                                aria-label="Filter findings in audit"
                                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1 text-xs text-slate-900"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-1.5">
                              <select
                                value={findingSeverityFilter}
                                onChange={(e) =>
                                  setFindingSeverityFilter(e.target.value)
                                }
                                aria-label="Filter findings by severity"
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                              >
                                <option value="ALL">All Severities</option>
                                <option value="Critical">Critical</option>
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                                <option value="Info">Info</option>
                              </select>
                              <select
                                value={findingStatusFilter}
                                onChange={(e) =>
                                  setFindingStatusFilter(e.target.value)
                                }
                                aria-label="Filter findings by status"
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                              >
                                <option value="ALL">All Statuses</option>
                                <option value="Open">Open</option>
                                <option value="Partially Fixed">
                                  Partially Fixed
                                </option>
                                <option value="Closed">Closed</option>
                                <option value="Risk Accepted">
                                  Risk Accepted
                                </option>
                              </select>
                            </div>
                          </div>

                          <div className="divide-y divide-slate-100 max-h-[750px] overflow-y-auto">
                            {filteredAuditFindings.length === 0 ? (
                              <div className="p-6 text-center text-xs text-slate-500">
                                No findings match your active filter criteria.
                              </div>
                            ) : (
                              filteredAuditFindings.map((f) => {
                                const isSelected = activeFinding?.id === f.id;
                                const isChecked = selectedFindingIds.includes(
                                  f.id
                                );
                                return (
                                  <div
                                    key={f.id}
                                    className={`flex items-start gap-2.5 p-3.5 transition-colors ${
                                      isSelected
                                        ? 'bg-slate-100/80'
                                        : 'hover:bg-slate-50'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() =>
                                        toggleFindingCheckbox(f.id)
                                      }
                                      aria-label={`Select finding ${f.findingCode}`}
                                      className="mt-1 h-3.5 w-3.5 rounded border-slate-200 text-sky-600 focus:ring-sky-500 shrink-0 cursor-pointer"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setSelectedFindingId(f.id)}
                                      className="flex-1 text-left min-w-0"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono text-xs font-bold text-slate-900">
                                          {f.findingCode}
                                        </span>
                                        <span
                                          className={`rounded px-2 py-0.5 text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                                            SEVERITY_BADGE_CLASS[f.severity]
                                          }`}
                                        >
                                          {f.severity.toUpperCase()}{' '}
                                          {f.cvssScore.toFixed(1)}
                                        </span>
                                      </div>
                                      <div className="mt-1.5 text-sm font-semibold text-slate-900">
                                        {f.title}
                                      </div>
                                      <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 font-mono">
                                        <span className="truncate max-w-[165px]">
                                          {f.affectedHosts.length > 1
                                            ? `${f.affectedHosts.length} Affected Hosts`
                                            : f.assetName}
                                        </span>
                                        <span className="shrink-0">
                                          {f.pocs.length} PoC(s) ·{' '}
                                          {f.currentStatus}
                                        </span>
                                      </div>
                                      {f.remediationOwner && (
                                        <div className="mt-1 text-[11px] text-sky-700 font-medium truncate">
                                          Owner: {f.remediationOwner}
                                        </div>
                                      )}
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>

                      {/* Right Finding Editor */}
                      <div className="lg:col-span-8 p-6 space-y-6 bg-white">
                        {activeFinding ? (
                          <>
                            {/* Finding Editor Top Action Bar */}
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                              <div className="min-w-0">
                                <div className="text-[11px] font-mono text-slate-400">
                                  {activeFinding.findingCode} · {activeFinding.folderRawName || 'Manual'}
                                </div>
                                <h2 className="text-base font-bold text-slate-900 mt-0.5 leading-snug">
                                  {activeFinding.title}
                                </h2>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={aiGeneratingId === activeFinding.id}
                                  onClick={() =>
                                    handleGenerateFindingWithAI(activeFinding)
                                  }
                                  className="flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <Sparkles className="h-3.5 w-3.5 text-slate-300" />
                                  {aiGeneratingId === activeFinding.id
                                    ? 'Generating...'
                                    : 'Generate with AI'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveFindingToLibrary(activeFinding)
                                  }
                                  className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCloneFinding(activeFinding)
                                  }
                                  title="Duplicate Finding"
                                  className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <Copy className="h-3.5 w-3.5 text-slate-500" />
                                  Clone
                                </button>
                                {activeAudit.findings.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDeleteFinding(activeFinding.id)
                                    }
                                    title="Delete Finding"
                                    aria-label={`Delete finding ${activeFinding.findingCode}`}
                                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Core Metadata Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                              <div className="md:col-span-6">
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  Polished Vulnerability Title
                                </label>
                                <input
                                  type="text"
                                  value={activeFinding.title}
                                  onChange={(e) =>
                                    updateFinding({
                                      ...activeFinding,
                                      title: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900"
                                />
                              </div>

                              <div className="md:col-span-3">
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  Remediation Owner
                                </label>
                                <div className="relative">
                                  <Users className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                                  <input
                                    type="text"
                                    value={activeFinding.remediationOwner || ''}
                                    onChange={(e) =>
                                      updateFinding({
                                        ...activeFinding,
                                        remediationOwner: e.target.value,
                                      })
                                    }
                                    placeholder="e.g. Payments API Team"
                                    className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2 text-xs text-slate-900"
                                  />
                                </div>
                              </div>

                              <div className="md:col-span-3">
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  Current Lifecycle Status
                                </label>
                                <select
                                  value={activeFinding.currentStatus}
                                  onChange={(e) =>
                                    updateFinding({
                                      ...activeFinding,
                                      currentStatus: e.target
                                        .value as FindingStatus,
                                      closureDate:
                                        e.target.value === 'Closed'
                                          ? new Date()
                                              .toISOString()
                                              .slice(0, 10)
                                          : activeFinding.closureDate,
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                                >
                                  <option value="Open">Open</option>
                                  <option value="Partially Fixed">
                                    Partially Fixed
                                  </option>
                                  <option value="Closed">Closed</option>
                                  <option value="Reopened">Reopened</option>
                                  <option value="Risk Accepted">
                                    Risk Accepted
                                  </option>
                                </select>
                              </div>
                            </div>

                            {/* Clean Inline CVSS Strip */}
                            {activeAudit.complianceSettings.cvss && (
                              <div className="rounded-md bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                                  <span
                                    className={`rounded px-2 py-0.5 text-[11px] font-bold tabular-nums ${SEVERITY_BADGE_CLASS[activeFinding.severity]}`}
                                  >
                                    {activeFinding.cvssScore.toFixed(1)} {activeFinding.severity.toUpperCase()}
                                  </span>
                                  <span className="text-slate-500 truncate max-w-[340px]">
                                    {activeFinding.cvssVector}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  <select
                                    value={activeFinding.severity}
                                    onChange={(e) =>
                                      updateFinding({
                                        ...activeFinding,
                                        severity: e.target.value as SeverityLevel,
                                      })
                                    }
                                    aria-label="Finding Severity"
                                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                                  >
                                    <option value="Critical">Critical</option>
                                    <option value="High">High</option>
                                    <option value="Medium">Medium</option>
                                    <option value="Low">Low</option>
                                    <option value="Info">Info</option>
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => setShowCvssModal(true)}
                                    className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                                  >
                                    <Calculator className="h-3.5 w-3.5 text-slate-500" />
                                    CVSS Calculator
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Affected Hosts Section (Hairline Flat) */}
                            <div className="border-t border-slate-100 pt-4 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-700">
                                  Affected Hosts ({activeFinding.affectedHosts.length})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextHost = {
                                      ipOrUrl: `10.40.1.${
                                        10 + activeFinding.affectedHosts.length
                                      }`,
                                      hostname: `node-${
                                        activeFinding.affectedHosts.length + 1
                                      }.internal`,
                                      portProtocol: '443/TCP',
                                      status: activeFinding.currentStatus,
                                      evidenceNote: 'Verified vulnerable',
                                    };
                                    updateFinding({
                                      ...activeFinding,
                                      affectedHosts: [
                                        ...activeFinding.affectedHosts,
                                        nextHost,
                                      ],
                                    });
                                  }}
                                  className="text-xs font-semibold text-sky-600 hover:text-sky-800"
                                >
                                  + Add Affected Host/IP
                                </button>
                              </div>
                              <div className="max-h-48 overflow-auto">
                                <table className="w-full text-left border-collapse text-xs table-fixed">
                                  <thead>
                                    <tr className="border-b border-slate-100 text-[11px] text-slate-400">
                                      <th className="py-2 pr-3 w-[44%] font-medium">Host IP / URL</th>
                                      <th className="py-2 px-2 w-[16%] font-medium">Port</th>
                                      <th className="py-2 px-2 w-[16%] font-medium">Status</th>
                                      <th className="py-2 pl-2 w-[24%] font-medium">
                                        Note
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 font-mono">
                                    {activeFinding.affectedHosts.map((h, idx) => (
                                      <tr key={idx}>
                                        <td className="py-2 pr-3 font-medium text-slate-900 break-all">
                                          {h.ipOrUrl}
                                        </td>
                                        <td className="py-2 px-2 text-slate-600 whitespace-nowrap">
                                          {h.portProtocol || '443/HTTPS'}
                                        </td>
                                        <td className="py-2 px-2 whitespace-nowrap">
                                          <span
                                            className={`font-semibold ${
                                              h.status === 'Closed'
                                                ? 'text-green-700'
                                                : 'text-red-600'
                                            }`}
                                          >
                                            {h.status}
                                          </span>
                                        </td>
                                        <td className="py-2 pl-2 font-sans text-slate-600 truncate" title={h.evidenceNote || ''}>
                                          {h.evidenceNote || '—'}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>

                            {/* Editable Writeup Fields */}
                            <div className="space-y-4">
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  1. Technical Description
                                </label>
                                <textarea
                                  rows={3}
                                  value={activeFinding.description}
                                  onChange={(e) =>
                                    updateFinding({
                                      ...activeFinding,
                                      description: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 leading-relaxed"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  2. Business & Security Impact
                                </label>
                                <textarea
                                  rows={2}
                                  value={activeFinding.businessImpact}
                                  onChange={(e) =>
                                    updateFinding({
                                      ...activeFinding,
                                      businessImpact: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 leading-relaxed"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  3. Structured Steps to Reproduce (Aligned to PoC 1, PoC 2...)
                                </label>
                                <textarea
                                  rows={3}
                                  value={activeFinding.stepsToReproduce}
                                  onChange={(e) =>
                                    updateFinding({
                                      ...activeFinding,
                                      stepsToReproduce: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900 leading-relaxed"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  4. Actionable Engineering Remediation (Stack-Aware)
                                </label>
                                <textarea
                                  rows={3}
                                  value={activeFinding.remediation}
                                  onChange={(e) =>
                                    updateFinding({
                                      ...activeFinding,
                                      remediation: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 leading-relaxed"
                                />
                              </div>
                            </div>

                            {/* Ordered PoC Evidence & In-Browser Annotator */}
                            <div className="space-y-3 border-t border-slate-100 pt-5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h3 className="text-xs font-semibold text-slate-900">
                                    Proof of Concept ({activeFinding.pocs.length})
                                  </h3>
                                  <p className="text-xs text-slate-400">
                                    Click Annotate on any screenshot to blur PII or highlight evidence.
                                  </p>
                                </div>

                                <label className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Upload PoC</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    onChange={(e) => {
                                      const files = e.target.files;
                                      if (!files || files.length === 0) return;
                                      Array.from(files).forEach((file, idx) => {
                                        const reader = new FileReader();
                                        reader.onload = () => {
                                          const nextOrder =
                                            activeFinding.pocs.length + idx + 1;
                                          const newPoc: PoCEvidence = {
                                            id: `poc-up-${Date.now()}-${idx}`,
                                            orderNumber: nextOrder,
                                            filename: file.name,
                                            caption: `PoC ${nextOrder} — ${activeFinding.title} (${file.name})`,
                                            dataUrl: String(
                                              reader.result || ''
                                            ),
                                          };
                                          updateFinding({
                                            ...activeFinding,
                                            pocs: [
                                              ...activeFinding.pocs,
                                              newPoc,
                                            ],
                                          });
                                        };
                                        reader.readAsDataURL(file);
                                      });
                                    }}
                                    className="hidden"
                                  />
                                </label>
                              </div>

                              {activeFinding.pocs.length === 0 ? (
                                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                                  No PoC screenshots attached yet. Upload images above or ingest a structured PoC folder.
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  {activeFinding.pocs.map((poc) => (
                                    <div
                                      key={poc.id}
                                      className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2"
                                    >
                                      <div className="flex items-center justify-between text-xs gap-2">
                                        <span className="font-mono font-medium text-slate-700 truncate">
                                          PoC {poc.orderNumber} · {poc.filename}
                                          {poc.annotations &&
                                            poc.annotations.length > 0 && (
                                              <span className="ml-1.5 text-blue-600">
                                                ({poc.annotations.length})
                                              </span>
                                            )}
                                        </span>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setAnnotatingPoc(poc)
                                            }
                                            className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                          >
                                            <Edit3 className="h-3 w-3" />
                                            Annotate
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateFinding({
                                                ...activeFinding,
                                                pocs: activeFinding.pocs.filter(
                                                  (p) => p.id !== poc.id
                                                ),
                                              })
                                            }
                                            aria-label={`Delete PoC ${poc.orderNumber}`}
                                            className="rounded p-1 text-slate-400 hover:text-red-600"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </div>

                                      <img
                                        src={poc.dataUrl}
                                        alt={poc.caption}
                                        className="w-full h-44 object-contain rounded-md border border-slate-200 bg-slate-950"
                                      />

                                      <input
                                        type="text"
                                        value={poc.caption}
                                        onChange={(e) =>
                                          updateFinding({
                                            ...activeFinding,
                                            pocs: activeFinding.pocs.map((p) =>
                                              p.id === poc.id
                                                ? {
                                                    ...p,
                                                    caption: e.target.value,
                                                  }
                                                : p
                                            ),
                                          })
                                        }
                                        aria-label={`Caption for PoC ${poc.orderNumber}`}
                                        className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                                      />
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Dynamic Compliance Mappings (Strictly Filtered by Audit Checkbox Selector!) */}
                            <div className="space-y-3 border-t border-slate-200 pt-4">
                              <div className="flex items-center justify-between">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                  Enabled Compliance & Scoring Mappings
                                </h3>
                                <button
                                  type="button"
                                  onClick={() => setAuditTab('compliance')}
                                  className="text-xs font-semibold text-sky-600 hover:text-sky-800"
                                >
                                  Configure Enabled Frameworks →
                                </button>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {activeAudit.complianceSettings.owasp && (
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      {getContextualOwaspLabel(
                                        activeAudit.assessmentType
                                      )}
                                    </label>
                                    <input
                                      type="text"
                                      value={
                                        activeFinding.compliance.owasp || ''
                                      }
                                      onChange={(e) =>
                                        updateFinding({
                                          ...activeFinding,
                                          compliance: {
                                            ...activeFinding.compliance,
                                            owasp: e.target.value,
                                          },
                                        })
                                      }
                                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                                    />
                                  </div>
                                )}

                                {activeAudit.complianceSettings.cweMitre && (
                                  <>
                                    <div>
                                      <label className="block text-xs font-medium text-slate-700 mb-1">
                                        CWE ID & Name
                                      </label>
                                      <input
                                        type="text"
                                        value={
                                          activeFinding.compliance.cweId || ''
                                        }
                                        onChange={(e) =>
                                          updateFinding({
                                            ...activeFinding,
                                            compliance: {
                                              ...activeFinding.compliance,
                                              cweId: e.target.value,
                                            },
                                          })
                                        }
                                        className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-xs font-medium text-slate-700 mb-1">
                                        MITRE ATT&CK Technique / CVE Reference
                                      </label>
                                      <input
                                        type="text"
                                        value={
                                          activeFinding.compliance
                                            .mitreAttack || ''
                                        }
                                        onChange={(e) =>
                                          updateFinding({
                                            ...activeFinding,
                                            compliance: {
                                              ...activeFinding.compliance,
                                              mitreAttack: e.target.value,
                                            },
                                          })
                                        }
                                        className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                                      />
                                    </div>
                                  </>
                                )}

                                {activeAudit.complianceSettings.certIn && (
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      CERT-In Guidelines & Reporting Category
                                    </label>
                                    <input
                                      type="text"
                                      value={
                                        activeFinding.compliance
                                          .certInCategory || ''
                                      }
                                      onChange={(e) =>
                                        updateFinding({
                                          ...activeFinding,
                                          compliance: {
                                            ...activeFinding.compliance,
                                            certInCategory: e.target.value,
                                          },
                                        })
                                      }
                                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                                    />
                                  </div>
                                )}

                                {activeAudit.complianceSettings.iso27001 && (
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      ISO/IEC 27001:2022 Control
                                    </label>
                                    <input
                                      type="text"
                                      value={
                                        activeFinding.compliance.iso27001 || ''
                                      }
                                      onChange={(e) =>
                                        updateFinding({
                                          ...activeFinding,
                                          compliance: {
                                            ...activeFinding.compliance,
                                            iso27001: e.target.value,
                                          },
                                        })
                                      }
                                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                                    />
                                  </div>
                                )}

                                {activeAudit.complianceSettings.pciDss && (
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      PCI-DSS v4.0 Requirement
                                    </label>
                                    <input
                                      type="text"
                                      value={
                                        activeFinding.compliance.pciDss || ''
                                      }
                                      onChange={(e) =>
                                        updateFinding({
                                          ...activeFinding,
                                          compliance: {
                                            ...activeFinding.compliance,
                                            pciDss: e.target.value,
                                          },
                                        })
                                      }
                                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                                    />
                                  </div>
                                )}

                                {activeAudit.complianceSettings.nist80053 && (
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      NIST SP 800-53 / CSF Control
                                    </label>
                                    <input
                                      type="text"
                                      value={
                                        activeFinding.compliance.nist80053 || ''
                                      }
                                      onChange={(e) =>
                                        updateFinding({
                                          ...activeFinding,
                                          compliance: {
                                            ...activeFinding.compliance,
                                            nist80053: e.target.value,
                                          },
                                        })
                                      }
                                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                                    />
                                  </div>
                                )}

                                {activeAudit.complianceSettings.soc2 && (
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      SOC 2 Trust Services Criteria
                                    </label>
                                    <input
                                      type="text"
                                      value={
                                        activeFinding.compliance.soc2 || ''
                                      }
                                      onChange={(e) =>
                                        updateFinding({
                                          ...activeFinding,
                                          compliance: {
                                            ...activeFinding.compliance,
                                            soc2: e.target.value,
                                          },
                                        })
                                      }
                                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="p-12 text-center text-sm text-slate-500">
                            No findings in this audit yet. Click "Add Manual Finding" or open "PoC Folder / ZIP Importer".
                          </div>
                        )}
                      </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* =============================================================
                  TAB 2: STRUCTURED POC FOLDER / ZIP IMPORTER
                  ============================================================= */}
              {auditTab === 'importer' && (
                <PoCFolderImporter
                  auditPrefix={activeAudit.title
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4))
                    .join('-')}
                  existingFindingCount={activeAudit.findings.length}
                  onIngestFindings={async (newFindings, autoRunAi) => {
                    const updatedAudit: Audit = {
                      ...activeAudit,
                      findings: [...activeAudit.findings, ...newFindings],
                    };
                    updateAudit(updatedAudit);
                    if (newFindings[0]) {
                      setSelectedFindingId(newFindings[0].id);
                    }
                    setAuditTab('findings');

                    if (autoRunAi && newFindings.length > 0) {
                      for (const nf of newFindings) {
                        await handleGenerateFindingWithAI(nf);
                      }
                    }
                  }}
                />
              )}

              {/* =============================================================
                  TAB 3: STAGE 2 RETESTING LOOP & CLOSURE GATE
                  ============================================================= */}
              {auditTab === 'retesting' && (
                <RetestLoopManager
                  audit={activeAudit}
                  client={activeClient}
                  branding={state.branding}
                  onUpdateAudit={updateAudit}
                />
              )}

              {/* =============================================================
                  TAB 4: SCOPE & ASSET INVENTORY (200+ ASSETS SUPPORT)
                  ============================================================= */}
              {auditTab === 'scope' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Bulk Paste Scope Assets (IPs, Subnets, URLs, App Packages)
                    </h3>
                    <p className="text-xs text-slate-600">
                      Paste newline- or comma-separated IPs, hostnames, API endpoints, or mobile package identifiers.
                    </p>
                    <textarea
                      rows={6}
                      value={bulkScopeText}
                      onChange={(e) => setBulkScopeText(e.target.value)}
                      placeholder="10.40.5.10&#10;10.40.5.11&#10;https://checkout.apexfinserve.com"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={handleBulkAddScopeAssets}
                      disabled={!bulkScopeText.trim()}
                      className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      Add Assets to Scope Inventory
                    </button>
                  </div>

                  <div className="lg:col-span-8 rounded-lg border border-slate-200 bg-white overflow-hidden">
                    <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          In-Scope Asset Inventory ({activeAudit.scopeAssets.length}{' '}
                          Assets)
                        </h3>
                        <p className="text-xs text-slate-500">
                          Included in Sheet 3 of the exported Excel Tracker (.xlsx).
                        </p>
                      </div>
                      <input
                        type="text"
                        value={scopeSearch}
                        onChange={(e) => setScopeSearch(e.target.value)}
                        placeholder="Search IP, hostname, or OS..."
                        aria-label="Search scope inventory"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 w-60"
                      />
                    </div>

                    <div className="overflow-x-auto max-h-[540px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 px-4">#</th>
                            <th className="py-2.5 px-4">Target Identifier</th>
                            <th className="py-2.5 px-4">Hostname</th>
                            <th className="py-2.5 px-4">Environment</th>
                            <th className="py-2.5 px-4">OS / Tech Stack</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono">
                          {activeAudit.scopeAssets
                            .filter(
                              (s) =>
                                !scopeSearch.trim() ||
                                s.identifier
                                  .toLowerCase()
                                  .includes(scopeSearch.toLowerCase()) ||
                                (s.hostname || '')
                                  .toLowerCase()
                                  .includes(scopeSearch.toLowerCase()) ||
                                (s.osOrTechStack || '')
                                  .toLowerCase()
                                  .includes(scopeSearch.toLowerCase())
                            )
                            .map((asset, idx) => (
                              <tr key={asset.id} className="hover:bg-slate-50">
                                <td className="py-2 px-4 text-slate-400 tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="py-2 px-4 font-semibold text-slate-900">
                                  {asset.identifier}
                                </td>
                                <td className="py-2 px-4 text-slate-600">
                                  {asset.hostname || '—'}
                                </td>
                                <td className="py-2 px-4 font-sans text-slate-700">
                                  {asset.environment}
                                </td>
                                <td className="py-2 px-4 font-sans text-slate-600">
                                  {asset.osOrTechStack || '—'}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* =============================================================
                  TAB 5: CONFIGURABLE SCORING & COMPLIANCE CHECKBOX SELECTOR
                  ============================================================= */}
              {auditTab === 'compliance' && (
                <div className="space-y-6">
                  <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Configurable Scoring & Compliance Standards (Checkbox Selector)
                      </h2>
                      <p className="text-xs text-slate-600 mt-1">
                        Enable or disable scoring & compliance frameworks for this specific engagement. Only checked frameworks appear in the finding editor, AI writeup generator, compliance matrices, and exported Word/Excel deliverables.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {(
                        [
                          {
                            key: 'cvss',
                            title: 'CVSS Calculator (v3.1 & v4.0)',
                            desc: 'Interactive CVSS v3.1 & v4.0 base score calculator, vector string, and severity classification.',
                          },
                          {
                            key: 'owasp',
                            title: `OWASP (${getContextualOwaspLabel(
                              activeAudit.assessmentType
                            )})`,
                            desc: 'Auto-contextualized by audit type (OWASP Top 10, WSTG, MASVS, API Security Top 10).',
                          },
                          {
                            key: 'cweMitre',
                            title: 'CWE / CVE & MITRE ATT&CK',
                            desc: 'Common Weakness Enumeration (CWE ID), CVE reference, and MITRE ATT&CK Technique IDs.',
                          },
                          {
                            key: 'certIn',
                            title: 'CERT-In Guidelines & Audit Format',
                            desc: 'CERT-In empanelled technical reporting metadata and directive compliance fields.',
                          },
                          {
                            key: 'iso27001',
                            title: 'ISO/IEC 27001:2022 Annex A',
                            desc: 'Enterprise Information Security Management System (ISMS) Annex A control mapping.',
                          },
                          {
                            key: 'pciDss',
                            title: 'PCI-DSS v4.0',
                            desc: 'Payment Card Industry Data Security Standard v4.0 requirement alignment.',
                          },
                          {
                            key: 'nist80053',
                            title: 'NIST SP 800-53 Rev. 5 / CSF 2.0',
                            desc: 'NIST security and privacy control family mapping.',
                          },
                          {
                            key: 'soc2',
                            title: 'AICPA SOC 2 Trust Services Criteria',
                            desc: 'SOC 2 Common Criteria (CC6/CC7) mapping for SaaS & cloud platforms.',
                          },
                        ] as {
                          key: keyof ComplianceSettings;
                          title: string;
                          desc: string;
                        }[]
                      ).map((item) => {
                        const checked =
                          activeAudit.complianceSettings[item.key];
                        return (
                          <label
                            key={item.key}
                            className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                              checked
                                ? 'border-slate-900 bg-slate-50/80'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                updateAudit({
                                  ...activeAudit,
                                  complianceSettings: {
                                    ...activeAudit.complianceSettings,
                                    [item.key]: e.target.checked,
                                  },
                                })
                              }
                              className="mt-1 h-4 w-4 rounded border-slate-200 text-slate-900"
                            />
                            <div>
                              <div className="text-sm font-bold text-slate-900">
                                {item.title}
                              </div>
                              <div className="text-xs text-slate-600 mt-0.5">
                                {item.desc}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Filtered Compliance Summary Matrix */}
                  <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                    <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
                      <h3 className="text-sm font-bold text-slate-900">
                        Live Compliance Alignment Matrix (Filtered to Checked Standards)
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-3 px-4">ID</th>
                            <th className="py-3 px-4">Finding Title</th>
                            {activeAudit.complianceSettings.cvss && (
                              <th className="py-3 px-4">CVSS</th>
                            )}
                            {activeAudit.complianceSettings.owasp && (
                              <th className="py-3 px-4">OWASP</th>
                            )}
                            {activeAudit.complianceSettings.cweMitre && (
                              <th className="py-3 px-4">CWE / MITRE</th>
                            )}
                            {activeAudit.complianceSettings.certIn && (
                              <th className="py-3 px-4">CERT-In</th>
                            )}
                            {activeAudit.complianceSettings.iso27001 && (
                              <th className="py-3 px-4">ISO 27001</th>
                            )}
                            {activeAudit.complianceSettings.pciDss && (
                              <th className="py-3 px-4">PCI-DSS v4.0</th>
                            )}
                            {activeAudit.complianceSettings.nist80053 && (
                              <th className="py-3 px-4">NIST 800-53</th>
                            )}
                            {activeAudit.complianceSettings.soc2 && (
                              <th className="py-3 px-4">SOC 2</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeAudit.findings.map((f) => (
                            <tr key={f.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4 font-mono font-bold text-slate-900">
                                {f.findingCode}
                              </td>
                              <td className="py-3 px-4 font-semibold text-slate-900">
                                {f.title}
                              </td>
                              {activeAudit.complianceSettings.cvss && (
                                <td className="py-3 px-4 font-mono">
                                  {f.cvssScore.toFixed(1)} ({f.severity})
                                </td>
                              )}
                              {activeAudit.complianceSettings.owasp && (
                                <td className="py-3 px-4">
                                  {f.compliance.owasp || '—'}
                                </td>
                              )}
                              {activeAudit.complianceSettings.cweMitre && (
                                <td className="py-3 px-4">
                                  {[f.compliance.cweId, f.compliance.mitreAttack]
                                    .filter(Boolean)
                                    .join(' · ') || '—'}
                                </td>
                              )}
                              {activeAudit.complianceSettings.certIn && (
                                <td className="py-3 px-4">
                                  {f.compliance.certInCategory || '—'}
                                </td>
                              )}
                              {activeAudit.complianceSettings.iso27001 && (
                                <td className="py-3 px-4">
                                  {f.compliance.iso27001 || '—'}
                                </td>
                              )}
                              {activeAudit.complianceSettings.pciDss && (
                                <td className="py-3 px-4">
                                  {f.compliance.pciDss || '—'}
                                </td>
                              )}
                              {activeAudit.complianceSettings.nist80053 && (
                                <td className="py-3 px-4">
                                  {f.compliance.nist80053 || '—'}
                                </td>
                              )}
                              {activeAudit.complianceSettings.soc2 && (
                                <td className="py-3 px-4">
                                  {f.compliance.soc2 || '—'}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* =============================================================
                  TAB 6: THREE WORD (.DOCX) TEMPLATES & EXCEL (.XLSX) ENGINE
                  ============================================================= */}
              {auditTab === 'deliverables' && (
                <div className="space-y-6">
                  {/* Executive Narrative & Report Metadata Editor */}
                  <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        Report Executive Summary & Methodology Narrative (Embedded in .DOCX Deliverables)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setMainSection('templates')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-500" />
                        Customize in Template Studio
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Report Version Tag
                        </label>
                        <input
                          type="text"
                          value={activeAudit.reportVersion}
                          onChange={(e) =>
                            updateAudit({
                              ...activeAudit,
                              reportVersion: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Lead Security Auditor
                        </label>
                        <input
                          type="text"
                          value={activeAudit.leadAuditor}
                          onChange={(e) =>
                            updateAudit({
                              ...activeAudit,
                              leadAuditor: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          QA Practice Reviewer
                        </label>
                        <input
                          type="text"
                          value={activeAudit.reviewerName}
                          onChange={(e) =>
                            updateAudit({
                              ...activeAudit,
                              reviewerName: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Executive Summary Narrative
                      </label>
                      <textarea
                        rows={3}
                        value={activeAudit.executiveSummaryText}
                        onChange={(e) =>
                          updateAudit({
                            ...activeAudit,
                            executiveSummaryText: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 leading-relaxed"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Template 1: Draft Report Template */}
                    <div className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="text-xs font-mono uppercase tracking-wider text-amber-700 font-semibold">
                          Word Template #1
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          Draft Report Template (.DOCX)
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Includes prominent{' '}
                          <code className="font-mono">
                            DRAFT — FOR REVIEW ONLY
                          </code>{' '}
                          header banner, lighter review layout, inline reviewer/client remark placeholders, and open discussion notes for Stage 1 working reviews or mid-Stage 2 iterations.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          generateWordReportDocx(
                            activeAudit,
                            activeClient,
                            state.branding,
                            'draft'
                          )
                        }
                        className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                      >
                        <FileText className="h-4 w-4 text-amber-600" />
                        Download Draft Word Report (.DOCX)
                      </button>
                    </div>

                    {/* Template 2: Formal VAPT Report Template */}
                    <div className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="text-xs font-mono uppercase tracking-wider text-sky-700 font-semibold">
                          Word Template #2
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          Formal VAPT Report Template (.DOCX)
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Full executive-ready Word document with Branded Cover Page, Document Control Table, Executive Summary, Severity Distribution, Summary Table, and Detailed Technical Findings with embedded numbered PoC screenshots.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          generateWordReportDocx(
                            activeAudit,
                            activeClient,
                            state.branding,
                            'formal'
                          )
                        }
                        className="w-full flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <FileText className="h-4 w-4 text-slate-300" />
                        Download Formal VAPT Report (.DOCX)
                      </button>
                    </div>

                    {/* Template 3: Final Closure Report Template */}
                    <div className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="text-xs font-mono uppercase tracking-wider text-emerald-700 font-semibold">
                          Word Template #3 (Post-100% Closure)
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          Final Closure Report & Certificate (.DOCX)
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Confirmatory closure layout with Remediation Journey Summary, Complete Vulnerability Closure Matrix, Retest Evidence Appendix, and Formal Safe-to-Host Clearance Certificate page.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!auditReadiness?.isReadyForClosure}
                        onClick={() =>
                          generateWordReportDocx(
                            activeAudit,
                            activeClient,
                            state.branding,
                            'closure'
                          )
                        }
                        className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        <Award className="h-4 w-4" />
                        {auditReadiness?.isReadyForClosure
                          ? 'Download Final Closure Report (.DOCX)'
                          : `Locked (${auditReadiness?.closedCount}/${auditReadiness?.total} Closed)`}
                      </button>
                    </div>
                  </div>

                  {/* Multi-Sheet Excel Tracker & Print PDF Card */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="text-xs font-mono uppercase tracking-wider text-emerald-700 font-semibold">
                          3-Sheet SheetJS Engine
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          Multi-Sheet Excel Vulnerability Tracker (.XLSX)
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Generates 3 structured sheets:{' '}
                          <strong>Sheet 1: Dashboard Summary</strong>,{' '}
                          <strong>Sheet 2: Vulnerability Tracker</strong> (with dynamic columns for Stage 1 + every Retest iteration), and{' '}
                          <strong>Sheet 3: Asset Scope Inventory</strong> (
                          {activeAudit.scopeAssets.length} hosts).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          generateExcelTrackerXlsx(
                            activeAudit,
                            activeClient,
                            state.branding
                          )
                        }
                        className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <FileSpreadsheet className="h-4 w-4" />
                        Download Multi-Sheet Excel Tracker (.XLSX)
                      </button>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-semibold">
                            Paginated A4 Print-to-PDF Builder
                          </div>
                          <h3 className="text-base font-bold text-slate-900">
                            Live A4 Preview & Print-Ready PDF
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            Preview dual logos, Table of Contents with page numbers, CVSS risk-rating table, and one vulnerability per A4 page before saving as PDF.
                          </p>
                        </div>

                        <select
                          value={deliverablesTemplateId}
                          onChange={(e) => setDeliverablesTemplateId(e.target.value)}
                          aria-label="Select report template for PDF preview"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          {[...DEFAULT_REPORT_TEMPLATES, ...customReportTemplates].map(
                            (tpl) => (
                              <option key={tpl.id} value={tpl.id}>
                                {tpl.name} ({tpl.category})
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setShowDeliverablesPreview((v) => !v)}
                          className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                        >
                          <FileText className="h-4 w-4 text-slate-600" />
                          {showDeliverablesPreview ? 'Hide Preview' : 'Live A4 Preview'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!showDeliverablesPreview) {
                              setShowDeliverablesPreview(true);
                              window.setTimeout(() => {
                                deliverablesPrintRef.current?.();
                              }, 250);
                            } else {
                              deliverablesPrintRef.current?.();
                            }
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <Printer className="h-4 w-4" />
                          Print / Save PDF
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Dual Logos Bar + Optional Inline Paginated A4 Preview */}
                  <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">
                          Report Cover & Running Header Logos
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Stored locally in your browser and applied to A4 PDF previews and Word (.docx) exports.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
                      <LogoUploadControl
                        label="Audit Firm Logo"
                        helperText={state.branding.auditFirmName}
                        fallbackText={state.branding.logoText || state.branding.auditFirmName}
                        logoDataUrl={state.branding.logoDataUrl}
                        onChange={(url) =>
                          setState((prev) => ({
                            ...prev,
                            branding: { ...prev.branding, logoDataUrl: url },
                          }))
                        }
                      />
                      {activeClient && (
                        <LogoUploadControl
                          label="Client Organization Logo"
                          helperText={activeClient.name}
                          fallbackText={activeClient.name}
                          logoDataUrl={activeClient.logoDataUrl}
                          onChange={(url) =>
                            handleUpdateClientLogo(activeClient.id, url)
                          }
                        />
                      )}
                    </div>
                  </div>

                  {showDeliverablesPreview && (() => {
                    const selectedTpl =
                      [...DEFAULT_REPORT_TEMPLATES, ...customReportTemplates].find(
                        (t) => t.id === deliverablesTemplateId
                      ) || DEFAULT_REPORT_TEMPLATES[0];
                    return (
                      <PaginatedA4Report
                        template={selectedTpl}
                        audit={activeAudit}
                        client={activeClient}
                        branding={state.branding}
                        onTriggerPrintReady={(fn) => {
                          deliverablesPrintRef.current = fn;
                        }}
                      />
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              SECTION 2B: REPORT TEMPLATE STUDIO
              ================================================================= */}
          {mainSection === 'templates' && (
            <ReportTemplateStudio
              clients={state.clients}
              audits={state.audits}
              branding={state.branding}
              customTemplates={customReportTemplates}
              activeAuditId={activeAudit?.id}
              onSaveTemplate={handleSaveReportTemplate}
              onDeleteTemplate={handleDeleteReportTemplate}
              onOpenBrandingSettings={() => setMainSection('branding')}
            />
          )}

          {/* =================================================================
              SECTION 3: REUSABLE VULNERABILITY KNOWLEDGE BASE
              ================================================================= */}
          {mainSection === 'library' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    Vulnerability Knowledge Base ({state.library.length} Templates)
                  </h1>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Standardized, reusable VAPT finding writeups with pre-mapped OWASP, CWE, and MITRE controls.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Search knowledge base..."
                      aria-label="Search vulnerability knowledge base"
                      className="rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 w-56"
                    />
                  </div>
                  <select
                    value={libraryCategoryFilter}
                    onChange={(e) => setLibraryCategoryFilter(e.target.value)}
                    aria-label="Filter library by assessment category"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
                  >
                    <option value="ALL">All Categories</option>
                    {ASSESSMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowNewLibraryModal(true)}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Writeup Template
                  </button>
                </div>
              </div>

              {(() => {
                const visibleLibraryItems = state.library.filter((item) => {
                  if (
                    libraryCategoryFilter !== 'ALL' &&
                    item.category !== libraryCategoryFilter
                  ) {
                    return false;
                  }
                  if (librarySearch.trim()) {
                    const q = librarySearch.toLowerCase();
                    return (
                      item.title.toLowerCase().includes(q) ||
                      item.description.toLowerCase().includes(q)
                    );
                  }
                  return true;
                });
                const visibleIds = visibleLibraryItems.map((i) => i.id);
                const allVisibleSelected =
                  visibleIds.length > 0 &&
                  visibleIds.every((id) => selectedLibraryIds.includes(id));

                return (
                  <div className="space-y-4">
                    {selectedLibraryIds.length > 0 && (
                      <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-xs">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {selectedLibraryIds.length} selected
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (allVisibleSelected) {
                                setSelectedLibraryIds((prev) =>
                                  prev.filter((id) => !visibleIds.includes(id))
                                );
                              } else {
                                setSelectedLibraryIds((prev) =>
                                  Array.from(new Set([...prev, ...visibleIds]))
                                );
                              }
                            }}
                            className="font-medium text-slate-700 hover:text-slate-900 hover:underline whitespace-nowrap"
                          >
                            {allVisibleSelected
                              ? 'Unselect Visible'
                              : `Select Visible (${visibleIds.length})`}
                          </button>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedLibraryIds([])}
                            className="font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
                          >
                            Clear
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const picked = state.library.filter((i) =>
                              selectedLibraryIds.includes(i.id)
                            );
                            if (picked.length > 0) {
                              setLibraryInsertItems(picked);
                            }
                          }}
                          className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap tabular-nums"
                        >
                          Add Selected ({selectedLibraryIds.length}) to Report
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {visibleLibraryItems.map((item) => {
                        const isChecked = selectedLibraryIds.includes(item.id);
                        return (
                          <div
                            key={item.id}
                            className={`rounded-lg border p-6 flex flex-col justify-between space-y-4 transition-colors ${
                              isChecked
                                ? 'border-slate-900 bg-slate-50/70'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500">
                                <label className="inline-flex items-center gap-2 cursor-pointer min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      setSelectedLibraryIds((prev) =>
                                        e.target.checked
                                          ? [...prev, item.id]
                                          : prev.filter((id) => id !== item.id)
                                      );
                                    }}
                                    aria-label={`Select ${item.title}`}
                                    className="rounded border-slate-300 text-slate-900 shrink-0"
                                  />
                                  <span className="truncate">{item.category}</span>
                                </label>
                                <span
                                  className={`rounded px-2 py-0.5 text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                                    SEVERITY_BADGE_CLASS[item.severity]
                                  }`}
                                >
                                  {item.severity.toUpperCase()}{' '}
                                  {item.cvssScore.toFixed(1)}
                                </span>
                              </div>
                              <h3 className="text-base font-bold text-slate-900">
                                {item.title}
                              </h3>
                              <p className="text-xs text-slate-600 line-clamp-3">
                                {item.description}
                              </p>
                              <div className="text-[11px] font-mono text-slate-500 pt-1">
                                {item.compliance.owasp} · {item.compliance.cweId}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleInsertLibraryItemToAudit(item)}
                              className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                            >
                              Add to Report
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* =================================================================
              SECTION 4: BRANDING & REPORT TEMPLATE SETTINGS
              ================================================================= */}
          {mainSection === 'branding' && (
            <div className="max-w-3xl space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  Branding & Document Control Settings
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Configure your Audit Firm branding, Signatory credentials, CERT-In Empanelled ID, and Confidentiality footers applied across all 3 Word (.docx) templates, Excel trackers, and Client Portals.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
                <div className="pb-4 border-b border-slate-100">
                  <LogoUploadControl
                    label="Audit Firm Logo (Cover & Running Headers)"
                    helperText="PNG, JPG, WebP, or SVG · Stored locally for A4 PDF previews and DOCX reports"
                    fallbackText={state.branding.logoText || state.branding.auditFirmName}
                    logoDataUrl={state.branding.logoDataUrl}
                    onChange={(url) =>
                      setState((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, logoDataUrl: url },
                      }))
                    }
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Audit Firm / Practice Name
                    </label>
                    <input
                      type="text"
                      value={state.branding.auditFirmName}
                      onChange={(e) =>
                        setState({
                          ...state,
                          branding: {
                            ...state.branding,
                            auditFirmName: e.target.value,
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      CERT-In / Practice Empanelment ID
                    </label>
                    <input
                      type="text"
                      value={state.branding.certInEmpanelledId}
                      onChange={(e) =>
                        setState({
                          ...state,
                          branding: {
                            ...state.branding,
                            certInEmpanelledId: e.target.value,
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Authorized Signatory Name & Certifications
                    </label>
                    <input
                      type="text"
                      value={state.branding.signatoryName}
                      onChange={(e) =>
                        setState({
                          ...state,
                          branding: {
                            ...state.branding,
                            signatoryName: e.target.value,
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Signatory Title
                    </label>
                    <input
                      type="text"
                      value={state.branding.signatoryTitle}
                      onChange={(e) =>
                        setState({
                          ...state,
                          branding: {
                            ...state.branding,
                            signatoryTitle: e.target.value,
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Document Classification Banner
                  </label>
                  <select
                    value={state.branding.documentClassification}
                    onChange={(e) =>
                      setState({
                        ...state,
                        branding: {
                          ...state.branding,
                          documentClassification: e.target
                            .value as typeof state.branding.documentClassification,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="STRICTLY CONFIDENTIAL">
                      STRICTLY CONFIDENTIAL
                    </option>
                    <option value="CONFIDENTIAL — INTERNAL & CLIENT ONLY">
                      CONFIDENTIAL — INTERNAL & CLIENT ONLY
                    </option>
                    <option value="RESTRICTED">RESTRICTED</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Confidentiality Footer Text
                  </label>
                  <input
                    type="text"
                    value={state.branding.confidentialityFooter}
                    onChange={(e) =>
                      setState({
                        ...state,
                        branding: {
                          ...state.branding,
                          confidentialityFooter: e.target.value,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Interactive Modals */}
      {showCvssModal && activeFinding && (
        <CVSSCalculatorModal
          initialVersion={activeFinding.cvssVersion}
          initialVector={activeFinding.cvssVector}
          onApply={(res) => {
            updateFinding({
              ...activeFinding,
              cvssVersion: res.version,
              cvssVector: res.vector,
              cvssScore: res.score,
              severity: res.severity,
            });
          }}
          onClose={() => setShowCvssModal(false)}
        />
      )}

      {annotatingPoc && activeFinding && (
        <PoCAnnotatorModal
          poc={annotatingPoc}
          onSave={(updatedPoc) => {
            updateFinding({
              ...activeFinding,
              pocs: activeFinding.pocs.map((p) =>
                p.id === updatedPoc.id ? updatedPoc : p
              ),
            });
          }}
          onClose={() => setAnnotatingPoc(null)}
        />
      )}

      {/* New Audit Modal */}
      {showNewAuditModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateNewAudit}
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">
              Create New VAPT Audit Engagement
            </h2>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Client Organization
                </label>
                <span className="text-[11px] font-mono text-slate-400">
                  Selected:{' '}
                  <strong className="text-slate-700">
                    {clientById.get(newAuditClientId)?.name || 'None'}
                  </strong>
                </span>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={newAuditClientSearch}
                  onChange={(e) => setNewAuditClientSearch(e.target.value)}
                  placeholder={`Search ${state.clients.length} client organization(s)...`}
                  aria-label="Search client for new engagement"
                  className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div
                role="listbox"
                aria-label="Matching client organizations"
                className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100"
              >
                {matchingNewAuditClients.visible.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-slate-400 text-center">
                    No matching clients.
                  </div>
                ) : (
                  matchingNewAuditClients.visible.map((c) => {
                    const selected = c.id === newAuditClientId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => setNewAuditClientId(c.id)}
                        className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                          selected
                            ? 'bg-slate-900 text-white'
                            : 'hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-semibold">{c.name}</span>
                          <span
                            className={`ml-2 text-[11px] ${
                              selected ? 'text-slate-300' : 'text-slate-400'
                            }`}
                          >
                            {c.industry}
                          </span>
                        </div>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
              {matchingNewAuditClients.total > matchingNewAuditClients.visible.length && (
                <div className="text-[11px] font-mono text-slate-400">
                  Showing {matchingNewAuditClients.visible.length} of{' '}
                  {matchingNewAuditClients.total} clients — type to narrow results
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Engagement Title
              </label>
              <input
                type="text"
                required
                value={newAuditTitle}
                onChange={(e) => setNewAuditTitle(e.target.value)}
                placeholder="e.g., Core Payment Gateway API Security VAPT"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assessment Type
              </label>
              <select
                value={newAuditType}
                onChange={(e) =>
                  setNewAuditType(e.target.value as AssessmentType)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {ASSESSMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewAuditModal(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Create VAPT Audit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Client Modal */}
      {showNewClientModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateNewClient}
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">
              Add New Client Organization
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Organization Name
              </label>
              <input
                type="text"
                required
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="e.g., Horizon Digital Bank Ltd."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Industry Vertical
              </label>
              <input
                type="text"
                value={newClientIndustry}
                onChange={(e) => setNewClientIndustry(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Primary CISO / Stakeholder Contact
              </label>
              <input
                type="text"
                value={newClientContact}
                onChange={(e) => setNewClientContact(e.target.value)}
                placeholder="e.g., Priya Nair (CISO)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewClientModal(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Client Organization
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Library Writeup Template Modal */}
      {showNewLibraryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateCustomLibraryItem}
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">
              Create Standardized Vulnerability Template
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vulnerability Title
              </label>
              <input
                type="text"
                required
                value={newLibTitle}
                onChange={(e) => setNewLibTitle(e.target.value)}
                placeholder="e.g., OAuth2 Redirect URI Open Redirect & Token Leakage"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assessment Category
                </label>
                <select
                  value={newLibCategory}
                  onChange={(e) =>
                    setNewLibCategory(e.target.value as AssessmentType)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {ASSESSMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Severity
                </label>
                <select
                  value={newLibSeverity}
                  onChange={(e) =>
                    setNewLibSeverity(e.target.value as SeverityLevel)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Technical Description
              </label>
              <textarea
                rows={2}
                value={newLibDesc}
                onChange={(e) => setNewLibDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Business Impact
              </label>
              <textarea
                rows={2}
                value={newLibImpact}
                onChange={(e) => setNewLibImpact(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recommended Remediation
              </label>
              <textarea
                rows={2}
                value={newLibRemediation}
                onChange={(e) => setNewLibRemediation(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewLibraryModal(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save to Knowledge Base
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Global Command Palette (Ctrl/Cmd + K) */}
      <CommandPaletteModal
        open={commandPaletteOpen}
        clients={state.clients}
        audits={state.audits}
        library={state.library}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectSection={(sec) => setMainSection(sec)}
        onSelectAudit={(audId, tab) => handleSelectAudit(audId, tab || 'findings')}
        onSelectFinding={handleSelectFindingFromPalette}
        onOpenClientPortal={(cId) => {
          setSelectedClientId(cId);
          const firstAud = state.audits.find((a) => a.clientId === cId);
          if (firstAud) setSelectedAuditId(firstAud.id);
          setClientPortalMode(true);
        }}
        onOpenNewClient={() => setShowNewClientModal(true)}
        onOpenNewAudit={() => setShowNewAuditModal(true)}
        onToggleSidebarCollapse={() => setSidebarCollapsed((c) => !c)}
        onInsertLibraryItem={handleInsertLibraryItemToAudit}
      />

      {/* Knowledge Base → Add to Report Target Picker & Next-Step Modal */}
      <AddLibraryToReportModal
        items={libraryInsertItems}
        clients={state.clients}
        audits={state.audits}
        defaultClientId={lastLibraryTargetClientId || selectedClientId}
        defaultAuditId={lastLibraryTargetAuditId || selectedAuditId}
        onClose={() => setLibraryInsertItems([])}
        onConfirmInsert={handleConfirmInsertLibraryItems}
        onOpenFinding={handleOpenInsertedFinding}
        onAddNewVulnToReport={handleAddNewVulnToReport}
      />

      {/* Undo Toast for Finding Delete / Bulk Status / Bulk Severity */}
      {undoSnapshot && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 no-print flex items-center gap-3 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs text-white shadow-lg"
        >
          <span className="font-medium tabular-nums">{undoSnapshot.label}</span>
          <button
            type="button"
            onClick={handleUndoLastFindingChange}
            className="inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            Undo
          </button>
          <button
            type="button"
            aria-label="Dismiss undo notice"
            onClick={() => {
              if (undoTimerRef.current !== null) {
                window.clearTimeout(undoTimerRef.current);
                undoTimerRef.current = null;
              }
              setUndoSnapshot(null);
            }}
            className="rounded p-1 text-slate-400 hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

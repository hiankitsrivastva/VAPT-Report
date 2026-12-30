import React, { useState, useMemo } from 'react';
import {
  LayoutDashboard,
  Building2,
  BookOpen,
  Sliders,
  ChevronDown,
  ChevronRight,
  Plus,
  Download,
  Upload,
  RotateCcw,
  Search,
  ExternalLink,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
  FolderUp,
  RefreshCw,
  Server,
  CheckSquare,
  FileText,
  Award,
  Star,
  ArrowRight,
} from 'lucide-react';
import {
  ClientOrganization,
  Audit,
  BrandingSettings,
} from '../types/vapt';
import { computeClosureReadiness } from '../utils/cvss';

export type MainSection =
  | 'portfolio'
  | 'clients'
  | 'audit'
  | 'library'
  | 'templates'
  | 'branding';
export type AuditTab =
  | 'findings'
  | 'importer'
  | 'retesting'
  | 'scope'
  | 'compliance'
  | 'deliverables';

interface EnterpriseSidebarProps {
  clients: ClientOrganization[];
  audits: Audit[];
  branding: BrandingSettings;
  activeClient: ClientOrganization | undefined;
  activeAudit: Audit | undefined;
  pinnedClientIds: string[];
  mainSection: MainSection;
  auditTab: AuditTab;
  libraryCount: number;
  templateCount: number;
  mobileOpen: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenCommandPalette: () => void;
  onCloseMobile: () => void;
  onSelectSection: (section: MainSection) => void;
  onSelectAudit: (auditId: string, tab?: AuditTab) => void;
  onSelectAuditTab: (tab: AuditTab) => void;
  onOpenNewClientModal: () => void;
  onOpenNewAuditModal: (clientId?: string) => void;
  onOpenClientPortal: (clientId: string) => void;
  onExportJson: () => void;
  onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetSeedData: () => void;
}

const MAX_INLINE_CLIENTS_IDLE = 6;
const MAX_INLINE_CLIENTS_SEARCH = 10;

export const EnterpriseSidebar: React.FC<EnterpriseSidebarProps> = ({
  clients,
  audits,
  branding,
  activeClient,
  activeAudit,
  pinnedClientIds,
  mainSection,
  auditTab,
  libraryCount,
  templateCount,
  mobileOpen,
  collapsed,
  onToggleCollapse,
  onOpenCommandPalette,
  onCloseMobile,
  onSelectSection,
  onSelectAudit,
  onSelectAuditTab,
  onOpenNewClientModal,
  onOpenNewAuditModal,
  onOpenClientPortal,
  onExportJson,
  onImportJson,
  onResetSeedData,
}) => {
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [expandedClients, setExpandedClients] = useState<Record<string, boolean>>(
    () => {
      const init: Record<string, boolean> = {};
      if (clients.length <= MAX_INLINE_CLIENTS_IDLE) {
        for (const c of clients) init[c.id] = true;
      } else if (activeClient?.id) {
        init[activeClient.id] = true;
      } else if (clients[0]?.id) {
        init[clients[0].id] = true;
      }
      return init;
    }
  );

  const toggleClient = (clientId: string) => {
    setExpandedClients((prev) => ({
      ...prev,
      [clientId]: !prev[clientId],
    }));
  };

  const pendingRetestCount = activeAudit
    ? activeAudit.findings.filter((f) => f.clientRetestRequest?.pending).length
    : 0;

  const auditNavItems: {
    id: AuditTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    counter?: string | number;
    highlight?: boolean;
  }[] = activeAudit
    ? [
        {
          id: 'findings',
          label: 'Findings',
          icon: ShieldAlert,
          counter: activeAudit.findings.length,
        },
        {
          id: 'importer',
          label: 'PoC Import',
          icon: FolderUp,
        },
        {
          id: 'retesting',
          label: 'Retesting',
          icon: RefreshCw,
          counter:
            pendingRetestCount > 0
              ? `${pendingRetestCount} req`
              : `#${activeAudit.currentIteration}`,
          highlight: pendingRetestCount > 0,
        },
        {
          id: 'scope',
          label: 'Scope & Assets',
          icon: Server,
          counter: activeAudit.scopeAssets.length,
        },
        {
          id: 'compliance',
          label: 'Compliance',
          icon: CheckSquare,
          counter: Object.values(activeAudit.complianceSettings).filter(Boolean)
            .length,
        },
        {
          id: 'deliverables',
          label: 'Reports',
          icon: FileText,
        },
      ]
    : [];

  const auditsByClient = useMemo(() => {
    const map = new Map<string, Audit[]>();
    for (const a of audits) {
      const list = map.get(a.clientId);
      if (list) list.push(a);
      else map.set(a.clientId, [a]);
    }
    return map;
  }, [audits]);

  const pinnedSet = useMemo(() => new Set(pinnedClientIds), [pinnedClientIds]);

  const { visibleClients, totalMatchingClients, isCapped } = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (q) {
      const matches = clients.filter((c) => {
        if (c.name.toLowerCase().includes(q)) return true;
        if (c.industry.toLowerCase().includes(q)) return true;
        const cAudits = auditsByClient.get(c.id) || [];
        return cAudits.some((a) => a.title.toLowerCase().includes(q));
      });
      return {
        visibleClients: matches.slice(0, MAX_INLINE_CLIENTS_SEARCH),
        totalMatchingClients: matches.length,
        isCapped: matches.length > MAX_INLINE_CLIENTS_SEARCH,
      };
    }

    if (clients.length <= MAX_INLINE_CLIENTS_IDLE) {
      return {
        visibleClients: clients,
        totalMatchingClients: clients.length,
        isCapped: false,
      };
    }

    // Prioritize pinned -> active client -> remaining clients up to cap
    const seen = new Set<string>();
    const ordered: ClientOrganization[] = [];
    for (const c of clients) {
      if (pinnedSet.has(c.id) && !seen.has(c.id)) {
        seen.add(c.id);
        ordered.push(c);
      }
    }
    if (activeClient && !seen.has(activeClient.id)) {
      seen.add(activeClient.id);
      ordered.push(activeClient);
    }
    for (const c of clients) {
      if (ordered.length >= MAX_INLINE_CLIENTS_IDLE) break;
      if (!seen.has(c.id)) {
        seen.add(c.id);
        ordered.push(c);
      }
    }
    return {
      visibleClients: ordered,
      totalMatchingClients: clients.length,
      isCapped: clients.length > ordered.length,
    };
  }, [clients, auditsByClient, pinnedSet, activeClient, sidebarSearch]);

  // Compact Icon-Rail Desktop Sidebar (w-16)
  const collapsedSidebarContent = (
    <div className="flex h-full w-16 flex-col items-center bg-white text-slate-700 select-none border-r border-slate-200 py-3">
      <button
        type="button"
        onClick={() => onSelectSection('portfolio')}
        title="AegisVAPT"
        aria-label="AegisVAPT Home"
        className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white font-display font-bold text-xs hover:bg-slate-800 transition-colors"
      >
        AV
      </button>

      <button
        type="button"
        onClick={onToggleCollapse}
        title="Expand sidebar"
        aria-label="Expand sidebar navigation"
        className="mt-3 rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
      >
        <PanelLeftOpen className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onOpenCommandPalette}
        title="Search (Ctrl+K)"
        aria-label="Open command palette"
        className="mt-1 rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
      >
        <Search className="h-4 w-4" />
      </button>

      <div className="my-3 h-px w-8 bg-slate-200" />

      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => onSelectSection('portfolio')}
          title="Portfolio"
          aria-label="Portfolio"
          className={`rounded-md p-2 transition-colors ${
            mainSection === 'portfolio'
              ? 'bg-slate-900 text-white'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectSection('clients')}
          title={`Clients (${clients.length})`}
          aria-label="Clients Directory"
          className={`rounded-md p-2 transition-colors ${
            mainSection === 'clients'
              ? 'bg-slate-900 text-white'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Building2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectSection('library')}
          title={`Knowledge Base (${libraryCount})`}
          aria-label="Vulnerability Knowledge Base"
          className={`rounded-md p-2 transition-colors ${
            mainSection === 'library'
              ? 'bg-slate-900 text-white'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <BookOpen className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectSection('templates')}
          title={`Report Templates (${templateCount})`}
          aria-label="Report Template Studio"
          className={`rounded-md p-2 transition-colors ${
            mainSection === 'templates'
              ? 'bg-slate-900 text-white'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FileText className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectSection('branding')}
          title="Branding"
          aria-label="Report Branding & Signatory"
          className={`rounded-md p-2 transition-colors ${
            mainSection === 'branding'
              ? 'bg-slate-900 text-white'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Sliders className="h-4 w-4" />
        </button>
      </div>

      {activeAudit && (
        <>
          <div className="my-3 h-px w-8 bg-slate-200" />
          <div className="flex flex-col items-center gap-1 flex-1 overflow-y-auto">
            {auditNavItems.map((item) => {
              const Icon = item.icon;
              const isSelected =
                mainSection === 'audit' && auditTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection('audit');
                    onSelectAuditTab(item.id);
                  }}
                  title={item.label}
                  aria-label={item.label}
                  className={`rounded-md p-2 transition-colors ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>
        </>
      )}

      <div className="mt-auto flex flex-col items-center gap-1 pt-3 border-t border-slate-200 w-full">
        <button
          type="button"
          onClick={() => onOpenNewAuditModal()}
          title="New Engagement"
          aria-label="Create new VAPT audit"
          className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onExportJson}
          title="Export JSON Backup"
          aria-label="Export JSON backup"
          className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <Download className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  // Clean Light Enterprise Sidebar (w-64)
  const expandedSidebarContent = (
    <div className="flex h-full w-64 flex-col bg-white text-slate-700 select-none border-r border-slate-200">
      {/* 1. Minimal Brand Header */}
      <div className="flex h-14 items-center justify-between px-4 border-b border-slate-100 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectSection('portfolio');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white font-display font-bold text-xs shrink-0">
            AV
          </div>
          <span className="font-display text-sm font-bold tracking-tight text-slate-900 truncate">
            AegisVAPT
          </span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse sidebar"
            aria-label="Collapse sidebar navigation"
            className="hidden lg:inline-flex rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>

          {mobileOpen && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Sleek Search Trigger */}
      <div className="px-3 pt-3 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenCommandPalette();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-500 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 transition-colors"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="truncate">Search or jump...</span>
          </span>
          <kbd className="font-mono text-[10px] text-slate-400 shrink-0">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-6">
        {/* Workspace Section */}
        <nav aria-label="Workspace" className="space-y-0.5">
          <div className="px-2 pb-1 text-[11px] font-medium text-slate-400">
            Workspace
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectSection('portfolio');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
              mainSection === 'portfolio'
                ? 'bg-slate-100 text-slate-900 font-semibold'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <LayoutDashboard className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate">Portfolio</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {audits.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('clients');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
              mainSection === 'clients'
                ? 'bg-slate-100 text-slate-900 font-semibold'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Building2 className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate">Clients</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {clients.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('library');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
              mainSection === 'library'
                ? 'bg-slate-100 text-slate-900 font-semibold'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <BookOpen className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate">Knowledge Base</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {libraryCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('templates');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
              mainSection === 'templates'
                ? 'bg-slate-100 text-slate-900 font-semibold'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <FileText className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate">Report Templates</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {templateCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('branding');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
              mainSection === 'branding'
                ? 'bg-slate-100 text-slate-900 font-semibold'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Sliders className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate">Branding & Signatory</span>
            </span>
          </button>
        </nav>

        {/* Capped Client & Audit Tree (Scales cleanly to 100+ clients) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-2">
            <span className="text-[11px] font-medium text-slate-400">
              {clients.length > MAX_INLINE_CLIENTS_IDLE && !sidebarSearch.trim()
                ? 'Pinned & Recent'
                : 'Clients & Audits'}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onOpenNewClientModal}
                title="New Client"
                className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                +Client
              </button>
              <button
                type="button"
                onClick={() => onOpenNewAuditModal()}
                title="New Engagement"
                className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-900 hover:bg-slate-100"
              >
                +Audit
              </button>
            </div>
          </div>

          {clients.length > 3 && (
            <div className="px-1 relative">
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Filter clients or audits..."
                aria-label="Filter clients or audits in sidebar"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 pr-6 py-1 text-xs text-slate-800 placeholder:text-slate-400"
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  aria-label="Clear sidebar filter"
                  className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            {visibleClients.length === 0 ? (
              <div className="px-2 py-3 text-[11px] text-slate-400">
                No matches for "{sidebarSearch}".
              </div>
            ) : (
              visibleClients.map((client) => {
                const rawClientAudits = auditsByClient.get(client.id) || [];
                const q = sidebarSearch.trim().toLowerCase();
                const clientAudits = q
                  ? rawClientAudits.filter(
                      (a) =>
                        client.name.toLowerCase().includes(q) ||
                        client.industry.toLowerCase().includes(q) ||
                        a.title.toLowerCase().includes(q)
                    )
                  : rawClientAudits;
                const isPinned = pinnedSet.has(client.id);
                const isExpanded =
                  q.length > 0
                    ? true
                    : expandedClients[client.id] ??
                      (clients.length <= MAX_INLINE_CLIENTS_IDLE ||
                        client.id === activeClient?.id);

                return (
                  <div key={client.id} className="space-y-0.5">
                    <div className="group flex items-center justify-between rounded-md px-1.5 py-1 hover:bg-slate-50">
                      <button
                        type="button"
                        onClick={() => toggleClient(client.id)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:text-slate-950 truncate flex-1 text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        )}
                        {isPinned && (
                          <Star className="h-3 w-3 fill-orange-500 text-orange-500 shrink-0" />
                        )}
                        <span className="truncate">{client.name}</span>
                      </button>

                      <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenClientPortal(client.id)}
                          title={`Open ${client.name} Client Portal`}
                          aria-label={`Preview ${client.name} Client Portal`}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-800"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenNewAuditModal(client.id)}
                          title={`Add Audit to ${client.name}`}
                          aria-label={`Add Audit to ${client.name}`}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-800"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="ml-3 pl-2.5 border-l border-slate-200/80 space-y-0.5">
                        {clientAudits.map((aud) => {
                          const isSelected =
                            mainSection === 'audit' && aud.id === activeAudit?.id;
                          const readiness = computeClosureReadiness(
                            aud.findings,
                            aud.riskAcceptedOverride
                          );
                          const hasRetestReq = aud.findings.some(
                            (f) => f.clientRetestRequest?.pending
                          );
                          return (
                            <button
                              key={aud.id}
                              type="button"
                              onClick={() => {
                                onSelectAudit(aud.id);
                                onCloseMobile();
                              }}
                              className={`w-full text-left rounded-md px-2 py-1.5 transition-colors ${
                                isSelected
                                  ? 'bg-slate-100 text-slate-900'
                                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span
                                  className={`text-xs truncate ${
                                    isSelected ? 'font-semibold' : 'font-medium'
                                  }`}
                                >
                                  {aud.title}
                                </span>
                                {readiness.isReadyForClosure && (
                                  <Award className="h-3.5 w-3.5 text-green-700 shrink-0" />
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                                <span
                                  className={
                                    hasRetestReq
                                      ? 'text-blue-600 font-medium'
                                      : ''
                                  }
                                >
                                  {hasRetestReq
                                    ? 'Retest req'
                                    : aud.stage === 'Stage 2'
                                    ? `Stage 2 · #${aud.currentIteration}`
                                    : aud.stage}
                                </span>
                                <span>
                                  {readiness.closedCount}/{readiness.total}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {isCapped && (
            <button
              type="button"
              onClick={() => {
                onSelectSection('clients');
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <span>
                {sidebarSearch.trim()
                  ? `Showing ${visibleClients.length} of ${totalMatchingClients} matches`
                  : `View all ${clients.length} clients`}
              </span>
              <ArrowRight className="h-3 w-3 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Minimal Footer Profile & Backup Utilities */}
      <div className="border-t border-slate-100 px-3 py-3 space-y-2 shrink-0">
        <div className="px-1.5 min-w-0">
          <div className="text-xs font-semibold text-slate-900 truncate">
            {activeAudit?.leadAuditor || 'Ankit Srivastva, OSCP'}
          </div>
          <div className="text-[11px] text-slate-400 truncate font-mono">
            {branding.certInEmpanelledId}
          </div>
        </div>

        <div className="flex items-center justify-between gap-1 pt-0.5">
          <button
            type="button"
            onClick={onExportJson}
            title="Export JSON Backup"
            className="flex-1 flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <Download className="h-3 w-3" />
            Backup
          </button>
          <label
            title="Restore JSON Backup"
            className="flex-1 flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Upload className="h-3 w-3" />
            <span>Restore</span>
            <input
              type="file"
              accept=".json"
              onChange={onImportJson}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={onResetSeedData}
            title="Reset Sample Workspace"
            className="flex items-center justify-center rounded-md px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Primary Sidebar Navigation"
        className={`hidden lg:block shrink-0 no-print ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">
          {collapsed ? collapsedSidebarContent : expandedSidebarContent}
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 flex h-full w-64 shadow-xl">
            {expandedSidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

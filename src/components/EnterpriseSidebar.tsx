import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShieldAlert,
  FolderUp,
  RefreshCw,
  Server,
  CheckSquare,
  FileText,
  BookOpen,
  Sliders,
  Building2,
  ChevronDown,
  ChevronRight,
  Plus,
  Download,
  Upload,
  RotateCcw,
  Search,
  ExternalLink,
  Award,
  X,
  UserCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Command,
} from 'lucide-react';
import {
  ClientOrganization,
  Audit,
  BrandingSettings,
} from '../types/vapt';
import { computeClosureReadiness } from '../utils/cvss';

export type MainSection = 'portfolio' | 'audit' | 'library' | 'branding';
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
  mainSection: MainSection;
  auditTab: AuditTab;
  libraryCount: number;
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

export const EnterpriseSidebar: React.FC<EnterpriseSidebarProps> = ({
  clients,
  audits,
  branding,
  activeAudit,
  mainSection,
  auditTab,
  libraryCount,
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
      for (const c of clients) init[c.id] = true;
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

  const activeAuditReadiness = activeAudit
    ? computeClosureReadiness(
        activeAudit.findings,
        activeAudit.riskAcceptedOverride
      )
    : null;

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
          label: 'Findings & AI Writeup',
          icon: ShieldAlert,
          counter: activeAudit.findings.length,
        },
        {
          id: 'importer',
          label: 'PoC Folder & ZIP Importer',
          icon: FolderUp,
        },
        {
          id: 'retesting',
          label: 'Stage 2 Retesting Loop',
          icon: RefreshCw,
          counter:
            pendingRetestCount > 0
              ? `${pendingRetestCount} Req`
              : `Iter #${activeAudit.currentIteration}`,
          highlight: pendingRetestCount > 0,
        },
        {
          id: 'scope',
          label: 'Scope & Asset Inventory',
          icon: Server,
          counter: activeAudit.scopeAssets.length,
        },
        {
          id: 'compliance',
          label: 'Scoring & Compliance',
          icon: CheckSquare,
          counter: Object.values(activeAudit.complianceSettings).filter(Boolean)
            .length,
        },
        {
          id: 'deliverables',
          label: '3 Word & Excel Reports',
          icon: FileText,
          counter: activeAuditReadiness?.isReadyForClosure ? 'Ready' : undefined,
        },
      ]
    : [];

  const filteredClients = clients.filter((c) => {
    if (!sidebarSearch.trim()) return true;
    const q = sidebarSearch.toLowerCase();
    const clientMatch = c.name.toLowerCase().includes(q);
    const auditMatch = audits
      .filter((a) => a.clientId === c.id)
      .some((a) => a.title.toLowerCase().includes(q));
    return clientMatch || auditMatch;
  });

  // Compact Icon-Rail Desktop Sidebar (w-16)
  const collapsedSidebarContent = (
    <div className="flex h-full w-16 flex-col items-center bg-slate-900 text-slate-200 select-none border-r border-slate-800 py-3">
      {/* Brand Mark + Expand Rail Button */}
      <button
        type="button"
        onClick={() => onSelectSection('portfolio')}
        title="AegisVAPT Enterprise — Portfolio Command Center"
        aria-label="AegisVAPT Enterprise Home"
        className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-600 text-white font-display font-bold text-sm hover:bg-sky-500 transition-colors"
      >
        AV
      </button>

      <button
        type="button"
        onClick={onToggleCollapse}
        title="Expand Sidebar Navigation"
        aria-label="Expand sidebar navigation"
        className="mt-3 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
      >
        <PanelLeftOpen className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onOpenCommandPalette}
        title="Command Palette (Ctrl/Cmd + K)"
        aria-label="Open command palette"
        className="mt-1.5 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-sky-300 transition-colors"
      >
        <Search className="h-4 w-4" />
      </button>

      <div className="my-3 h-px w-8 bg-slate-800" />

      {/* Workspace Icons */}
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectSection('portfolio')}
          title="Portfolio Command Center"
          aria-label="Portfolio Command Center"
          className={`rounded-lg p-2.5 transition-colors ${
            mainSection === 'portfolio'
              ? 'bg-sky-600 text-white'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectSection('library')}
          title={`Vulnerability Knowledge Base (${libraryCount})`}
          aria-label="Vulnerability Knowledge Base"
          className={`rounded-lg p-2.5 transition-colors ${
            mainSection === 'library'
              ? 'bg-sky-600 text-white'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <BookOpen className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectSection('branding')}
          title="Report Branding & Signatory"
          aria-label="Report Branding & Signatory"
          className={`rounded-lg p-2.5 transition-colors ${
            mainSection === 'branding'
              ? 'bg-sky-600 text-white'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Sliders className="h-4 w-4" />
        </button>
      </div>

      {/* Active Audit Module Icons */}
      {activeAudit && (
        <>
          <div className="my-3 h-px w-8 bg-slate-800" />
          <div className="flex flex-col items-center gap-1.5 flex-1 overflow-y-auto">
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
                  title={`${item.label}${item.counter !== undefined ? ` (${item.counter})` : ''}`}
                  aria-label={item.label}
                  className={`relative rounded-lg p-2.5 transition-colors ${
                    isSelected
                      ? 'bg-slate-800 text-sky-400 ring-1 ring-sky-500/60'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Footer Quick Actions */}
      <div className="mt-auto flex flex-col items-center gap-1.5 pt-3 border-t border-slate-800 w-full">
        <button
          type="button"
          onClick={onOpenNewAuditModal.bind(null, undefined)}
          title="Create New VAPT Audit"
          aria-label="Create new VAPT audit"
          className="rounded-lg p-2 text-sky-400 hover:bg-slate-800 hover:text-sky-300"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onExportJson}
          title="Export JSON Workspace Backup"
          aria-label="Export JSON backup"
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <Download className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  // Full Expanded Enterprise Sidebar (w-72)
  const expandedSidebarContent = (
    <div className="flex h-full w-72 flex-col bg-slate-900 text-slate-200 select-none border-r border-slate-800">
      {/* 1. Brand Identity Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <button
          type="button"
          onClick={() => {
            onSelectSection('portfolio');
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left group min-w-0"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-600 text-white font-display font-bold text-sm shadow-xs group-hover:bg-sky-500 transition-colors shrink-0">
            AV
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold tracking-tight text-white truncate">
              AegisVAPT Enterprise
            </div>
            <div className="font-mono text-[11px] text-slate-400 truncate">
              {branding.certInEmpanelledId}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse Sidebar to Icon Rail"
            aria-label="Collapse sidebar navigation"
            className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>

          {mobileOpen && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Quick Command Palette Launcher + Sidebar Filter */}
      <div className="px-4 pt-3 pb-2 space-y-2">
        <button
          type="button"
          onClick={() => {
            onOpenCommandPalette();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300 hover:border-sky-500/60 hover:text-white transition-colors"
        >
          <span className="flex items-center gap-2 truncate">
            <Command className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            <span className="truncate">Command Palette...</span>
          </span>
          <span className="font-mono text-[10px] text-slate-400 shrink-0">
            Ctrl+K
          </span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="Filter clients or audits..."
            aria-label="Filter clients or audits in sidebar"
            className="w-full rounded-lg border border-slate-700/80 bg-slate-800/80 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Scrollable Navigation Body */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-6">
        {/* 3. Primary Command Navigation */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Platform Workspace
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectSection('portfolio');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              mainSection === 'portfolio'
                ? 'bg-sky-600 text-white font-semibold shadow-xs'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span className="truncate">Portfolio Command Center</span>
            </span>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                mainSection === 'portfolio' ? 'text-sky-100' : 'text-slate-400'
              }`}
            >
              {audits.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('library');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              mainSection === 'library'
                ? 'bg-sky-600 text-white font-semibold shadow-xs'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <BookOpen className="h-4 w-4 shrink-0" />
              <span className="truncate">Vulnerability Knowledge Base</span>
            </span>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                mainSection === 'library' ? 'text-sky-100' : 'text-slate-400'
              }`}
            >
              {libraryCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('branding');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              mainSection === 'branding'
                ? 'bg-sky-600 text-white font-semibold shadow-xs'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Sliders className="h-4 w-4 shrink-0" />
              <span className="truncate">Report Branding & Signatory</span>
            </span>
          </button>
        </div>

        {/* 4. Active Audit Contextual Workbench Menu */}
        {activeAudit && (
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 truncate">
                Active Engagement Modules
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {activeAudit.stage}
              </span>
            </div>

            <div className="mb-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <div className="text-xs font-semibold text-white truncate">
                {activeAudit.title}
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                <span className="truncate">{activeAudit.assessmentType}</span>
                <span className="text-emerald-400 font-semibold shrink-0">
                  {activeAuditReadiness?.closedCount}/{activeAuditReadiness?.total} Closed
                </span>
              </div>
            </div>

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
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-slate-800 text-white font-semibold ring-1 ring-sky-500/50'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isSelected ? 'text-sky-400' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.counter !== undefined && (
                    <span
                      className={`font-mono text-[11px] tabular-nums shrink-0 ${
                        item.highlight
                          ? 'text-amber-400 font-bold'
                          : isSelected
                          ? 'text-sky-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {item.counter}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* 5. Client -> Multi-Audit Portfolio Hierarchy Tree */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Client Portfolio ({clients.length})
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenNewClientModal}
                className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                +Client
              </button>
              <button
                type="button"
                onClick={() => onOpenNewAuditModal()}
                className="rounded bg-sky-600/20 border border-sky-500/30 px-1.5 py-0.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-600/30"
              >
                +Audit
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {filteredClients.map((client) => {
              const clientAudits = audits.filter((a) => {
                if (a.clientId !== client.id) return false;
                if (!sidebarSearch.trim()) return true;
                const q = sidebarSearch.toLowerCase();
                return (
                  client.name.toLowerCase().includes(q) ||
                  a.title.toLowerCase().includes(q)
                );
              });
              const isExpanded = expandedClients[client.id] ?? true;

              return (
                <div
                  key={client.id}
                  className="rounded-lg border border-slate-800/80 bg-slate-950/30 overflow-hidden"
                >
                  <div className="flex items-center justify-between px-2.5 py-2 bg-slate-800/40">
                    <button
                      type="button"
                      onClick={() => toggleClient(client.id)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-100 hover:text-white truncate flex-1 text-left"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      )}
                      <Building2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                      <span className="truncate">{client.name}</span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenClientPortal(client.id)}
                        title={`Preview ${client.name} Client Portal`}
                        aria-label={`Preview ${client.name} Client Portal`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-sky-300"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenNewAuditModal(client.id)}
                        title={`Add Audit to ${client.name}`}
                        aria-label={`Add Audit to ${client.name}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="p-1.5 space-y-1">
                      {clientAudits.map((aud) => {
                        const isSelected =
                          mainSection === 'audit' && aud.id === activeAudit?.id;
                        const readiness = computeClosureReadiness(
                          aud.findings,
                          aud.riskAcceptedOverride
                        );
                        return (
                          <button
                            key={aud.id}
                            type="button"
                            onClick={() => {
                              onSelectAudit(aud.id);
                              onCloseMobile();
                            }}
                            className={`w-full text-left rounded-md px-2.5 py-2 text-xs transition-colors ${
                              isSelected
                                ? 'bg-sky-600 text-white shadow-2xs'
                                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-semibold truncate">
                                {aud.title}
                              </span>
                              {readiness.isReadyForClosure && (
                                <Award
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    isSelected
                                      ? 'text-white'
                                      : 'text-emerald-400'
                                  }`}
                                />
                              )}
                            </div>
                            <div
                              className={`mt-0.5 flex items-center justify-between text-[11px] font-mono tabular-nums ${
                                isSelected ? 'text-sky-100' : 'text-slate-400'
                              }`}
                            >
                              <span>
                                {aud.stage === 'Stage 2'
                                  ? `Stage 2 · Iter #${aud.currentIteration}`
                                  : aud.stage}
                              </span>
                              <span>
                                {readiness.closedCount}/{readiness.total} Closed
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 6. Auditor Profile & State Backup Footer */}
      <div className="border-t border-slate-800 bg-slate-950/60 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-sky-400 shrink-0">
              <UserCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {activeAudit?.leadAuditor || 'Ankit Srivastva, OSCP'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Lead Offensive Security Auditor
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <button
            type="button"
            onClick={onExportJson}
            title="Export JSON Workspace Backup"
            className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
          >
            <Download className="h-3 w-3" />
            Backup
          </button>
          <label
            title="Import JSON Workspace Backup"
            className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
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
            title="Reset Pre-Loaded Seed Data"
            className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Permanent Sidebar (Collapsible w-72 <-> w-16) */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className={`hidden lg:block shrink-0 no-print ${
          collapsed ? 'w-16' : 'w-72'
        }`}
      >
        <div className="sticky top-0 h-screen">
          {collapsed ? collapsedSidebarContent : expandedSidebarContent}
        </div>
      </aside>

      {/* Mobile Drawer Overlay (always expanded inside drawer) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 flex h-full w-72">
            {expandedSidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  X,
  ShieldAlert,
  Building2,
  FolderKanban,
  BookOpen,
  Zap,
  CornerDownLeft,
} from 'lucide-react';
import {
  ClientOrganization,
  Audit,
  ReusableLibraryItem,
} from '../types/vapt';
import { MainSection, AuditTab } from './EnterpriseSidebar';

interface CommandPaletteModalProps {
  open: boolean;
  clients: ClientOrganization[];
  audits: Audit[];
  library: ReusableLibraryItem[];
  onClose: () => void;
  onSelectSection: (section: MainSection) => void;
  onSelectAudit: (auditId: string, tab?: AuditTab) => void;
  onSelectFinding: (auditId: string, findingId: string) => void;
  onOpenClientPortal: (clientId: string) => void;
  onOpenNewClient: () => void;
  onOpenNewAudit: () => void;
  onToggleSidebarCollapse: () => void;
  onInsertLibraryItem: (item: ReusableLibraryItem) => void;
}

interface PaletteItem {
  id: string;
  group: 'Findings' | 'Engagements' | 'Clients' | 'Knowledge Base' | 'Quick Actions';
  title: string;
  subtitle: string;
  meta?: string;
  onSelect: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  clients,
  audits,
  library,
  onClose,
  onSelectSection,
  onSelectAudit,
  onSelectFinding,
  onOpenClientPortal,
  onOpenNewClient,
  onOpenNewAudit,
  onToggleSidebarCollapse,
  onInsertLibraryItem,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const clientMap = new Map(clients.map((c) => [c.id, c]));
    const items: PaletteItem[] = [];

    // 1. Findings across all audits
    for (const audit of audits) {
      const client = clientMap.get(audit.clientId);
      for (const f of audit.findings) {
        items.push({
          id: `finding-${audit.id}-${f.id}`,
          group: 'Findings',
          title: `${f.findingCode} — ${f.title}`,
          subtitle: `${client?.name || 'Client'} · ${audit.title} · ${f.assetName}`,
          meta: `${f.severity.toUpperCase()} ${f.cvssScore.toFixed(1)} · ${f.currentStatus}`,
          onSelect: () => {
            onSelectFinding(audit.id, f.id);
            onClose();
          },
        });
      }
    }

    // 2. Audits
    for (const audit of audits) {
      const client = clientMap.get(audit.clientId);
      items.push({
        id: `audit-${audit.id}`,
        group: 'Engagements',
        title: audit.title,
        subtitle: `${client?.name || 'Client'} · ${audit.assessmentType}`,
        meta: `${audit.stage} · ${audit.findings.length} findings`,
        onSelect: () => {
          onSelectAudit(audit.id, 'findings');
          onClose();
        },
      });
    }

    // Precompute audit counts in O(A) so 100+ clients stay instant
    const auditCountByClient = new Map<string, number>();
    for (const audit of audits) {
      auditCountByClient.set(
        audit.clientId,
        (auditCountByClient.get(audit.clientId) || 0) + 1
      );
    }

    // 3. Clients
    for (const client of clients) {
      const count = auditCountByClient.get(client.id) || 0;
      items.push({
        id: `client-${client.id}`,
        group: 'Clients',
        title: client.name,
        subtitle: `${client.industry} · ${client.primaryContactName}`,
        meta: `${count} audit(s) · Open Portal`,
        onSelect: () => {
          onOpenClientPortal(client.id);
          onClose();
        },
      });
    }

    // 4. Library Templates
    for (const lib of library) {
      items.push({
        id: `lib-${lib.id}`,
        group: 'Knowledge Base',
        title: lib.title,
        subtitle: `${lib.category} · Insert template into active audit`,
        meta: `${lib.severity.toUpperCase()} ${lib.cvssScore.toFixed(1)}`,
        onSelect: () => {
          onInsertLibraryItem(lib);
          onClose();
        },
      });
    }

    // 5. Quick Actions
    items.push(
      {
        id: 'act-portfolio',
        group: 'Quick Actions',
        title: 'Go to Portfolio Overview',
        subtitle: 'Executive KPIs, burndown charts & paginated engagements table',
        onSelect: () => {
          onSelectSection('portfolio');
          onClose();
        },
      },
      {
        id: 'act-clients',
        group: 'Quick Actions',
        title: `Browse All Clients Directory (${clients.length})`,
        subtitle: 'Search, filter by industry/risk, pin favorites, and paginate clients',
        onSelect: () => {
          onSelectSection('clients');
          onClose();
        },
      },
      {
        id: 'act-new-audit',
        group: 'Quick Actions',
        title: 'Create New VAPT Engagement',
        subtitle: 'Start a Web, Mobile, Network, API, Cloud, or Source Code audit',
        onSelect: () => {
          onClose();
          onOpenNewAudit();
        },
      },
      {
        id: 'act-new-client',
        group: 'Quick Actions',
        title: 'Add New Client Organization',
        subtitle: 'Provision a new client workspace and shareable portal token',
        onSelect: () => {
          onClose();
          onOpenNewClient();
        },
      },
      {
        id: 'act-sidebar',
        group: 'Quick Actions',
        title: 'Toggle Compact Sidebar Rail',
        subtitle: 'Switch between expanded navigation and wide-canvas icon rail',
        onSelect: () => {
          onToggleSidebarCollapse();
          onClose();
        },
      },
      {
        id: 'act-library',
        group: 'Quick Actions',
        title: 'Open Vulnerability Knowledge Base',
        subtitle: 'Browse and author reusable finding writeups',
        onSelect: () => {
          onSelectSection('library');
          onClose();
        },
      },
      {
        id: 'act-templates',
        group: 'Quick Actions',
        title: 'Open Report Template Studio',
        subtitle: 'Customize report sections, boilerplate merge tokens, and live A4 preview',
        onSelect: () => {
          onSelectSection('templates');
          onClose();
        },
      },
      {
        id: 'act-branding',
        group: 'Quick Actions',
        title: 'Open Report Branding & Signatory Settings',
        subtitle: 'Configure firm name, CERT-In ID, classification, and signatory',
        onSelect: () => {
          onSelectSection('branding');
          onClose();
        },
      }
    );

    return items;
  }, [
    clients,
    audits,
    library,
    onClose,
    onSelectSection,
    onSelectAudit,
    onSelectFinding,
    onOpenClientPortal,
    onOpenNewClient,
    onOpenNewAudit,
    onToggleSidebarCollapse,
    onInsertLibraryItem,
  ]);

  const { filteredItems, totalMatches } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Compact curated defaults across categories even with 100+ clients
      const clientsGroup = allItems
        .filter((i) => i.group === 'Clients')
        .slice(0, 4);
      const engagements = allItems
        .filter((i) => i.group === 'Engagements')
        .slice(0, 5);
      const findings = allItems
        .filter((i) => i.group === 'Findings')
        .slice(0, 5);
      const actions = allItems
        .filter((i) => i.group === 'Quick Actions')
        .slice(0, 4);
      const combined = [...actions, ...clientsGroup, ...engagements, ...findings];
      return { filteredItems: combined, totalMatches: allItems.length };
    }

    const groupPriority: Record<PaletteItem['group'], number> = {
      Clients: 1,
      Engagements: 2,
      Findings: 3,
      'Knowledge Base': 4,
      'Quick Actions': 5,
    };

    const matches = allItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          (item.meta && item.meta.toLowerCase().includes(q)) ||
          item.group.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const aStarts = a.title.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.title.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return groupPriority[a.group] - groupPriority[b.group];
      });

    return {
      filteredItems: matches.slice(0, 20),
      totalMatches: matches.length,
    };
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredItems.length === 0 ? 0 : (prev + 1) % filteredItems.length
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredItems.length === 0
            ? 0
            : (prev - 1 + filteredItems.length) % filteredItems.length
        );
      } else if (e.key === 'Enter' && filteredItems[activeIndex]) {
        e.preventDefault();
        filteredItems[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, filteredItems, activeIndex, onClose]);

  if (!open) return null;

  const groupIcon = (group: PaletteItem['group']) => {
    switch (group) {
      case 'Findings':
        return <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" />;
      case 'Engagements':
        return <FolderKanban className="h-4 w-4 text-sky-600 shrink-0" />;
      case 'Clients':
        return <Building2 className="h-4 w-4 text-slate-600 shrink-0" />;
      case 'Knowledge Base':
        return <BookOpen className="h-4 w-4 text-emerald-600 shrink-0" />;
      default:
        return <Zap className="h-4 w-4 text-amber-600 shrink-0" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-16 sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to finding ID (e.g. VAPT-WEB-001), client, audit, template, or action..."
            aria-label="Command palette search"
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results List */}
        <div
          role="listbox"
          aria-label="Command palette results"
          className="max-h-[420px] overflow-y-auto divide-y divide-slate-100"
        >
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No matching clients, engagements, findings, or templates for "{query}".
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                    isActive ? 'bg-sky-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {groupIcon(item.group)}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {item.group} · {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.meta && (
                      <span className="hidden sm:inline font-mono text-[11px] text-slate-600 tabular-nums">
                        {item.meta}
                      </span>
                    )}
                    {isActive && (
                      <CornerDownLeft className="h-3.5 w-3.5 text-sky-600" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Keyboard Hints Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 font-mono">
          <span>↑/↓ Navigate · Enter Open · Esc Close</span>
          <span>
            {query.trim()
              ? `Showing ${filteredItems.length} of ${totalMatches} match(es)`
              : `${clients.length} clients · ${audits.length} audits`}
          </span>
        </div>
      </div>
    </div>
  );
};

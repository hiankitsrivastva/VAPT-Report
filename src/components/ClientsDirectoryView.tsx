import React, { useMemo, useState, useEffect } from 'react';
import {
  Search,
  Star,
  ExternalLink,
  Plus,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { Audit, BrandingSettings, ClientOrganization } from '../types/vapt';
import {
  buildClientSummaries,
  ClientSortKey,
  ClientStatusFilter,
  filterAndSortClients,
  getUniqueIndustries,
  paginateItems,
} from '../utils/portfolioScale';
import { computeClosureReadiness } from '../utils/cvss';
import { SEVERITY_TEXT_CLASS } from '../utils/severityColors';
import {
  generateExcelTrackerXlsx,
  generateWordReportDocx,
} from '../utils/reportExporter';
import { AuditTab } from './EnterpriseSidebar';
import { LogoUploadControl } from './LogoUploadControl';

interface ClientsDirectoryViewProps {
  clients: ClientOrganization[];
  audits: Audit[];
  branding: BrandingSettings;
  pinnedClientIds: string[];
  onTogglePinClient: (clientId: string) => void;
  onSelectAudit: (auditId: string, tab?: AuditTab) => void;
  onOpenClientPortal: (clientId: string) => void;
  onOpenNewClientModal: () => void;
  onOpenNewAuditModal: (clientId?: string) => void;
  onUpdateClientLogo?: (clientId: string, logoDataUrl: string | undefined) => void;
}

export const ClientsDirectoryView: React.FC<ClientsDirectoryViewProps> = ({
  clients,
  audits,
  branding,
  pinnedClientIds,
  onTogglePinClient,
  onSelectAudit,
  onOpenClientPortal,
  onOpenNewClientModal,
  onOpenNewAuditModal,
  onUpdateClientLogo,
}) => {
  const [query, setQuery] = useState('');
  const [industry, setIndustry] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<ClientStatusFilter>('all');
  const [sortBy, setSortBy] = useState<ClientSortKey>('open_crit_high_desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  const industries = useMemo(() => getUniqueIndustries(clients), [clients]);

  const summaries = useMemo(
    () => buildClientSummaries(clients, audits, pinnedClientIds),
    [clients, audits, pinnedClientIds]
  );

  const filtered = useMemo(
    () =>
      filterAndSortClients(summaries, {
        query,
        industry,
        status: statusFilter,
        sortBy,
      }),
    [summaries, query, industry, statusFilter, sortBy]
  );

  useEffect(() => {
    setPage(1);
  }, [query, industry, statusFilter, sortBy, pageSize]);

  const pagination = useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  const selectedClient = useMemo(
    () =>
      selectedClientId
        ? clients.find((c) => c.id === selectedClientId) || null
        : null,
    [selectedClientId, clients]
  );

  const selectedClientAudits = useMemo(
    () =>
      selectedClient
        ? audits.filter((a) => a.clientId === selectedClient.id)
        : [],
    [selectedClient, audits]
  );

  const statusTabs: { id: ClientStatusFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'pinned', label: `Pinned (${pinnedClientIds.length})` },
    { id: 'retest_pending', label: 'Retest Requested' },
    { id: 'open_crit_high', label: 'Open Crit/High' },
    { id: 'closure_ready', label: 'All Closed' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Clients
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            <span className="font-mono tabular-nums">{clients.length}</span>{' '}
            organizations ·{' '}
            <span className="font-mono tabular-nums">{audits.length}</span>{' '}
            total engagements
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewClientModal}
            className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            New Client
          </button>
          <button
            type="button"
            onClick={() => onOpenNewAuditModal()}
            className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            New Engagement
          </button>
        </div>
      </div>

      {/* Filter & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search client, contact, email, or audit..."
              aria-label="Search clients directory"
              className="rounded-md border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 w-72"
            />
          </div>

          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            aria-label="Filter by industry"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Industries</option>
            {industries.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ClientSortKey)}
            aria-label="Sort clients"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="open_crit_high_desc">Sort: Highest Risk</option>
            <option value="name_asc">Sort: Name A–Z</option>
            <option value="audits_desc">Sort: Most Audits</option>
            <option value="closure_asc">Sort: Lowest Closure %</option>
            <option value="closure_desc">Sort: Highest Closure %</option>
          </select>
        </div>

        <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 overflow-x-auto max-w-full">
          {statusTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Table + Optional Selected Client Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            selectedClient ? 'xl:col-span-8' : 'xl:col-span-12'
          } rounded-lg border border-slate-200 bg-white overflow-hidden`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pl-4 pr-2 w-9" aria-label="Pin client" />
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Organization</th>
                  {!selectedClient && (
                    <th className="py-2.5 px-3 font-medium whitespace-nowrap">Contact</th>
                  )}
                  <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">Audits</th>
                  <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
                    Open C / H
                  </th>
                  <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">Closure</th>
                  <th className="py-2.5 pl-3 pr-4 text-right font-medium whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {pagination.pageItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={selectedClient ? 6 : 7}
                      className="py-12 px-4 text-center text-xs text-slate-500"
                    >
                      No clients match your current filters.
                    </td>
                  </tr>
                ) : (
                  pagination.pageItems.map((s) => {
                    const isSelected = selectedClientId === s.client.id;
                    return (
                      <tr
                        key={s.client.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2">
                          <button
                            type="button"
                            onClick={() => onTogglePinClient(s.client.id)}
                            title={
                              s.pinned
                                ? 'Unpin client from sidebar'
                                : 'Pin client to sidebar'
                            }
                            aria-label={`${
                              s.pinned ? 'Unpin' : 'Pin'
                            } ${s.client.name}`}
                            className="p-1 text-slate-300 hover:text-orange-500 transition-colors"
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                s.pinned
                                  ? 'fill-orange-500 text-orange-500'
                                  : ''
                              }`}
                            />
                          </button>
                        </td>
                        <td className="py-2.5 px-3 min-w-[180px]">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedClientId(
                                isSelected ? null : s.client.id
                              )
                            }
                            className="text-left group"
                          >
                            <div className="font-medium text-slate-900 group-hover:underline">
                              {s.client.name}
                              {s.pendingRetestCount > 0 && (
                                <span className="ml-2 text-[11px] font-medium text-blue-600 whitespace-nowrap">
                                  · {s.pendingRetestCount} retest req
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate max-w-[260px]">
                              {s.client.industry} · {s.client.headquarters}
                            </div>
                          </button>
                        </td>
                        {!selectedClient && (
                          <td className="py-2.5 px-3 text-xs">
                            <div className="text-slate-700 truncate max-w-[180px]">
                              {s.client.primaryContactName}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                              {s.client.primaryContactEmail}
                            </div>
                          </td>
                        )}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {s.totalAudits}
                          <span className="text-slate-400 ml-1">
                            ({s.stage1Count}·{s.stage2Count}·{s.closedAuditsCount})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              s.openCriticalCount > 0
                                ? SEVERITY_TEXT_CLASS.Critical
                                : 'text-slate-300'
                            }`}
                          >
                            {s.openCriticalCount}C
                          </span>{' '}
                          <span className="text-slate-200">/</span>{' '}
                          <span
                            className={`font-semibold ${
                              s.openHighCount > 0
                                ? SEVERITY_TEXT_CLASS.High
                                : 'text-slate-300'
                            }`}
                          >
                            {s.openHighCount}H
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <div className="hidden sm:block w-14 h-1 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full bg-green-700"
                                style={{ width: `${s.closurePct}%` }}
                              />
                            </div>
                            <span>{s.closurePct}%</span>
                          </div>
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedClientId(
                                  isSelected ? null : s.client.id
                                )
                              }
                              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                isSelected
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {isSelected ? 'Viewing' : 'Audits'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenClientPortal(s.client.id)}
                              title="Open Client Portal"
                              aria-label={`Open ${s.client.name} Portal`}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenNewAuditModal(s.client.id)}
                              title="Add Engagement"
                              aria-label={`Add engagement to ${s.client.name}`}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <div className="flex items-center gap-3 font-mono tabular-nums">
              <span>
                {pagination.startIndex}–{pagination.endIndex} of{' '}
                {pagination.total}
              </span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                aria-label="Clients per page"
                className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 font-mono tabular-nums">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-2">
                Page {pagination.page} / {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(pagination.totalPages, p + 1))
                }
                aria-label="Next page"
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Side Inspection Panel for Selected Client */}
        {selectedClient && (
          <div className="xl:col-span-4 rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  {selectedClient.name}
                </h2>
                <div className="text-xs text-slate-500 mt-0.5 truncate">
                  {selectedClient.industry} · {selectedClient.headquarters}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 truncate">
                  {selectedClient.primaryContactName} · {selectedClient.primaryContactEmail}
                </div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                  /portal/{selectedClient.portalToken} · PIN{' '}
                  {selectedClient.portalPin || 'None'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClientId(null)}
                aria-label="Close client detail panel"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {onUpdateClientLogo && (
              <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50">
                <LogoUploadControl
                  label="Client Report Logo"
                  fallbackText={selectedClient.name}
                  logoDataUrl={selectedClient.logoDataUrl}
                  compact
                  onChange={(url) => onUpdateClientLogo(selectedClient.id, url)}
                />
              </div>
            )}

            <div className="px-5 py-3 border-b border-slate-100 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenNewAuditModal(selectedClient.id)}
                className="flex-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                + New Engagement
              </button>
              <button
                type="button"
                onClick={() => onOpenClientPortal(selectedClient.id)}
                className="flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Portal
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {selectedClientAudits.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No engagements yet for this client.
                </div>
              ) : (
                selectedClientAudits.map((aud) => {
                  const readiness = computeClosureReadiness(
                    aud.findings,
                    aud.riskAcceptedOverride
                  );
                  return (
                    <div key={aud.id} className="p-4 space-y-2.5">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectAudit(aud.id, 'findings')}
                          className="text-left text-xs font-semibold text-slate-900 hover:underline"
                        >
                          {aud.title}
                        </button>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {aud.assessmentType} ·{' '}
                          {aud.stage === 'Stage 2'
                            ? `Stage 2 #${aud.currentIteration}`
                            : aud.stage}{' '}
                          · {readiness.closedCount}/{readiness.total} closed
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectAudit(aud.id, 'findings')}
                          className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectAudit(aud.id, 'retesting')}
                          className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Retest
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            generateWordReportDocx(
                              aud,
                              selectedClient,
                              branding,
                              readiness.isReadyForClosure ? 'closure' : 'formal'
                            )
                          }
                          className="rounded-md px-2 py-1 text-[11px] font-mono text-slate-500 hover:bg-slate-100"
                        >
                          .docx
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            generateExcelTrackerXlsx(
                              aud,
                              selectedClient,
                              branding
                            )
                          }
                          className="rounded-md px-2 py-1 text-[11px] font-mono text-slate-500 hover:bg-slate-100"
                        >
                          .xlsx
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

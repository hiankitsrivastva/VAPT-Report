import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  Audit,
  ClientOrganization,
  Finding,
  ReusableLibraryItem,
} from '../types/vapt';
import { SEVERITY_BADGE_CLASS } from '../utils/severityColors';
import { partitionLibraryDuplicates } from '../utils/libraryDuplicate';

export interface BatchInsertResult {
  inserted: Finding[];
  skippedCount: number;
}

interface InsertedSummary {
  clientId: string;
  clientName: string;
  auditId: string;
  auditTitle: string;
  firstFindingId: string;
  firstFindingCode: string;
  firstTitle: string;
  addedCount: number;
  skippedCount: number;
  host: string;
}

interface AddLibraryToReportModalProps {
  items: ReusableLibraryItem[];
  clients: ClientOrganization[];
  audits: Audit[];
  defaultClientId: string;
  defaultAuditId: string;
  onClose: () => void;
  onConfirmInsert: (
    items: ReusableLibraryItem[],
    targetClientId: string,
    targetAuditId: string,
    targetHost: string,
    skipDuplicates: boolean
  ) => BatchInsertResult;
  onOpenFinding: (clientId: string, auditId: string, findingId: string) => void;
  onAddNewVulnToReport: (clientId: string, auditId: string) => void;
}

export const AddLibraryToReportModal: React.FC<AddLibraryToReportModalProps> = ({
  items,
  clients,
  audits,
  defaultClientId,
  defaultAuditId,
  onClose,
  onConfirmInsert,
  onOpenFinding,
  onAddNewVulnToReport,
}) => {
  const isOpen = items.length > 0;
  const [step, setStep] = useState<'pick' | 'confirm'>('pick');
  const [clientQuery, setClientQuery] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedAuditId, setSelectedAuditId] = useState('');
  const [selectedScopeHost, setSelectedScopeHost] = useState('');
  const [customHost, setCustomHost] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [insertedSummary, setInsertedSummary] =
    useState<InsertedSummary | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const auditCountByClient = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of audits) {
      map.set(a.clientId, (map.get(a.clientId) || 0) + 1);
    }
    return map;
  }, [audits]);

  const auditsForSelectedClient = useMemo(
    () => audits.filter((a) => a.clientId === selectedClientId),
    [audits, selectedClientId]
  );

  const selectedAudit = useMemo(
    () =>
      auditsForSelectedClient.find((a) => a.id === selectedAuditId) ||
      auditsForSelectedClient[0] ||
      null,
    [auditsForSelectedClient, selectedAuditId]
  );

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const duplicateCheck = useMemo(() => {
    if (!selectedAudit) {
      return {
        existingKeys: new Set<string>(),
        duplicateIds: new Set<string>(),
        uniqueItems: items,
        duplicateItems: [] as ReusableLibraryItem[],
      };
    }
    return partitionLibraryDuplicates(items, selectedAudit.findings);
  }, [items, selectedAudit]);

  const countToInsert = skipDuplicates
    ? duplicateCheck.uniqueItems.length
    : items.length;

  const filteredClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    const matches = q
      ? clients.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.industry.toLowerCase().includes(q) ||
            c.primaryContactName.toLowerCase().includes(q)
        )
      : clients;
    return matches.slice(0, 60);
  }, [clients, clientQuery]);

  const totalMatchingClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return clients.length;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.primaryContactName.toLowerCase().includes(q)
    ).length;
  }, [clients, clientQuery]);

  // Reset modal state whenever opened
  const openKey = items.map((i) => i.id).join('|');
  useEffect(() => {
    if (!isOpen) return;
    setStep('pick');
    setInsertedSummary(null);
    setClientQuery('');
    setCustomHost('');
    setSkipDuplicates(true);

    const fallbackClientId = clients.some((c) => c.id === defaultClientId)
      ? defaultClientId
      : clients[0]?.id || '';
    setSelectedClientId(fallbackClientId);

    const clientAudits = audits.filter((a) => a.clientId === fallbackClientId);
    const initialAudit =
      clientAudits.find((a) => a.id === defaultAuditId) || clientAudits[0];
    setSelectedAuditId(initialAudit?.id || '');
    setSelectedScopeHost(initialAudit?.scopeAssets[0]?.identifier || '');

    const t = window.setTimeout(() => searchInputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, openKey]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleChooseClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const nextAudits = audits.filter((a) => a.clientId === clientId);
    const nextAudit = nextAudits[0];
    setSelectedAuditId(nextAudit?.id || '');
    setSelectedScopeHost(nextAudit?.scopeAssets[0]?.identifier || '');
    setCustomHost('');
  };

  const handleChooseAudit = (auditId: string) => {
    setSelectedAuditId(auditId);
    const found = auditsForSelectedClient.find((a) => a.id === auditId);
    setSelectedScopeHost(found?.scopeAssets[0]?.identifier || '');
    setCustomHost('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !selectedAudit || countToInsert === 0) return;
    const resolvedHost =
      customHost.trim() || selectedScopeHost.trim() || 'target.application.local';
    const result = onConfirmInsert(
      items,
      selectedClient.id,
      selectedAudit.id,
      resolvedHost,
      skipDuplicates
    );
    if (result.inserted.length === 0) return;

    setInsertedSummary({
      clientId: selectedClient.id,
      clientName: selectedClient.name,
      auditId: selectedAudit.id,
      auditTitle: selectedAudit.title,
      firstFindingId: result.inserted[0].id,
      firstFindingCode: result.inserted[0].findingCode,
      firstTitle: result.inserted[0].title,
      addedCount: result.inserted.length,
      skippedCount: result.skippedCount,
      host: resolvedHost,
    });
    setStep('confirm');
  };

  const duplicateCount = duplicateCheck.duplicateItems.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-library-to-report-title"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {step === 'pick' ? (
          <form onSubmit={handleSubmit}>
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="min-w-0">
                <h2
                  id="add-library-to-report-title"
                  className="text-sm font-bold text-slate-900"
                >
                  {items.length === 1
                    ? 'Add Vulnerability to Report'
                    : `Add ${items.length} Vulnerabilities to Report`}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Choose the client organization, report, and optional target host.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Queued Templates Summary */}
              {items.length === 1 ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                    <span>{items[0].category}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-mono font-bold tabular-nums ${
                        SEVERITY_BADGE_CLASS[items[0].severity]
                      }`}
                    >
                      {items[0].severity.toUpperCase()}{' '}
                      {items[0].cvssScore.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900">
                    {items[0].title}
                  </div>
                  {duplicateCheck.duplicateIds.has(items[0].id) ? (
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-700 pt-0.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>Already exists in the selected report</span>
                    </div>
                  ) : (
                    (items[0].compliance.owasp || items[0].compliance.cweId) && (
                      <div className="text-[11px] font-mono text-slate-500">
                        {[items[0].compliance.owasp, items[0].compliance.cweId]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 divide-y divide-slate-200 max-h-36 overflow-y-auto">
                  {items.map((it) => {
                    const isDup = duplicateCheck.duplicateIds.has(it.id);
                    return (
                      <div
                        key={it.id}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {it.title}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {it.category}
                            <span aria-hidden="true" className="mx-1.5">
                              ·
                            </span>
                            {it.severity} {it.cvssScore.toFixed(1)}
                            {isDup && (
                              <>
                                <span aria-hidden="true" className="mx-1.5">
                                  ·
                                </span>
                                <span className="font-medium text-amber-700">
                                  Already in report
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Client Selector (searchable for 100+ clients) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="library-target-client-search"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Client Organization
                  </label>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {totalMatchingClients} of {clients.length}
                  </span>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    id="library-target-client-search"
                    type="text"
                    value={clientQuery}
                    onChange={(e) => setClientQuery(e.target.value)}
                    placeholder="Search client by name or industry..."
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  {filteredClients.length > 0 ? (
                    filteredClients.map((client) => {
                      const isSelected = client.id === selectedClientId;
                      const count = auditCountByClient.get(client.id) || 0;
                      return (
                        <button
                          key={client.id}
                          type="button"
                          onClick={() => handleChooseClient(client.id)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-slate-100 text-slate-900'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate">
                              {client.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate tabular-nums">
                              {client.industry} · {count}{' '}
                              {count === 1 ? 'report' : 'reports'}
                            </div>
                          </div>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-slate-900 shrink-0" />
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      No clients match "{clientQuery}".
                    </div>
                  )}
                </div>
              </div>

              {/* Report Selector */}
              <div className="space-y-1">
                <label
                  htmlFor="library-target-audit-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Report / Engagement
                </label>
                {auditsForSelectedClient.length > 0 ? (
                  <select
                    id="library-target-audit-select"
                    value={selectedAudit?.id || ''}
                    onChange={(e) => handleChooseAudit(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                  >
                    {auditsForSelectedClient.map((aud) => (
                      <option key={aud.id} value={aud.id}>
                        {aud.title} — {aud.stage} ({aud.findings.length}{' '}
                        {aud.findings.length === 1 ? 'finding' : 'findings'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    {selectedClient
                      ? `${selectedClient.name} has no reports yet. Create a report first or select another client.`
                      : 'Select a client organization to choose a report.'}
                  </div>
                )}
              </div>

              {/* Live Duplicate Check Toggle */}
              {selectedAudit && duplicateCount > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    <span className="tabular-nums">
                      {duplicateCount}{' '}
                      {duplicateCount === 1
                        ? 'template already exists'
                        : 'templates already exist'}{' '}
                      in "{selectedAudit.title}"
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="rounded border-amber-400 text-slate-900"
                    />
                    <span>
                      Skip duplicates{' '}
                      <span className="text-amber-700">(recommended)</span>
                    </span>
                  </label>
                </div>
              )}

              {/* Optional Target Host */}
              {selectedAudit && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="library-target-host-select"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Target Asset / Host{' '}
                    <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  {selectedAudit.scopeAssets.length > 0 && (
                    <select
                      id="library-target-host-select"
                      value={selectedScopeHost}
                      onChange={(e) => setSelectedScopeHost(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                    >
                      {selectedAudit.scopeAssets.map((asset) => (
                        <option key={asset.id} value={asset.identifier}>
                          {asset.identifier} ({asset.assetType})
                        </option>
                      ))}
                      <option value="">Use custom host below</option>
                    </select>
                  )}
                  <input
                    type="text"
                    value={customHost}
                    onChange={(e) => setCustomHost(e.target.value)}
                    placeholder={
                      selectedAudit.scopeAssets.length > 0
                        ? 'Or enter a custom host, IP, or endpoint URL...'
                        : 'e.g. api.example.com or 10.24.0.10'
                    }
                    aria-label="Custom target host or URL"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedClient || !selectedAudit || countToInsert === 0}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 whitespace-nowrap tabular-nums"
              >
                {countToInsert === 0
                  ? 'All Selected Are Duplicates'
                  : countToInsert === 1
                  ? 'Add Vulnerability to Report'
                  : `Add ${countToInsert} Vulnerabilities to Report`}
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h2
                    id="add-library-to-report-title"
                    className="text-sm font-bold text-slate-900"
                  >
                    {insertedSummary && insertedSummary.addedCount > 1
                      ? `${insertedSummary.addedCount} Vulnerabilities Added`
                      : 'Vulnerability Added to Report'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                    {insertedSummary && insertedSummary.skippedCount > 0
                      ? `Skipped ${insertedSummary.skippedCount} duplicate${
                          insertedSummary.skippedCount === 1 ? '' : 's'
                        } already in this report. What would you like to do next?`
                      : 'What would you like to do next?'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {insertedSummary && (
              <div className="p-6 space-y-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 tabular-nums">
                    <span>
                      {insertedSummary.addedCount === 1
                        ? insertedSummary.firstFindingCode
                        : `${insertedSummary.addedCount} findings starting at ${insertedSummary.firstFindingCode}`}
                    </span>
                    <span className="truncate max-w-[220px]">
                      {insertedSummary.host}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900">
                    {insertedSummary.addedCount === 1
                      ? insertedSummary.firstTitle
                      : `${insertedSummary.firstTitle} + ${
                          insertedSummary.addedCount - 1
                        } more`}
                  </div>
                  <div className="text-xs text-slate-600">
                    {insertedSummary.clientName}
                    <span aria-hidden="true" className="mx-1.5 text-slate-400">
                      ·
                    </span>
                    {insertedSummary.auditTitle}
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenFinding(
                        insertedSummary.clientId,
                        insertedSummary.auditId,
                        insertedSummary.firstFindingId
                      );
                      onClose();
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                  >
                    <span>
                      {insertedSummary.addedCount === 1
                        ? 'Open Finding in Report'
                        : 'Open First Added Finding'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                    <span>Add More from Knowledge Base</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onAddNewVulnToReport(
                        insertedSummary.clientId,
                        insertedSummary.auditId
                      );
                      onClose();
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5 text-slate-500" />
                    <span>Add New Vulnerability to This Report</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, Printer, X } from 'lucide-react';
import {
  Audit,
  BrandingSettings,
  ClientOrganization,
  Finding,
  ReportTemplate,
  SeverityLevel,
} from '../types/vapt';
import {
  computeClosureReadiness,
  getContextualOwaspLabel,
} from '../utils/cvss';
import {
  CVSS_RISK_RATING_ROWS,
  ReportPageDescriptor,
  buildPaginatedReportPlan,
} from '../utils/reportPagination';
import {
  buildTemplateTokenMap,
  resolveTemplateTokens,
} from '../utils/reportTemplates';
import {
  SEVERITY_BADGE_CLASS,
  SEVERITY_HEX,
  SEVERITY_TEXT_CLASS,
} from '../utils/severityColors';

interface PaginatedA4ReportProps {
  template: ReportTemplate;
  audit?: Audit | null;
  client?: ClientOrganization | null;
  branding: BrandingSettings;
  onTriggerPrintReady?: (printFn: () => void) => void;
  showToolbar?: boolean;
}

const SEVERITY_ORDER: SeverityLevel[] = [
  'Critical',
  'High',
  'Medium',
  'Low',
  'Info',
];

function BrandLogoLockup({
  branding,
  client,
  size = 'header',
}: {
  branding: BrandingSettings;
  client?: ClientOrganization | null;
  size?: 'cover' | 'header';
}) {
  const isCover = size === 'cover';
  const imgMax = isCover ? 'max-h-11 max-w-[160px]' : 'max-h-6 max-w-[110px]';

  return (
    <div className="flex items-center justify-between gap-4 w-full">
      {/* Left: Audit Firm Logo */}
      <div className="flex items-center gap-2.5 min-w-0">
        {branding.logoDataUrl ? (
          <img
            src={branding.logoDataUrl}
            alt={branding.auditFirmName}
            referrerPolicy="no-referrer"
            className={`${imgMax} object-contain shrink-0`}
          />
        ) : (
          <div
            className={`${
              isCover ? 'h-9 w-9 text-xs' : 'h-6 w-6 text-[10px]'
            } flex items-center justify-center rounded-sm bg-slate-900 text-white font-display font-bold shrink-0`}
          >
            {branding.logoText || 'AV'}
          </div>
        )}
        <div className="min-w-0">
          <div
            className={`font-display font-semibold text-slate-900 truncate ${
              isCover ? 'text-sm' : 'text-[11px]'
            }`}
          >
            {branding.auditFirmName}
          </div>
          {isCover && (
            <div className="text-[10px] font-mono text-slate-500 truncate">
              {branding.certInEmpanelledId}
            </div>
          )}
        </div>
      </div>

      {/* Right: Client Logo */}
      {client && (
        <div className="flex items-center gap-2.5 min-w-0 justify-end text-right">
          <div className="min-w-0">
            <div
              className={`font-display font-semibold text-slate-800 truncate ${
                isCover ? 'text-sm' : 'text-[11px]'
              }`}
            >
              {client.name}
            </div>
            {isCover && (
              <div className="text-[10px] text-slate-500 truncate">
                {client.industry}
              </div>
            )}
          </div>
          {client.logoDataUrl ? (
            <img
              src={client.logoDataUrl}
              alt={client.name}
              referrerPolicy="no-referrer"
              className={`${imgMax} object-contain shrink-0`}
            />
          ) : (
            <div
              className={`${
                isCover ? 'h-9 w-9 text-xs' : 'h-6 w-6 text-[10px]'
              } flex items-center justify-center rounded-sm border border-slate-300 bg-slate-50 text-slate-700 font-display font-bold shrink-0`}
            >
              {client.name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() || '')
                .join('') || 'CL'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CvssMethodologyTable({ cvssVersion }: { cvssVersion: '3.1' | '4.0' }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[11px] font-semibold text-slate-900">
          CVSS v{cvssVersion} Risk-Rating Methodology
        </div>
        <span className="text-[10px] font-mono text-slate-500">
          Standardized Scoring & Remediation SLA
        </span>
      </div>
      <table className="w-full text-[10px] border-collapse border border-slate-200">
        <thead>
          <tr className="bg-slate-900 text-white text-left">
            <th className="px-2 py-1.5 font-medium w-20">Severity</th>
            <th className="px-2 py-1.5 font-medium w-24">Score Range</th>
            <th className="px-2 py-1.5 font-medium w-32">Target SLA</th>
            <th className="px-2 py-1.5 font-medium">Operational Definition</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {CVSS_RISK_RATING_ROWS.map((row) => (
            <tr key={row.severity}>
              <td className="px-2 py-1.5 whitespace-nowrap">
                <span
                  className="inline-block rounded-sm px-1.5 py-0.5 text-[9px] font-semibold text-white"
                  style={{ backgroundColor: `#${SEVERITY_HEX[row.severity]}` }}
                >
                  {row.severity}
                </span>
              </td>
              <td className="px-2 py-1.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                {row.scoreRange}
              </td>
              <td className="px-2 py-1.5 font-medium text-slate-700 whitespace-nowrap">
                {row.responseSla}
              </td>
              <td className="px-2 py-1.5 text-slate-600 leading-snug">
                {row.definition}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FindingDetailSheetBody({
  finding,
  chapterNumber,
  findingIndex,
  includePoCs,
  audit,
}: {
  finding: Finding;
  chapterNumber: number;
  findingIndex: number;
  includePoCs: boolean;
  audit?: Audit | null;
}) {
  const complianceTags: string[] = [];
  if (finding.compliance.owasp) complianceTags.push(finding.compliance.owasp);
  if (finding.compliance.cweId) complianceTags.push(finding.compliance.cweId);
  if (finding.compliance.pciDss) complianceTags.push(`PCI-DSS: ${finding.compliance.pciDss}`);
  if (finding.compliance.iso27001) complianceTags.push(`ISO 27001: ${finding.compliance.iso27001}`);
  if (finding.compliance.certInCategory) complianceTags.push(`CERT-In: ${finding.compliance.certInCategory}`);
  if (finding.compliance.nist80053) complianceTags.push(`NIST: ${finding.compliance.nist80053}`);
  if (finding.compliance.soc2) complianceTags.push(`SOC 2: ${finding.compliance.soc2}`);

  const affectedList =
    finding.affectedHosts && finding.affectedHosts.length > 0
      ? finding.affectedHosts
      : [{ ipOrUrl: finding.assetName, status: finding.currentStatus }];

  return (
    <div className="space-y-3.5 text-[11px] leading-relaxed">
      {/* Finding Title Row */}
      <div className="border-b border-slate-200 pb-2.5 space-y-1">
        <div className="flex items-center justify-between gap-3">
          <div className="font-mono text-[10px] text-slate-500 tabular-nums">
            Finding {chapterNumber}.{findingIndex + 1} · {finding.findingCode}
            {audit ? ` · ${audit.assessmentType}` : ''}
          </div>
          <span
            className={`rounded-sm px-2 py-0.5 text-[10px] font-semibold tabular-nums shrink-0 ${SEVERITY_BADGE_CLASS[finding.severity]}`}
          >
            {finding.severity} · {finding.cvssScore.toFixed(1)}
          </span>
        </div>
        <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
          {finding.title}
        </h3>
      </div>

      {/* Metadata Summary Grid */}
      <table className="w-full text-[10px] border-collapse border border-slate-200">
        <tbody className="divide-y divide-slate-200">
          <tr>
            <th className="bg-slate-50 px-2.5 py-1.5 text-left font-semibold text-slate-700 w-28">
              CVSS Vector
            </th>
            <td className="px-2.5 py-1.5 font-mono text-slate-700 break-all">
              CVSS v{finding.cvssVersion}: {finding.cvssScore.toFixed(1)} ({finding.cvssVector})
            </td>
          </tr>
          <tr>
            <th className="bg-slate-50 px-2.5 py-1.5 text-left font-semibold text-slate-700">
              Status
            </th>
            <td className="px-2.5 py-1.5 text-slate-700 tabular-nums">
              Stage 1: <strong>{finding.stage1Status}</strong> · Current:{' '}
              <strong>{finding.currentStatus}</strong>
              {finding.remediationOwner ? ` · Owner: ${finding.remediationOwner}` : ''}
            </td>
          </tr>
          <tr>
            <th className="bg-slate-50 px-2.5 py-1.5 text-left font-semibold text-slate-700">
              Affected Assets
            </th>
            <td className="px-2.5 py-1.5 font-mono text-slate-700">
              {affectedList
                .slice(0, 4)
                .map((h) => h.ipOrUrl)
                .join(', ')}
              {affectedList.length > 4 ? ` (+${affectedList.length - 4} more)` : ''}
            </td>
          </tr>
          {complianceTags.length > 0 && (
            <tr>
              <th className="bg-slate-50 px-2.5 py-1.5 text-left font-semibold text-slate-700">
                Compliance
              </th>
              <td className="px-2.5 py-1.5 text-slate-600">
                {complianceTags.join(' · ')}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Narrative Blocks */}
      <div className="space-y-2.5">
        <div>
          <h4 className="font-display text-[11px] font-semibold text-slate-900 mb-0.5">
            Technical Description
          </h4>
          <p className="text-[10.5px] text-slate-700 whitespace-pre-wrap leading-relaxed">
            {finding.description || 'Technical description pending.'}
          </p>
        </div>

        <div>
          <h4 className="font-display text-[11px] font-semibold text-slate-900 mb-0.5">
            Business Impact
          </h4>
          <p className="text-[10.5px] text-slate-700 whitespace-pre-wrap leading-relaxed">
            {finding.businessImpact || 'Impact analysis pending.'}
          </p>
        </div>

        <div>
          <h4 className="font-display text-[11px] font-semibold text-slate-900 mb-0.5">
            Steps to Reproduce
          </h4>
          <p className="text-[10px] font-mono text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200 rounded-sm px-2.5 py-2">
            {finding.stepsToReproduce || 'Reproduction steps pending.'}
          </p>
        </div>

        <div>
          <h4 className="font-display text-[11px] font-semibold text-slate-900 mb-0.5">
            Recommended Remediation
          </h4>
          <p className="text-[10.5px] text-slate-700 whitespace-pre-wrap leading-relaxed">
            {finding.remediation || 'Remediation guidance pending.'}
          </p>
        </div>
      </div>

      {/* Embedded Proof of Concept Screenshots */}
      {includePoCs && finding.pocs && finding.pocs.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <h4 className="font-display text-[11px] font-semibold text-slate-900">
            Proof of Concept Evidence ({finding.pocs.length})
          </h4>
          <div
            className={`grid gap-2.5 ${
              finding.pocs.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {finding.pocs.slice(0, 2).map((poc) => (
              <figure
                key={poc.id}
                className="border border-slate-200 rounded-sm bg-slate-50/70 p-1.5 space-y-1"
              >
                <img
                  src={poc.dataUrl}
                  alt={poc.caption}
                  referrerPolicy="no-referrer"
                  className={`w-full object-contain rounded-sm bg-slate-950/5 ${
                    finding.pocs.length > 1 ? 'max-h-[120px]' : 'max-h-[175px]'
                  }`}
                />
                <figcaption className="text-[9.5px] text-slate-500 truncate">
                  {poc.caption}
                </figcaption>
              </figure>
            ))}
          </div>
          {finding.pocs.length > 2 && (
            <div className="text-[9.5px] font-mono text-slate-400">
              +{finding.pocs.length - 2} additional screenshot(s) included in DOCX appendix.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const PaginatedA4Report: React.FC<PaginatedA4ReportProps> = ({
  template,
  audit,
  client,
  branding,
  onTriggerPrintReady,
  showToolbar = true,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const plan = useMemo(
    () => buildPaginatedReportPlan(template, audit),
    [template, audit]
  );

  const isDraftMode =
    template.includeDraftWatermark || template.category === 'Draft';
  const isClosureMode = template.category === 'Closure Certificate';

  const tokens = useMemo(() => {
    if (!audit || !client) return null;
    return buildTemplateTokenMap(audit, client, branding);
  }, [audit, client, branding]);

  const readiness = useMemo(
    () =>
      audit
        ? computeClosureReadiness(audit.findings, audit.riskAcceptedOverride)
        : null,
    [audit]
  );

  const severityCounts = useMemo(() => {
    const counts: Record<SeverityLevel, number> = {
      Critical: 0,
      High: 0,
      Medium: 0,
      Low: 0,
      Info: 0,
    };
    for (const f of audit?.findings || []) {
      counts[f.severity] = (counts[f.severity] || 0) + 1;
    }
    return counts;
  }, [audit]);

  const cvssVersion: '3.1' | '4.0' =
    audit?.findings.some((f) => f.cvssVersion === '4.0') ? '4.0' : '3.1';

  const handlePrint = () => {
    setIsPrinting(true);
    document.body.classList.add('a4-printing-active');
    const cleanup = () => {
      document.body.classList.remove('a4-printing-active');
      setIsPrinting(false);
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      // Fallback cleanup in case browser cancels afterprint silently
      window.setTimeout(cleanup, 1200);
    }, 150);
  };

  useEffect(() => {
    if (onTriggerPrintReady) {
      onTriggerPrintReady(handlePrint);
    }
  });

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const scrollToPageId = (pageId: string) => {
    const root = containerRef.current;
    if (!root) return;
    const target = root.querySelector(`[data-sheet-id="${pageId}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderSheet = (page: ReportPageDescriptor, interactive: boolean) => {
    const isCover = page.kind === 'cover';
    const docLabel = isDraftMode
      ? 'DRAFT — REVIEW ONLY'
      : branding.documentClassification;

    return (
      <article
        key={`${interactive ? 'view' : 'print'}-${page.id}`}
        data-sheet-id={interactive ? page.id : undefined}
        className="a4-sheet w-full max-w-[794px] min-h-[1040px] bg-white border border-slate-200 shadow-sm rounded-sm px-10 py-9 flex flex-col justify-between gap-5 text-slate-900"
      >
        {/* Running Header (non-cover pages) */}
        {!isCover && (
          <header className="pb-3 border-b border-slate-200 space-y-1.5 shrink-0">
            <BrandLogoLockup branding={branding} client={client} size="header" />
            <div className="flex items-center justify-between gap-3 text-[9.5px] font-mono text-slate-400">
              <span className="truncate">
                {audit?.title || template.name} · {audit?.reportVersion || 'v1.0'}
              </span>
              <span className="whitespace-nowrap shrink-0">{docLabel}</span>
            </div>
          </header>
        )}

        {/* Sheet Body */}
        <div className="flex-1 min-h-0 flex flex-col">
          {page.kind === 'cover' && (
            <div className="flex-1 flex flex-col justify-between py-2">
              <div className="space-y-8">
                {/* Dual Logo Cover Bar */}
                <div className="pb-6 border-b border-slate-200">
                  <BrandLogoLockup
                    branding={branding}
                    client={client}
                    size="cover"
                  />
                </div>

                {isDraftMode && (
                  <div className="rounded-sm bg-amber-50 border border-amber-200 px-4 py-2 text-center font-mono text-[11px] font-semibold text-amber-800">
                    WORKING DRAFT — UNFINALIZED REVIEW DOCUMENT
                  </div>
                )}

                {isClosureMode && (
                  <div className="rounded-sm bg-emerald-50 border border-emerald-200 px-4 py-2 text-center font-mono text-[11px] font-semibold text-emerald-800">
                    CONFIRMATORY VULNERABILITY CLOSURE & CLEARANCE REPORT
                  </div>
                )}

                {/* Title Hero */}
                <div className="pt-10 space-y-4">
                  <div className="text-xs font-mono text-slate-500">
                    {docLabel} · {template.category}
                  </div>
                  <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 leading-tight">
                    {template.name || 'Security Assessment Report'}
                  </h1>
                  <p className="text-sm text-slate-600 max-w-xl leading-relaxed">
                    {audit?.title || 'Vulnerability Assessment & Penetration Testing'}
                    {client ? ` prepared for ${client.name}` : ''}.
                  </p>
                </div>

                {/* Cover Metadata Table */}
                <div className="pt-8">
                  <table className="w-full text-xs border-collapse border-y border-slate-200">
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <th className="py-2.5 pr-4 text-left font-medium text-slate-500 w-44">
                          Client Organization
                        </th>
                        <td className="py-2.5 font-semibold text-slate-900">
                          {client?.name || 'Client Organization'}
                          {client?.headquarters ? ` · ${client.headquarters}` : ''}
                        </td>
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 text-left font-medium text-slate-500">
                          Assessment Type
                        </th>
                        <td className="py-2.5 text-slate-800">
                          {audit?.assessmentType || 'Web Application'}
                        </td>
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 text-left font-medium text-slate-500">
                          Report Version
                        </th>
                        <td className="py-2.5 font-mono tabular-nums text-slate-800">
                          {audit?.reportVersion || 'v1.0'} ·{' '}
                          {audit && audit.currentIteration > 0
                            ? `Retest Iteration #${audit.currentIteration}`
                            : 'Stage 1 Baseline'}
                        </td>
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 text-left font-medium text-slate-500">
                          Assessment Date
                        </th>
                        <td className="py-2.5 font-mono tabular-nums text-slate-800">
                          {audit?.startDate || new Date().toISOString().slice(0, 10)}
                        </td>
                      </tr>
                      <tr>
                        <th className="py-2.5 pr-4 text-left font-medium text-slate-500">
                          Total Findings
                        </th>
                        <td className="py-2.5 font-mono tabular-nums text-slate-800">
                          {audit?.findings.length || 0} finding(s) ·{' '}
                          {readiness?.percentage ?? 0}% verified closed
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Cover Bottom Signatory Summary */}
              <div className="pt-8 border-t border-slate-200 flex items-end justify-between gap-6 text-xs">
                <div className="space-y-0.5">
                  <div className="text-[10px] font-mono text-slate-400">
                    Prepared By
                  </div>
                  <div className="font-semibold text-slate-900">
                    {audit?.leadAuditor || branding.signatoryName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {branding.auditFirmName}
                  </div>
                </div>
                <div className="space-y-0.5 text-right">
                  <div className="text-[10px] font-mono text-slate-400">
                    Authorized Signatory
                  </div>
                  <div className="font-semibold text-slate-900">
                    {branding.signatoryName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {branding.signatoryTitle}
                  </div>
                </div>
              </div>
            </div>
          )}

          {page.kind === 'toc' && (
            <div className="space-y-6 pt-1">
              {page.includeDocControl && (
                <section className="space-y-2">
                  <h2 className="font-display text-sm font-bold text-slate-900 border-b border-slate-200 pb-1">
                    Document Control
                  </h2>
                  {page.section?.boilerplate && (
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {tokens
                        ? resolveTemplateTokens(page.section.boilerplate, tokens)
                        : page.section.boilerplate}
                    </p>
                  )}
                  <table className="w-full text-[10.5px] border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-900 text-white text-left">
                        <th className="px-2.5 py-1.5 font-medium">Version</th>
                        <th className="px-2.5 py-1.5 font-medium">Date</th>
                        <th className="px-2.5 py-1.5 font-medium">Lead Auditor</th>
                        <th className="px-2.5 py-1.5 font-medium">QA Reviewer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">
                          {audit?.reportVersion || 'v1.0'}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">
                          {audit?.startDate || new Date().toISOString().slice(0, 10)}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {audit?.leadAuditor || branding.signatoryName}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {audit?.reviewerName || branding.signatoryName}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </section>
              )}

              <section className="space-y-2.5">
                <div className="flex items-baseline justify-between border-b border-slate-200 pb-1">
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    Table of Contents
                  </h2>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {plan.totalPages} pages
                  </span>
                </div>

                <div className="space-y-1">
                  {plan.tocEntries.map((entry) => {
                    const rowContent = (
                      <>
                        <span
                          className={`truncate ${
                            entry.level === 1
                              ? 'font-semibold text-slate-900 text-[11.5px]'
                              : 'text-slate-600 text-[10.5px]'
                          }`}
                        >
                          {entry.code ? (
                            <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                              {entry.code}
                            </span>
                          ) : null}
                          {entry.label}
                          {entry.severity && (
                            <span
                              className={`ml-2 text-[9.5px] font-semibold ${SEVERITY_TEXT_CLASS[entry.severity]}`}
                            >
                              {entry.severity}
                            </span>
                          )}
                        </span>
                        <span className="flex-1 border-b border-dotted border-slate-300 mx-2 min-w-[20px] mb-1" />
                        <span className="font-mono text-[10.5px] text-slate-700 tabular-nums shrink-0">
                          {entry.pageNumber}
                        </span>
                      </>
                    );

                    return interactive ? (
                      <button
                        key={entry.id + entry.label}
                        type="button"
                        onClick={() => scrollToPageId(entry.id)}
                        className={`w-full flex items-end justify-between text-left rounded-sm px-1.5 py-1 hover:bg-slate-50 transition-colors ${
                          entry.level === 2 ? 'pl-5' : ''
                        }`}
                      >
                        {rowContent}
                      </button>
                    ) : (
                      <div
                        key={entry.id + entry.label}
                        className={`flex items-end justify-between px-1.5 py-0.5 ${
                          entry.level === 2 ? 'pl-5' : ''
                        }`}
                      >
                        {rowContent}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {page.kind === 'section' && page.section && (
            <div className="space-y-5 pt-1">
              <div className="border-b border-slate-200 pb-2">
                <h2 className="font-display text-lg font-bold text-slate-900 tabular-nums">
                  {page.chapterNumber}. {page.section.title}
                </h2>
              </div>

              <p className="text-[11.5px] text-slate-700 leading-relaxed whitespace-pre-wrap">
                {tokens
                  ? resolveTemplateTokens(page.section.boilerplate, tokens)
                  : page.section.boilerplate}
              </p>

              {/* Executive Summary metrics + severity bar */}
              {page.sectionId === 'exec-summary' && audit && readiness && (
                <div className="space-y-4 pt-1">
                  {audit.executiveSummaryText && (
                    <div className="rounded-sm border border-slate-200 bg-slate-50/60 px-4 py-3 text-[11px] text-slate-700 leading-relaxed">
                      {audit.executiveSummaryText}
                    </div>
                  )}

                  <div className="grid grid-cols-6 gap-2">
                    {SEVERITY_ORDER.map((sev) => (
                      <div
                        key={sev}
                        className="rounded-sm border border-slate-200 px-2 py-2.5 text-center"
                      >
                        <div
                          className={`text-[10px] font-semibold ${SEVERITY_TEXT_CLASS[sev]}`}
                        >
                          {sev}
                        </div>
                        <div className="font-mono text-base font-bold tabular-nums text-slate-900 mt-0.5">
                          {severityCounts[sev]}
                        </div>
                      </div>
                    ))}
                    <div className="rounded-sm border border-slate-200 bg-slate-50 px-2 py-2.5 text-center">
                      <div className="text-[10px] font-semibold text-slate-600">
                        Closed
                      </div>
                      <div className="font-mono text-base font-bold tabular-nums text-slate-900 mt-0.5">
                        {readiness.percentage}%
                      </div>
                    </div>
                  </div>

                  {/* Horizontal Severity Distribution */}
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-semibold text-slate-800">
                      Severity Distribution ({audit.findings.length} total)
                    </div>
                    <div className="space-y-1.5">
                      {SEVERITY_ORDER.map((sev) => {
                        const count = severityCounts[sev];
                        const pct =
                          audit.findings.length > 0
                            ? (count / audit.findings.length) * 100
                            : 0;
                        return (
                          <div
                            key={sev}
                            className="flex items-center gap-3 text-[10px]"
                          >
                            <span className="w-16 font-medium text-slate-700">
                              {sev}
                            </span>
                            <div className="flex-1 h-2.5 rounded-sm bg-slate-100 overflow-hidden">
                              <div
                                className="h-full"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: `#${SEVERITY_HEX[sev]}`,
                                }}
                              />
                            </div>
                            <span className="w-10 text-right font-mono tabular-nums text-slate-600">
                              {count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* CVSS Risk-Rating Methodology Table */}
              {page.includeCvssTable && (
                <div className="pt-2">
                  <CvssMethodologyTable cvssVersion={cvssVersion} />
                </div>
              )}

              {/* Scope Inventory Table */}
              {page.sectionId === 'scope' && audit && (
                <table className="w-full text-[10px] border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-900 text-white text-left">
                      <th className="px-2.5 py-1.5 font-medium">Asset / Identifier</th>
                      <th className="px-2.5 py-1.5 font-medium">Type</th>
                      <th className="px-2.5 py-1.5 font-medium">Environment</th>
                      <th className="px-2.5 py-1.5 font-medium">Criticality</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {audit.scopeAssets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-2.5 py-4 text-center text-slate-400"
                        >
                          No scope assets documented yet.
                        </td>
                      </tr>
                    ) : (
                      audit.scopeAssets.map((a) => (
                        <tr key={a.id}>
                          <td className="px-2.5 py-1.5 font-mono text-slate-800">
                            {a.identifier}
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-600">
                            {a.assetType}
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-600">
                            {a.environment}
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-700 font-medium">
                            {a.criticality}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {/* Compliance Frameworks Summary */}
              {page.sectionId === 'compliance' && audit && (
                <div className="grid grid-cols-2 gap-2.5 pt-1 text-[10.5px]">
                  {[
                    ['CVSS Scoring', audit.complianceSettings.cvss, `CVSS v${cvssVersion}`],
                    [
                      'OWASP Standard',
                      audit.complianceSettings.owasp,
                      getContextualOwaspLabel(audit.assessmentType),
                    ],
                    ['CWE / MITRE ATT&CK', audit.complianceSettings.cweMitre, 'Enabled'],
                    ['CERT-In Guidelines', audit.complianceSettings.certIn, 'Enabled'],
                    ['ISO/IEC 27001:2022', audit.complianceSettings.iso27001, 'Annex A'],
                    ['PCI-DSS v4.0', audit.complianceSettings.pciDss, 'Enabled'],
                    ['NIST SP 800-53', audit.complianceSettings.nist80053, 'Enabled'],
                    ['SOC 2 Trust Criteria', audit.complianceSettings.soc2, 'Enabled'],
                  ].map(([label, enabled, meta]) => (
                    <div
                      key={String(label)}
                      className="rounded-sm border border-slate-200 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-slate-800">{label}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          enabled ? 'text-emerald-700 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {enabled ? meta : 'Not applied'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Vulnerability Summary Index Table */}
              {page.sectionId === 'summary-table' && audit && (
                <table className="w-full text-[10px] border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-900 text-white text-left">
                      <th className="px-2 py-1.5 font-medium w-20">ID</th>
                      <th className="px-2 py-1.5 font-medium">Vulnerability Title</th>
                      <th className="px-2 py-1.5 font-medium w-24">Severity</th>
                      <th className="px-2 py-1.5 font-medium text-right w-14">CVSS</th>
                      <th className="px-2 py-1.5 font-medium text-right w-24">Status</th>
                      <th className="px-2 py-1.5 font-medium text-right w-12">Page</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {audit.findings.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-2.5 py-4 text-center text-slate-400"
                        >
                          No findings recorded in this engagement.
                        </td>
                      </tr>
                    ) : (
                      audit.findings.map((f) => {
                        const targetPage = plan.pages.find(
                          (p) => p.kind === 'finding' && p.finding?.id === f.id
                        );
                        return (
                          <tr key={f.id}>
                            <td className="px-2 py-1.5 font-mono text-slate-600 whitespace-nowrap">
                              {f.findingCode}
                            </td>
                            <td className="px-2 py-1.5 text-slate-900">
                              {f.title}
                            </td>
                            <td className="px-2 py-1.5 whitespace-nowrap">
                              <span
                                className={`inline-block rounded-sm px-1.5 py-0.5 text-[9.5px] font-semibold ${SEVERITY_BADGE_CLASS[f.severity]}`}
                              >
                                {f.severity}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-700">
                              {f.cvssScore.toFixed(1)}
                            </td>
                            <td className="px-2 py-1.5 text-right text-slate-700 whitespace-nowrap">
                              {f.currentStatus}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-500">
                              {targetPage?.pageNumber ?? '—'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}

              {/* Retest History or Closure Certificate */}
              {page.sectionId === 'retest-closure' && audit && readiness && (
                <div className="space-y-4 pt-1">
                  {isClosureMode && (
                    <div className="rounded-sm border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-bold text-emerald-900">
                            Safe-to-Host Closure Verification
                          </div>
                          <div className="text-[11px] text-emerald-800 mt-0.5">
                            {readiness.closedCount} of {readiness.total} findings verified closed across{' '}
                            {audit.iterations.length} retest cycle(s).
                          </div>
                        </div>
                        <div className="font-mono text-lg font-bold text-emerald-800 tabular-nums">
                          {readiness.percentage}%
                        </div>
                      </div>
                      <div className="pt-2 border-t border-emerald-200 flex items-center justify-between text-[11px] text-emerald-900">
                        <span className="font-semibold">
                          {branding.signatoryName}
                        </span>
                        <span>
                          {branding.signatoryTitle} · {branding.certInEmpanelledId}
                        </span>
                      </div>
                    </div>
                  )}

                  {audit.iterations.length > 0 ? (
                    <table className="w-full text-[10px] border-collapse border border-slate-200">
                      <thead>
                        <tr className="bg-slate-900 text-white text-left">
                          <th className="px-2.5 py-1.5 font-medium">Round</th>
                          <th className="px-2.5 py-1.5 font-medium">Started</th>
                          <th className="px-2.5 py-1.5 font-medium">Lead Tester</th>
                          <th className="px-2.5 py-1.5 font-medium">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {audit.iterations.map((iter) => (
                          <tr key={iter.iterationNumber}>
                            <td className="px-2.5 py-1.5 font-mono font-semibold whitespace-nowrap">
                              Retest #{iter.iterationNumber}
                            </td>
                            <td className="px-2.5 py-1.5 font-mono tabular-nums whitespace-nowrap">
                              {iter.startedAt}
                            </td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {iter.leadTester}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-600">
                              {iter.notes}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="rounded-sm border border-dashed border-slate-200 p-4 text-[11px] text-slate-500 text-center">
                      No Stage 2 retest iterations recorded yet.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {page.kind === 'finding' && page.finding && (
            <FindingDetailSheetBody
              finding={page.finding}
              chapterNumber={page.chapterNumber || 1}
              findingIndex={page.findingIndex || 0}
              includePoCs={template.includePoCImages}
              audit={audit}
            />
          )}

          {page.kind === 'findings-empty' && (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16 space-y-1.5">
              <div className="text-sm font-semibold text-slate-800">
                No Technical Findings Recorded
              </div>
              <p className="text-xs text-slate-500 max-w-sm">
                Add findings in this engagement or import templates from the Knowledge Base; each vulnerability will automatically start on its own A4 sheet.
              </p>
            </div>
          )}
        </div>

        {/* Running Footer */}
        <footer className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4 text-[9.5px] text-slate-400 shrink-0">
          <span className="truncate">{branding.confidentialityFooter}</span>
          <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
            Page {page.pageNumber} of {plan.totalPages}
          </span>
        </footer>
      </article>
    );
  };

  const firstFindingPage = plan.pages.find(
    (p) => p.kind === 'finding' || p.kind === 'findings-empty'
  );
  const summaryPage = plan.pages.find((p) => p.sectionId === 'exec-summary');
  const tocPage = plan.pages.find((p) => p.kind === 'toc');
  const closurePage = plan.pages.find((p) => p.sectionId === 'retest-closure');

  const viewerContent = (
    <div ref={containerRef} className="space-y-4">
      {showToolbar && plan.totalPages > 0 && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2">
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            <span className="font-mono tabular-nums text-slate-500 pr-2 border-r border-slate-200 mr-1">
              {plan.totalPages} A4 pages
            </span>
            {plan.pages[0]?.kind === 'cover' && (
              <button
                type="button"
                onClick={() => scrollToPageId(plan.pages[0].id)}
                className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Cover
              </button>
            )}
            {tocPage && (
              <button
                type="button"
                onClick={() => scrollToPageId(tocPage.id)}
                className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                TOC
              </button>
            )}
            {summaryPage && (
              <button
                type="button"
                onClick={() => scrollToPageId(summaryPage.id)}
                className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Summary
              </button>
            )}
            {firstFindingPage && (
              <button
                type="button"
                onClick={() => scrollToPageId(firstFindingPage.id)}
                className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Findings
              </button>
            )}
            {closurePage && (
              <button
                type="button"
                onClick={() => scrollToPageId(closurePage.id)}
                className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Closure
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {expanded ? (
                <>
                  <Minimize2 className="h-3 w-3" /> Exit Fullscreen
                </>
              ) : (
                <>
                  <Maximize2 className="h-3 w-3" /> Full Preview
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Printer className="h-3 w-3" />
              Print / Save PDF
            </button>
          </div>
        </div>
      )}

      {plan.totalPages === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
          No report sections are enabled. Turn on at least one section to preview paginated A4 sheets.
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-slate-100/80 p-4 sm:p-6 flex flex-col items-center gap-6 overflow-x-auto">
          {plan.pages.map((page) => renderSheet(page, true))}
        </div>
      )}
    </div>
  );

  return (
    <>
      {expanded ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full A4 report preview"
          className="fixed inset-0 z-50 bg-slate-950/60 overflow-y-auto p-4 sm:p-6 no-print"
          onClick={() => setExpanded(false)}
        >
          <div
            className="mx-auto max-w-[880px] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <div className="text-xs font-medium">
                {template.name} · {plan.totalPages} A4 pages
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close fullscreen preview"
                className="rounded-md p-1.5 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {viewerContent}
          </div>
        </div>
      ) : (
        viewerContent
      )}

      {/* Isolated print-only portal so browser Print / Save PDF outputs strictly A4 sheets */}
      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div id="a4-print-portal">
            {plan.pages.map((page) => renderSheet(page, false))}
          </div>,
          document.body
        )}
    </>
  );
};

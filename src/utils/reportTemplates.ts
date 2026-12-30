import {
  Audit,
  BrandingSettings,
  ClientOrganization,
  ReportSectionId,
  ReportTemplate,
  ReportTemplateCategory,
  ReportTemplateSection,
} from '../types/vapt';
import { computeClosureReadiness } from './cvss';

export interface MergeTokenSpec {
  token: string;
  label: string;
  description: string;
}

export const MERGE_TOKENS: MergeTokenSpec[] = [
  {
    token: '{{client_name}}',
    label: 'Client Name',
    description: 'Organization name',
  },
  {
    token: '{{client_industry}}',
    label: 'Industry',
    description: 'Client sector / vertical',
  },
  {
    token: '{{audit_title}}',
    label: 'Audit Title',
    description: 'Engagement name',
  },
  {
    token: '{{assessment_type}}',
    label: 'Assessment Type',
    description: 'Web, API, Network, Mobile, Cloud, or Code',
  },
  {
    token: '{{total_findings}}',
    label: 'Total Findings',
    description: 'All recorded vulnerabilities',
  },
  {
    token: '{{open_findings}}',
    label: 'Open Findings',
    description: 'Non-closed / non-accepted findings',
  },
  {
    token: '{{closed_findings}}',
    label: 'Closed Findings',
    description: 'Verified closed findings',
  },
  {
    token: '{{closure_rate}}',
    label: 'Closure Rate',
    description: 'Percentage closed (e.g. 79%)',
  },
  {
    token: '{{retest_iteration}}',
    label: 'Retest Iteration',
    description: 'Baseline or Retest #N label',
  },
  {
    token: '{{report_version}}',
    label: 'Report Version',
    description: 'Document version tag',
  },
  {
    token: '{{firm_name}}',
    label: 'Firm Name',
    description: 'Configured audit firm name',
  },
  {
    token: '{{lead_auditor}}',
    label: 'Lead Auditor',
    description: 'Assigned lead tester',
  },
  {
    token: '{{audit_date}}',
    label: 'Issue Date',
    description: 'ISO date of report issue',
  },
];

export const REPORT_TEMPLATE_CATEGORIES: ReportTemplateCategory[] = [
  'Formal VAPT',
  'Draft',
  'Closure Certificate',
  'Executive Brief',
  'Compliance Annex',
];

export const REPORT_SECTION_BASE_PAGES: Record<ReportSectionId, number> = {
  cover: 1,
  'doc-control': 1,
  'exec-summary': 2,
  methodology: 2,
  scope: 2,
  compliance: 2,
  'summary-table': 2,
  findings: 12,
  'retest-closure': 4,
};

function makeBaseSections(): ReportTemplateSection[] {
  return [
    {
      id: 'cover',
      title: 'Cover Page & Metadata Table',
      enabled: true,
      boilerplate:
        'Prepared exclusively for {{client_name}} by {{firm_name}}. This {{report_version}} deliverable covers the {{assessment_type}} engagement "{{audit_title}}" issued on {{audit_date}}.',
    },
    {
      id: 'doc-control',
      title: 'Document Control & Revision History',
      enabled: true,
      boilerplate:
        'This register tracks formal issuance, quality assurance sign-off, and remediation retesting milestones led by {{lead_auditor}} for {{client_name}}.',
    },
    {
      id: 'exec-summary',
      title: 'Executive Summary & Risk Posture',
      enabled: true,
      boilerplate:
        '{{firm_name}} conducted a {{assessment_type}} security assessment for {{client_name}} ({{client_industry}}). Across "{{audit_title}}", {{total_findings}} findings were documented ({{open_findings}} open, {{closed_findings}} verified closed) reflecting a current closure rate of {{closure_rate}} as of {{retest_iteration}}.',
    },
    {
      id: 'methodology',
      title: 'Assessment Methodology & Severity Scale',
      enabled: true,
      boilerplate:
        'Testing followed OWASP, PTES, and stack-specific offensive security checklists. Each observation is scored using CVSS v3.1 / v4.0 mapped to the standardized 5-tier severity scale below.',
    },
    {
      id: 'scope',
      title: 'Scope & Asset Inventory Summary',
      enabled: true,
      boilerplate:
        'All endpoints, IP addresses, cloud resources, and application packages listed in the scope inventory were explicitly authorized by {{client_name}} for testing.',
    },
    {
      id: 'compliance',
      title: 'Compliance Control Mapping Overview',
      enabled: true,
      boilerplate:
        'Findings from "{{audit_title}}" are cross-referenced against the enabled industry and regulatory standards to accelerate audit readiness and remediation governance.',
    },
    {
      id: 'summary-table',
      title: 'Summary Table of Findings',
      enabled: true,
      boilerplate:
        'The matrix below consolidates all {{total_findings}} findings for {{client_name}} ordered by lifecycle status, CVSS score, and affected asset footprint.',
    },
    {
      id: 'findings',
      title: 'Detailed Technical Findings & PoCs',
      enabled: true,
      boilerplate:
        'Each technical finding details root cause, business impact, reproducible verification steps, annotated Proof of Concept evidence, and remediation guidance.',
    },
    {
      id: 'retest-closure',
      title: 'Retest History & Closure Attestation',
      enabled: true,
      boilerplate:
        'Confirmatory retesting validates patch effectiveness across every cycle ({{retest_iteration}}). Current verified posture for {{client_name}}: {{closure_rate}} closed ({{closed_findings}} of {{total_findings}} findings).',
    },
  ];
}

function buildPreset(
  spec: Omit<ReportTemplate, 'sections' | 'estimatedPages' | 'isBuiltIn' | 'updatedAt'> & {
    enabledIds: ReportSectionId[];
    orderOverride?: ReportSectionId[];
    boilerplateOverrides?: Partial<Record<ReportSectionId, string>>;
  }
): ReportTemplate {
  const baseById = new Map(makeBaseSections().map((s) => [s.id, s]));
  const orderedIds = spec.orderOverride || makeBaseSections().map((s) => s.id);
  const enabledSet = new Set(spec.enabledIds);

  const sections: ReportTemplateSection[] = orderedIds.map((id) => {
    const base = baseById.get(id)!;
    return {
      ...base,
      enabled: enabledSet.has(id),
      boilerplate: spec.boilerplateOverrides?.[id] ?? base.boilerplate,
    };
  });

  const template: ReportTemplate = {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: spec.category,
    isBuiltIn: true,
    isDefault: spec.isDefault,
    includeDraftWatermark: spec.includeDraftWatermark,
    includePoCImages: spec.includePoCImages,
    complianceTags: spec.complianceTags,
    estimatedPages: 1,
    updatedAt: '2026-12-01',
    sections,
  };

  template.estimatedPages = estimateTemplatePages(template);
  return template;
}

export const DEFAULT_REPORT_TEMPLATES: ReportTemplate[] = [
  buildPreset({
    id: 'preset-formal-vapt',
    name: 'Formal VAPT Engagement Report',
    description:
      'Complete client deliverable with executive summary, methodology, scope inventory, CVSS-mapped findings, and annotated PoC appendices.',
    category: 'Formal VAPT',
    isDefault: true,
    includeDraftWatermark: false,
    includePoCImages: true,
    complianceTags: ['OWASP', 'CVSS v3.1', 'CWE / MITRE'],
    enabledIds: [
      'cover',
      'doc-control',
      'exec-summary',
      'methodology',
      'scope',
      'compliance',
      'summary-table',
      'findings',
      'retest-closure',
    ],
  }),
  buildPreset({
    id: 'preset-stage1-draft',
    name: 'Stage 1 Working Draft Report',
    description:
      'Fast pre-retest review export with DRAFT banner watermark, unfinalized finding matrix, and inline tester remarks.',
    category: 'Draft',
    includeDraftWatermark: true,
    includePoCImages: true,
    complianceTags: ['DRAFT Watermark', 'Stage 1 Review'],
    enabledIds: [
      'cover',
      'exec-summary',
      'summary-table',
      'findings',
      'methodology',
    ],
    boilerplateOverrides: {
      'exec-summary':
        'WORKING DRAFT for {{client_name}} — {{audit_title}}. {{total_findings}} preliminary findings are shared for internal triage, owner assignment, and remediation SLA confirmation prior to locking {{report_version}}.',
    },
  }),
  buildPreset({
    id: 'preset-closure-cert',
    name: 'Stage 2 Closure & Safe-to-Host',
    description:
      'Confirmatory retest attestation featuring remediation closure matrix, Retest #1–#N history, and formal clearance certificate page.',
    category: 'Closure Certificate',
    includeDraftWatermark: false,
    includePoCImages: true,
    complianceTags: ['100% Closure Gate', 'Signatory Seal'],
    enabledIds: [
      'cover',
      'doc-control',
      'exec-summary',
      'scope',
      'summary-table',
      'findings',
      'retest-closure',
    ],
    boilerplateOverrides: {
      'retest-closure':
        'Based on confirmatory retesting conducted by {{firm_name}} for {{client_name}} on "{{audit_title}}", {{closed_findings}} of {{total_findings}} vulnerabilities ({{closure_rate}}) are verified remediated as of {{audit_date}}. Authorized clearance is attested below.',
    },
  }),
  buildPreset({
    id: 'preset-fintech-pci',
    name: 'FinTech PCI-DSS v4.0 Formal',
    description:
      'Tailored for banking and payment engagements highlighting PCI-DSS Requirement 6 & 11 mappings alongside full scope coverage.',
    category: 'Formal VAPT',
    includeDraftWatermark: false,
    includePoCImages: true,
    complianceTags: ['PCI-DSS v4.0', 'OWASP', 'CVSS v3.1'],
    enabledIds: [
      'cover',
      'doc-control',
      'exec-summary',
      'compliance',
      'scope',
      'methodology',
      'summary-table',
      'findings',
    ],
    orderOverride: [
      'cover',
      'doc-control',
      'exec-summary',
      'compliance',
      'scope',
      'methodology',
      'summary-table',
      'findings',
      'retest-closure',
    ],
    boilerplateOverrides: {
      compliance:
        'This assessment supports {{client_name}} PCI-DSS v4.0 validation across payment and cardholder environments, mapping each finding to Requirements 6 and 11 along with OWASP and CWE identifiers.',
    },
  }),
  buildPreset({
    id: 'preset-exec-brief',
    name: 'Board & CISO Executive Brief',
    description:
      'Concise leadership briefing covering risk posture, summary counts, and closure progress without verbose raw PoC screenshots.',
    category: 'Executive Brief',
    includeDraftWatermark: false,
    includePoCImages: false,
    complianceTags: ['Executive Summary', 'No Raw PoCs'],
    enabledIds: [
      'cover',
      'exec-summary',
      'compliance',
      'summary-table',
    ],
    boilerplateOverrides: {
      'exec-summary':
        'Executive risk briefing prepared for {{client_name}} leadership covering "{{audit_title}}" ({{assessment_type}}). Total identified issues: {{total_findings}} · Open: {{open_findings}} · Verified Closed: {{closed_findings}} ({{closure_rate}}).',
    },
  }),
  buildPreset({
    id: 'preset-certin-iso',
    name: 'CERT-In & ISO 27001:2022 Annex',
    description:
      'Regulatory compliance control-gap annex formatted for financial, healthcare, and enterprise ISO 27001:2022 external audits.',
    category: 'Compliance Annex',
    includeDraftWatermark: false,
    includePoCImages: true,
    complianceTags: ['CERT-In', 'ISO 27001:2022', 'SOC 2'],
    enabledIds: [
      'cover',
      'doc-control',
      'exec-summary',
      'compliance',
      'scope',
      'summary-table',
    ],
    orderOverride: [
      'cover',
      'doc-control',
      'exec-summary',
      'compliance',
      'scope',
      'summary-table',
      'methodology',
      'findings',
      'retest-closure',
    ],
    boilerplateOverrides: {
      compliance:
        'Findings documented for {{client_name}} ({{client_industry}}) are aligned to CERT-In empanelment directives and ISO/IEC 27001:2022 Annex A controls to support statutory and third-party audit submissions.',
    },
  }),
];

export function estimateTemplatePages(template: ReportTemplate): number {
  let total = 0;
  for (const sec of template.sections) {
    if (!sec.enabled) continue;
    let pts = REPORT_SECTION_BASE_PAGES[sec.id] ?? 2;
    if (sec.id === 'findings' && !template.includePoCImages) {
      pts = 5;
    }
    total += pts;
  }
  return Math.max(1, total);
}

export function getMergedReportTemplates(
  customTemplates?: ReportTemplate[]
): ReportTemplate[] {
  const custom = Array.isArray(customTemplates) ? customTemplates : [];
  return [...DEFAULT_REPORT_TEMPLATES, ...custom];
}

export function cloneTemplateAsCustom(
  template: ReportTemplate,
  overrides?: Partial<Pick<ReportTemplate, 'name' | 'description' | 'category'>>
): ReportTemplate {
  const today = new Date().toISOString().slice(0, 10);
  const cloned: ReportTemplate = {
    ...template,
    id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: overrides?.name ?? `${template.name} (Custom)`,
    description: overrides?.description ?? template.description,
    category: overrides?.category ?? template.category,
    isBuiltIn: false,
    isDefault: false,
    updatedAt: today,
    complianceTags: [...template.complianceTags],
    sections: template.sections.map((s) => ({ ...s })),
  };
  cloned.estimatedPages = estimateTemplatePages(cloned);
  return cloned;
}

export function buildTemplateTokenMap(
  audit: Audit,
  client: ClientOrganization,
  branding: BrandingSettings,
  dateStr?: string
): Record<string, string> {
  const readiness = computeClosureReadiness(
    audit.findings,
    audit.riskAcceptedOverride
  );
  const openCount = Math.max(
    0,
    readiness.total - readiness.closedCount - readiness.riskAcceptedCount
  );
  const retestLabel =
    audit.currentIteration > 0
      ? `Retest Iteration #${audit.currentIteration}`
      : 'Baseline Assessment';

  return {
    '{{client_name}}': client.name || 'Client Organization',
    '{{client_industry}}': client.industry || 'Enterprise',
    '{{audit_title}}': audit.title || 'VAPT Engagement',
    '{{assessment_type}}': audit.assessmentType || 'Web Application',
    '{{total_findings}}': String(readiness.total),
    '{{open_findings}}': String(openCount),
    '{{closed_findings}}': String(readiness.closedCount),
    '{{closure_rate}}': `${readiness.percentage}%`,
    '{{retest_iteration}}': retestLabel,
    '{{report_version}}': audit.reportVersion || 'v1.0',
    '{{firm_name}}': branding.auditFirmName || 'Audit Firm',
    '{{lead_auditor}}': audit.leadAuditor || branding.signatoryName || 'Lead Auditor',
    '{{audit_date}}': dateStr || new Date().toISOString().slice(0, 10),
  };
}

export function resolveTemplateTokens(
  text: string,
  tokenMap: Record<string, string>
): string {
  if (!text) return '';
  let out = text;
  for (const [token, value] of Object.entries(tokenMap)) {
    if (out.includes(token)) {
      out = out.split(token).join(value);
    }
  }
  return out;
}

export type TemplateGalleryFilter =
  | 'ALL'
  | 'Formal VAPT'
  | 'Draft'
  | 'Closure Certificate'
  | 'Executive / Compliance';

export function filterReportTemplates(
  templates: ReportTemplate[],
  filter: TemplateGalleryFilter,
  query: string
): ReportTemplate[] {
  const q = query.trim().toLowerCase();
  return templates.filter((tpl) => {
    if (filter === 'Executive / Compliance') {
      if (
        tpl.category !== 'Executive Brief' &&
        tpl.category !== 'Compliance Annex'
      ) {
        return false;
      }
    } else if (filter !== 'ALL' && tpl.category !== filter) {
      return false;
    }

    if (q) {
      const hay = `${tpl.name} ${tpl.description} ${tpl.category} ${tpl.complianceTags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });
}

export function mapCategoryToWordTemplateType(
  category: ReportTemplateCategory
): 'draft' | 'formal' | 'closure' {
  if (category === 'Draft') return 'draft';
  if (category === 'Closure Certificate') return 'closure';
  return 'formal';
}

export type AssessmentType =
  | 'Web Application'
  | 'Mobile App (Android / iOS)'
  | 'Network & Infrastructure'
  | 'API Security'
  | 'Cloud & Config Review'
  | 'Source Code Review';

export type SeverityLevel = 'Critical' | 'High' | 'Medium' | 'Low' | 'Info';

export type FindingStatus =
  | 'Open'
  | 'Partially Fixed'
  | 'Closed'
  | 'Reopened'
  | 'Risk Accepted';

export type AuditStage = 'Stage 1' | 'Stage 2' | 'Closed';

export interface ComplianceSettings {
  cvss: boolean;
  owasp: boolean;
  cweMitre: boolean;
  certIn: boolean;
  iso27001: boolean;
  pciDss: boolean;
  nist80053: boolean;
  soc2: boolean;
}

export interface ComplianceMapping {
  owasp?: string;
  cweId?: string;
  cveId?: string;
  mitreAttack?: string;
  certInCategory?: string;
  certInDirective?: string;
  iso27001?: string;
  pciDss?: string;
  nist80053?: string;
  soc2?: string;
}

export type PoCAnnotationType =
  | 'highlight'
  | 'redact'
  | 'blur'
  | 'arrow'
  | 'step';

export interface PoCAnnotation {
  id: string;
  type: PoCAnnotationType;
  x: number; // percentage 0..100 (or start x for arrow / center x for step)
  y: number; // percentage 0..100 (or start y for arrow / center y for step)
  w: number; // percentage 0..100 (unused for arrow/step)
  h: number; // percentage 0..100 (unused for arrow/step)
  x2?: number; // end x percentage 0..100 for arrow
  y2?: number; // end y percentage 0..100 for arrow
  stepNumber?: number; // 1, 2, 3... for step badge
  label?: string;
}

export interface PoCEvidence {
  id: string;
  orderNumber: number; // 1, 2, 3...
  filename: string;
  caption: string;
  dataUrl: string; // rendered/baked base64 image for instant display, Gemini & Word export
  originalDataUrl?: string; // clean original screenshot preserved for non-destructive re-editing
  annotations?: PoCAnnotation[];
}

export interface AffectedHost {
  ipOrUrl: string;
  hostname?: string;
  portProtocol?: string;
  status: FindingStatus;
  evidenceNote?: string;
}

export interface RetestIterationEntry {
  iterationNumber: number; // 1, 2, 3...
  date: string;
  testerName: string;
  status: FindingStatus;
  testerRemarks: string;
  clientFixNotes?: string;
  pocs: PoCEvidence[];
}

export interface ClientRetestRequest {
  requestedAt: string;
  requestedBy: string;
  fixNotes: string;
  patchVersionOrCommit?: string;
  pending: boolean;
}

export interface Finding {
  id: string;
  findingCode: string; // e.g., VAPT-WEB-001
  assetName: string; // Primary asset/IP or group label
  affectedHosts: AffectedHost[]; // Crucial for 200-asset network scans
  folderRawName?: string;
  title: string;
  severity: SeverityLevel;
  cvssVersion: '3.1' | '4.0';
  cvssScore: number;
  cvssVector: string;
  stage1Status: FindingStatus;
  currentStatus: FindingStatus;
  remediationOwner?: string;
  closureDate?: string;
  description: string;
  businessImpact: string;
  stepsToReproduce: string;
  remediation: string;
  pocs: PoCEvidence[];
  compliance: ComplianceMapping;
  retestHistory: RetestIterationEntry[];
  clientRetestRequest?: ClientRetestRequest;
  reviewerRemarks?: string;
}

export interface ScopeAsset {
  id: string;
  identifier: string; // IP, Subnet, URL, Package ID
  hostname?: string;
  assetType: 'IP / Host' | 'Web URL' | 'API Endpoint' | 'Mobile Package' | 'Cloud Resource' | 'Code Repo';
  environment: 'Production' | 'Staging' | 'UAT' | 'Internal Corporate';
  criticality: 'Mission Critical' | 'High' | 'Standard';
  osOrTechStack?: string;
}

export interface RetestIterationSummary {
  iterationNumber: number;
  title: string;
  startedAt: string;
  completedAt?: string;
  leadTester: string;
  notes: string;
}

export interface Audit {
  id: string;
  clientId: string;
  title: string;
  assessmentType: AssessmentType;
  stage: AuditStage;
  currentIteration: number; // 0 for Stage 1, 1 for Retest #1, 2 for Retest #2...
  stage1Locked: boolean;
  riskAcceptedOverride?: boolean;
  reportVersion: string;
  startDate: string;
  stage1DeliveryDate?: string;
  closureDate?: string;
  leadAuditor: string;
  reviewerName: string;
  methodologySummary: string;
  executiveSummaryText: string;
  complianceSettings: ComplianceSettings;
  scopeAssets: ScopeAsset[];
  findings: Finding[];
  iterations: RetestIterationSummary[];
}

export interface ClientOrganization {
  id: string;
  name: string;
  industry: string;
  primaryContactName: string;
  primaryContactEmail: string;
  portalToken: string;
  portalPin?: string;
  headquarters: string;
  logoDataUrl?: string;
}

export interface BrandingSettings {
  auditFirmName: string;
  logoText: string;
  logoDataUrl?: string;
  primaryColorHex: string;
  accentColorHex: string;
  signatoryName: string;
  signatoryTitle: string;
  certInEmpanelledId: string;
  documentClassification: 'STRICTLY CONFIDENTIAL' | 'CONFIDENTIAL — INTERNAL & CLIENT ONLY' | 'RESTRICTED';
  confidentialityFooter: string;
}

export interface ReusableLibraryItem {
  id: string;
  title: string;
  category: AssessmentType;
  severity: SeverityLevel;
  cvssVersion: '3.1' | '4.0';
  cvssScore: number;
  cvssVector: string;
  description: string;
  businessImpact: string;
  remediation: string;
  compliance: ComplianceMapping;
}

export type ReportTemplateCategory =
  | 'Formal VAPT'
  | 'Draft'
  | 'Closure Certificate'
  | 'Executive Brief'
  | 'Compliance Annex';

export type ReportSectionId =
  | 'cover'
  | 'doc-control'
  | 'exec-summary'
  | 'methodology'
  | 'scope'
  | 'compliance'
  | 'summary-table'
  | 'findings'
  | 'retest-closure';

export interface ReportTemplateSection {
  id: ReportSectionId;
  title: string;
  enabled: boolean;
  boilerplate: string;
}

export interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  category: ReportTemplateCategory;
  isBuiltIn: boolean;
  isDefault?: boolean;
  includeDraftWatermark: boolean;
  includePoCImages: boolean;
  complianceTags: string[];
  estimatedPages: number;
  updatedAt: string;
  sections: ReportTemplateSection[];
}

export type NotificationKind =
  | 'retest-request'
  | 'closure-ready'
  | 'sla-overdue'
  | 'event';

export interface NotificationTarget {
  section: 'audit' | 'templates' | 'portfolio' | 'library';
  clientId?: string;
  auditId?: string;
  auditTab?: 'findings' | 'retest' | 'deliverables';
  findingId?: string;
}

export interface WorkspaceNotification {
  id: string;
  kind: NotificationKind;
  categoryLabel: string;
  title: string;
  detail: string;
  timestamp: string;
  severity?: 'critical' | 'warning' | 'success' | 'info';
  target?: NotificationTarget;
  isLiveAlert?: boolean;
}

export interface NotificationPreferences {
  retestRequests: boolean;
  closureReady: boolean;
  slaOverdue: boolean;
  activityEvents: boolean;
  criticalSlaDays: number;
  highSlaDays: number;
}

export interface VAPTWorkspaceState {
  clients: ClientOrganization[];
  audits: Audit[];
  branding: BrandingSettings;
  library: ReusableLibraryItem[];
  pinnedClientIds?: string[];
  reportTemplates?: ReportTemplate[];
  notifications?: WorkspaceNotification[];
  notificationReadIds?: string[];
  notificationDismissedIds?: string[];
  notificationPrefs?: NotificationPreferences;
}

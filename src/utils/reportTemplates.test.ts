import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REPORT_TEMPLATES,
  MERGE_TOKENS,
  buildTemplateTokenMap,
  cloneTemplateAsCustom,
  estimateTemplatePages,
  filterReportTemplates,
  getMergedReportTemplates,
  resolveTemplateTokens,
} from './reportTemplates';
import { Audit, BrandingSettings, ClientOrganization } from '../types/vapt';

const sampleClient: ClientOrganization = {
  id: 'c-1',
  name: 'Apex FinServe Pvt. Ltd.',
  industry: 'FinTech & Banking',
  primaryContactName: 'Priya Menon',
  primaryContactEmail: 'priya@apex.example',
  portalToken: 'apex-token',
  headquarters: 'Mumbai',
};

const sampleBranding: BrandingSettings = {
  auditFirmName: 'Vanguard CyberSec LLP',
  logoText: 'VC',
  primaryColorHex: '#0F172A',
  accentColorHex: '#2563EB',
  signatoryName: 'Ankit Srivastva',
  signatoryTitle: 'Managing Partner',
  certInEmpanelledId: 'CERT-IN-2026-0412',
  documentClassification: 'STRICTLY CONFIDENTIAL',
  confidentialityFooter: 'Confidential Report',
};

const sampleAudit: Audit = {
  id: 'a-1',
  clientId: 'c-1',
  title: 'Core Banking API v2',
  assessmentType: 'API Security',
  stage: 'Stage 2',
  currentIteration: 2,
  stage1Locked: true,
  reportVersion: 'v2.2',
  startDate: '2026-10-01',
  leadAuditor: 'Ankit Srivastva, OSCP',
  reviewerName: 'Vikram Rao, CISSP',
  methodologySummary: 'OWASP API Top 10 methodology.',
  executiveSummaryText: 'Summary text.',
  complianceSettings: {
    cvss: true,
    owasp: true,
    cweMitre: true,
    certIn: true,
    iso27001: true,
    pciDss: true,
    nist80053: false,
    soc2: false,
  },
  scopeAssets: [],
  iterations: [],
  findings: [
    {
      id: 'f-1',
      findingCode: 'API-001',
      assetName: 'api.apex.example',
      affectedHosts: [],
      title: 'BOLA on Transfer API',
      severity: 'Critical',
      cvssVersion: '3.1',
      cvssScore: 9.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N',
      stage1Status: 'Open',
      currentStatus: 'Closed',
      description: '',
      businessImpact: '',
      stepsToReproduce: '',
      remediation: '',
      pocs: [],
      compliance: {},
      retestHistory: [],
    },
    {
      id: 'f-2',
      findingCode: 'API-002',
      assetName: 'auth.apex.example',
      affectedHosts: [],
      title: 'JWT Weak Secret',
      severity: 'High',
      cvssVersion: '3.1',
      cvssScore: 8.1,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N',
      stage1Status: 'Open',
      currentStatus: 'Open',
      description: '',
      businessImpact: '',
      stepsToReproduce: '',
      remediation: '',
      pocs: [],
      compliance: {},
      retestHistory: [],
    },
  ],
};

test('DEFAULT_REPORT_TEMPLATES provides 6 complete presets with unique IDs and 9 sections each', () => {
  assert.equal(DEFAULT_REPORT_TEMPLATES.length, 6);
  const ids = new Set(DEFAULT_REPORT_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, 6);
  for (const tpl of DEFAULT_REPORT_TEMPLATES) {
    assert.equal(tpl.isBuiltIn, true);
    assert.equal(tpl.sections.length, 9);
    assert.ok(tpl.estimatedPages >= 1);
  }
});

test('buildTemplateTokenMap and resolveTemplateTokens resolve all 13 merge tokens accurately', () => {
  const tokenMap = buildTemplateTokenMap(
    sampleAudit,
    sampleClient,
    sampleBranding,
    '2026-12-29'
  );
  assert.equal(Object.keys(tokenMap).length, MERGE_TOKENS.length);

  const templateStr = MERGE_TOKENS.map((t) => t.token).join(' | ');
  const resolved = resolveTemplateTokens(templateStr, tokenMap);
  assert.equal(resolved.includes('{{'), false);
  assert.ok(resolved.includes('Apex FinServe Pvt. Ltd.'));
  assert.ok(resolved.includes('FinTech & Banking'));
  assert.ok(resolved.includes('Core Banking API v2'));
  assert.ok(resolved.includes('API Security'));
  assert.ok(resolved.includes('50%'));
  assert.ok(resolved.includes('Retest Iteration #2'));
  assert.ok(resolved.includes('v2.2'));
  assert.ok(resolved.includes('Vanguard CyberSec LLP'));
  assert.ok(resolved.includes('Ankit Srivastva, OSCP'));
  assert.ok(resolved.includes('2026-12-29'));
  assert.equal(tokenMap['{{total_findings}}'], '2');
  assert.equal(tokenMap['{{open_findings}}'], '1');
  assert.equal(tokenMap['{{closed_findings}}'], '1');
});

test('cloneTemplateAsCustom creates independent editable copy without mutating built-in preset', () => {
  const preset = DEFAULT_REPORT_TEMPLATES[0];
  const copy = cloneTemplateAsCustom(preset, { name: 'Bank Custom Formal' });
  assert.equal(copy.isBuiltIn, false);
  assert.equal(copy.isDefault, false);
  assert.notEqual(copy.id, preset.id);
  assert.equal(copy.name, 'Bank Custom Formal');

  copy.sections[0].enabled = false;
  copy.sections[0].boilerplate = 'Modified';
  assert.equal(preset.sections[0].enabled, true);
  assert.notEqual(preset.sections[0].boilerplate, 'Modified');

  const merged = getMergedReportTemplates([copy]);
  assert.equal(merged.length, 7);
});

test('estimateTemplatePages drops when sections or PoC images are disabled', () => {
  const full = cloneTemplateAsCustom(DEFAULT_REPORT_TEMPLATES[0]);
  const fullPages = estimateTemplatePages(full);

  full.includePoCImages = false;
  const noPocPages = estimateTemplatePages(full);
  assert.ok(noPocPages < fullPages);

  full.sections.forEach((s) => {
    s.enabled = false;
  });
  assert.equal(estimateTemplatePages(full), 1);
});

test('filterReportTemplates handles categories and text search', () => {
  const execComp = filterReportTemplates(
    DEFAULT_REPORT_TEMPLATES,
    'Executive / Compliance',
    ''
  );
  assert.equal(execComp.length, 2);

  const pciMatches = filterReportTemplates(
    DEFAULT_REPORT_TEMPLATES,
    'ALL',
    'pci-dss'
  );
  assert.equal(pciMatches.length, 1);
  assert.equal(pciMatches[0].id, 'preset-fintech-pci');

  const none = filterReportTemplates(DEFAULT_REPORT_TEMPLATES, 'Draft', 'pci');
  assert.equal(none.length, 0);
});

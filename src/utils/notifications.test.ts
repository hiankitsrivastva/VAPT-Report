import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMergedNotifications,
  computeLiveAlerts,
  createEventNotification,
} from './notifications';
import { Audit, ClientOrganization } from '../types/vapt';

const client: ClientOrganization = {
  id: 'c-1',
  name: 'Acme Bank',
  industry: 'FinTech',
  primaryContactName: 'Priya',
  primaryContactEmail: 'priya@acme.test',
  portalToken: 'tok-1',
  headquarters: 'Mumbai',
};

function makeAudit(overrides: Partial<Audit> = {}): Audit {
  return {
    id: 'a-1',
    clientId: 'c-1',
    title: 'Core API VAPT',
    assessmentType: 'API Security',
    stage: 'Stage 2',
    currentIteration: 1,
    stage1Locked: true,
    reportVersion: 'v2.1',
    startDate: '2026-12-01',
    stage1DeliveryDate: '2026-12-10',
    leadAuditor: 'R. Verma',
    reviewerName: 'S. Rao',
    methodologySummary: '',
    executiveSummaryText: '',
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
    iterations: [],
    findings: [
      {
        id: 'f-1',
        findingCode: 'API-001',
        assetName: 'api.acme.test',
        affectedHosts: [{ ipOrUrl: 'api.acme.test', status: 'Open' }],
        title: 'BOLA on Transfer Endpoint',
        severity: 'Critical',
        cvssVersion: '3.1',
        cvssScore: 9.4,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N',
        stage1Status: 'Open',
        currentStatus: 'Open',
        description: '',
        businessImpact: '',
        stepsToReproduce: '',
        remediation: '',
        pocs: [],
        compliance: {},
        retestHistory: [],
        clientRetestRequest: {
          requestedAt: '2026-12-28 10:00',
          requestedBy: 'Priya',
          fixNotes: 'Patched',
          patchVersionOrCommit: 'v2.4.0',
          pending: true,
        },
      },
    ],
    ...overrides,
  };
}

test('computeLiveAlerts emits pending retest and overdue Critical SLA alerts and honors rule toggles', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  const audit = makeAudit();
  const alerts = computeLiveAlerts([client], [audit], { criticalSlaDays: 7 }, now);

  assert.ok(alerts.some((a) => a.kind === 'retest-request'));
  assert.ok(alerts.some((a) => a.kind === 'sla-overdue'));

  const noSla = computeLiveAlerts(
    [client],
    [audit],
    { slaOverdue: false, retestRequests: true },
    now
  );
  assert.equal(noSla.filter((a) => a.kind === 'sla-overdue').length, 0);
  assert.equal(noSla.filter((a) => a.kind === 'retest-request').length, 1);
});

test('computeLiveAlerts emits closure-ready alert when 100% closed and stage is not Closed', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  const base = makeAudit();
  const audit = makeAudit({
    findings: [
      {
        ...base.findings[0],
        currentStatus: 'Closed',
        clientRetestRequest: undefined,
      },
    ],
  });
  const alerts = computeLiveAlerts([client], [audit], undefined, now);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'closure-ready');

  const alreadyClosed = makeAudit({ ...audit, stage: 'Closed' });
  assert.equal(
    computeLiveAlerts([client], [alreadyClosed], undefined, now).length,
    0
  );
});

test('buildMergedNotifications filters dismissed items and computes accurate unread count', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  const audit = makeAudit();
  const evt = createEventNotification({
    categoryLabel: 'Report Update',
    title: 'Added 2 findings from Knowledge Base',
    detail: 'Acme Bank · Core API VAPT',
    timestamp: '2026-12-30 09:00',
  });

  const merged = buildMergedNotifications(
    [client],
    [audit],
    [evt],
    [evt.id],
    [],
    undefined,
    now
  );
  assert.equal(merged.items.length, 3);
  assert.equal(merged.unreadCount, 2);

  const afterDismiss = buildMergedNotifications(
    [client],
    [audit],
    [evt],
    [],
    [evt.id],
    undefined,
    now
  );
  assert.equal(afterDismiss.items.length, 2);
});

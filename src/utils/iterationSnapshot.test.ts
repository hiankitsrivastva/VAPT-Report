import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuditSnapshotAtIteration,
  getRetestIterationHistorySummaries,
} from './iterationSnapshot';
import { Audit } from '../types/vapt';

function makeMultiIterationAudit(): Audit {
  return {
    id: 'audit-iter-test',
    clientId: 'cli-1',
    title: 'Payments API VAPT',
    assessmentType: 'API Security',
    stage: 'Closed',
    currentIteration: 3,
    stage1Locked: true,
    reportVersion: 'v3.0',
    startDate: '2026-10-01',
    closureDate: '2026-12-15',
    leadAuditor: 'Ankit Srivastva',
    reviewerName: 'Vikram Rao',
    methodologySummary: 'OWASP API Top 10',
    executiveSummaryText: 'Summary',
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
    iterations: [
      {
        iterationNumber: 1,
        title: 'Retest #1',
        startedAt: '2026-11-01',
        completedAt: '2026-11-05',
        leadTester: 'Tester One',
        notes: 'First verification',
      },
      {
        iterationNumber: 2,
        title: 'Retest #2',
        startedAt: '2026-11-20',
        completedAt: '2026-11-25',
        leadTester: 'Tester Two',
        notes: 'Second verification',
      },
      {
        iterationNumber: 3,
        title: 'Retest #3',
        startedAt: '2026-12-10',
        completedAt: '2026-12-15',
        leadTester: 'Ankit Srivastva',
        notes: 'Final closure verification',
      },
    ],
    findings: [
      {
        id: 'f-1',
        findingCode: 'API-001',
        assetName: 'api.example.com',
        affectedHosts: [],
        title: 'BOLA',
        severity: 'Critical',
        cvssVersion: '3.1',
        cvssScore: 9.4,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N',
        stage1Status: 'Open',
        currentStatus: 'Closed',
        closureDate: '2026-11-05',
        description: '',
        businessImpact: '',
        stepsToReproduce: '',
        remediation: '',
        pocs: [],
        compliance: {},
        retestHistory: [
          {
            iterationNumber: 1,
            date: '2026-11-05',
            testerName: 'Tester One',
            status: 'Closed',
            testerRemarks: 'Fixed in round 1',
            pocs: [],
          },
        ],
      },
      {
        id: 'f-2',
        findingCode: 'API-002',
        assetName: 'auth.example.com',
        affectedHosts: [],
        title: 'JWT Weak Key',
        severity: 'High',
        cvssVersion: '3.1',
        cvssScore: 8.1,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N',
        stage1Status: 'Open',
        currentStatus: 'Closed',
        closureDate: '2026-12-15',
        description: '',
        businessImpact: '',
        stepsToReproduce: '',
        remediation: '',
        pocs: [],
        compliance: {},
        retestHistory: [
          {
            iterationNumber: 1,
            date: '2026-11-05',
            testerName: 'Tester One',
            status: 'Partially Fixed',
            testerRemarks: 'Still accepts HS256',
            pocs: [],
          },
          {
            iterationNumber: 3,
            date: '2026-12-15',
            testerName: 'Ankit Srivastva',
            status: 'Closed',
            testerRemarks: 'Fully patched',
            pocs: [],
          },
        ],
      },
      {
        id: 'f-3',
        findingCode: 'API-003',
        assetName: 'pay.example.com',
        affectedHosts: [],
        title: 'Missing Rate Limit',
        severity: 'Medium',
        cvssVersion: '3.1',
        cvssScore: 5.3,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:L/A:N',
        stage1Status: 'Open',
        currentStatus: 'Closed',
        closureDate: '2026-11-25',
        description: '',
        businessImpact: '',
        stepsToReproduce: '',
        remediation: '',
        pocs: [],
        compliance: {},
        retestHistory: [
          {
            iterationNumber: 2,
            date: '2026-11-25',
            testerName: 'Tester Two',
            status: 'Closed',
            testerRemarks: 'Verified 429',
            pocs: [],
          },
        ],
      },
    ],
  };
}

test('buildAuditSnapshotAtIteration rolls back statuses, history, and closureDate accurately without mutating source', () => {
  const live = makeMultiIterationAudit();

  const snap1 = buildAuditSnapshotAtIteration(live, 1);
  assert.equal(snap1.currentIteration, 1);
  assert.equal(snap1.reportVersion, 'v2.1-SNAPSHOT');
  assert.equal(snap1.stage, 'Stage 2');
  assert.equal(snap1.iterations.length, 1);
  assert.equal(snap1.findings[0].currentStatus, 'Closed');
  assert.equal(snap1.findings[0].closureDate, '2026-11-05');
  assert.equal(snap1.findings[1].currentStatus, 'Partially Fixed');
  assert.equal(snap1.findings[1].closureDate, undefined);
  assert.equal(snap1.findings[2].currentStatus, 'Open'); // untouched by round 1 -> stage1Status
  assert.equal(snap1.findings[2].closureDate, undefined);
  assert.equal(snap1.closureDate, undefined);

  const snap2 = buildAuditSnapshotAtIteration(live, 2);
  assert.equal(snap2.currentIteration, 2);
  assert.equal(snap2.findings[0].currentStatus, 'Closed');
  assert.equal(snap2.findings[1].currentStatus, 'Partially Fixed'); // last touched in round 1
  assert.equal(snap2.findings[2].currentStatus, 'Closed');
  assert.equal(snap2.findings[1].retestHistory.length, 1);

  const snap3 = buildAuditSnapshotAtIteration(live, 3);
  assert.equal(snap3.stage, 'Closed');
  assert.equal(snap3.closureDate, '2026-12-15');

  // Verify live audit was never mutated
  assert.equal(live.currentIteration, 3);
  assert.equal(live.reportVersion, 'v3.0');
  assert.equal(live.findings[1].currentStatus, 'Closed');
  assert.equal(live.findings[1].retestHistory.length, 2);
});

test('getRetestIterationHistorySummaries returns newest-first metadata with exact per-round closure counts', () => {
  const live = makeMultiIterationAudit();
  const summaries = getRetestIterationHistorySummaries(live);

  assert.equal(summaries.length, 3);
  assert.deepEqual(
    summaries.map((s) => s.iterationNumber),
    [3, 2, 1]
  );

  assert.equal(summaries[0].closedCount, 3);
  assert.equal(summaries[0].date, '2026-12-15');
  assert.equal(summaries[0].leadTester, 'Ankit Srivastva');

  assert.equal(summaries[1].closedCount, 2);
  assert.equal(summaries[1].date, '2026-11-25');
  assert.equal(summaries[1].leadTester, 'Tester Two');

  assert.equal(summaries[2].closedCount, 1);
  assert.equal(summaries[2].date, '2026-11-05');
  assert.equal(summaries[2].leadTester, 'Tester One');
});

test('getRetestIterationHistorySummaries infers rounds from finding history when audit.iterations is empty', () => {
  const sparse = makeMultiIterationAudit();
  sparse.iterations = [];
  const summaries = getRetestIterationHistorySummaries(sparse);
  assert.equal(summaries.length, 3);
  assert.equal(summaries[2].date, '2026-11-05');
  assert.equal(summaries[2].leadTester, 'Tester One');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCVSS31,
  calculateCVSS40,
  parseCVSS31Vector,
  computeClosureReadiness,
  groupFindingsByAsset,
} from './cvss';
import { Finding } from '../types/vapt';

test('CVSS v3.1 critical network RCE computes 9.8 Critical', () => {
  const res = calculateCVSS31({
    AV: 'N',
    AC: 'L',
    PR: 'N',
    UI: 'N',
    S: 'U',
    C: 'H',
    I: 'H',
    A: 'H',
  });
  assert.equal(res.score, 9.8);
  assert.equal(res.severity, 'Critical');
  assert.equal(res.vector, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H');
});

test('CVSS v3.1 vector parser round-trips metrics accurately', () => {
  const vector = 'CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N';
  const parsed = parseCVSS31Vector(vector);
  const res = calculateCVSS31(parsed);
  assert.equal(res.score, 5.4);
  assert.equal(res.severity, 'Medium');
  assert.equal(res.vector, vector);
});

test('CVSS v4.0 calculator produces valid score and severity', () => {
  const res = calculateCVSS40({
    AV: 'N',
    AC: 'L',
    AT: 'N',
    PR: 'N',
    UI: 'N',
    VC: 'H',
    VI: 'H',
    VA: 'H',
    SC: 'H',
    SI: 'H',
    SA: 'N',
  });
  assert.ok(res.score >= 9.0);
  assert.equal(res.severity, 'Critical');
  assert.ok(res.vector.startsWith('CVSS:4.0/AV:N/AC:L'));
});

test('Closure readiness gate enforces 100% closed unless riskAcceptedOverride is enabled', () => {
  const sampleFindings: Finding[] = [
    {
      id: '1',
      findingCode: 'V-01',
      assetName: 'app.example.com',
      affectedHosts: [],
      title: 'SQL Injection',
      severity: 'Critical',
      cvssVersion: '3.1',
      cvssScore: 9.8,
      cvssVector: '',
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
      id: '2',
      findingCode: 'V-02',
      assetName: 'app.example.com',
      affectedHosts: [],
      title: 'Missing CSP Header',
      severity: 'Low',
      cvssVersion: '3.1',
      cvssScore: 3.1,
      cvssVector: '',
      stage1Status: 'Open',
      currentStatus: 'Risk Accepted',
      description: '',
      businessImpact: '',
      stepsToReproduce: '',
      remediation: '',
      pocs: [],
      compliance: {},
      retestHistory: [],
    },
  ];

  const strictGate = computeClosureReadiness(sampleFindings, false);
  assert.equal(strictGate.isReadyForClosure, false);
  assert.equal(strictGate.closedCount, 1);
  assert.equal(strictGate.percentage, 50);

  const overrideGate = computeClosureReadiness(sampleFindings, true);
  assert.equal(overrideGate.isReadyForClosure, true);
  assert.equal(overrideGate.percentage, 100);
});

test('groupFindingsByAsset pivots multi-host network findings by IP', () => {
  const multiHostFindings: Finding[] = [
    {
      id: 'f1',
      findingCode: 'NET-001',
      assetName: 'Corporate Subnet',
      affectedHosts: [
        { ipOrUrl: '10.20.1.10', hostname: 'dc01.corp', status: 'Open' },
        { ipOrUrl: '10.20.1.11', hostname: 'fs01.corp', status: 'Open' },
      ],
      title: 'SMB Signing Disabled',
      severity: 'Medium',
      cvssVersion: '3.1',
      cvssScore: 5.3,
      cvssVector: '',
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
  ];

  const grouped = groupFindingsByAsset(multiHostFindings);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].assetIdentifier, '10.20.1.10');
  assert.equal(grouped[0].findings[0].title, 'SMB Signing Disabled');
});

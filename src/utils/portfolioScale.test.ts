import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientSummaries,
  filterAndSortClients,
  getUniqueIndustries,
  paginateItems,
} from './portfolioScale';
import { Audit, ClientOrganization } from '../types/vapt';

function makeScaleDataset(clientCount: number): {
  clients: ClientOrganization[];
  audits: Audit[];
} {
  const industries = ['BFSI', 'Healthcare', 'FinTech', 'SaaS', 'Manufacturing'];
  const clients: ClientOrganization[] = [];
  const audits: Audit[] = [];

  for (let i = 1; i <= clientCount; i++) {
    const id = `cli-${i}`;
    clients.push({
      id,
      name: `Enterprise Corp ${String(i).padStart(3, '0')}`,
      industry: industries[i % industries.length],
      primaryContactName: `CISO ${i}`,
      primaryContactEmail: `ciso${i}@example.com`,
      portalToken: `portal-${i}`,
      headquarters: 'Mumbai',
    });

    audits.push({
      id: `aud-${i}-1`,
      clientId: id,
      title: `Web Portal VAPT ${i}`,
      assessmentType: 'Web Application',
      stage: i % 3 === 0 ? 'Closed' : i % 2 === 0 ? 'Stage 2' : 'Stage 1',
      currentIteration: i % 2 === 0 ? 1 : 0,
      stage1Locked: i % 2 === 0,
      reportVersion: 'v1.0',
      startDate: '2026-11-01',
      leadAuditor: 'Ankit',
      reviewerName: 'Lead',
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
          id: `f-${i}-1`,
          findingCode: `VAPT-${i}-001`,
          assetName: `app${i}.example.com`,
          affectedHosts: [],
          title: 'IDOR Vulnerability',
          severity: i % 4 === 0 ? 'Critical' : 'High',
          cvssVersion: '3.1',
          cvssScore: 8.5,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N',
          stage1Status: 'Open',
          currentStatus: i % 3 === 0 ? 'Closed' : 'Open',
          description: '',
          businessImpact: '',
          stepsToReproduce: '',
          remediation: '',
          pocs: [],
          compliance: {},
          retestHistory: [],
          clientRetestRequest:
            i % 10 === 0
              ? {
                  requestedAt: '2026-12-01',
                  requestedBy: `CISO ${i}`,
                  fixNotes: 'Fixed',
                  pending: true,
                }
              : undefined,
        },
      ],
    });
  }

  return { clients, audits };
}

test('buildClientSummaries aggregates 150 clients accurately in O(C+A)', () => {
  const { clients, audits } = makeScaleDataset(150);
  const summaries = buildClientSummaries(clients, audits, ['cli-42']);

  assert.equal(summaries.length, 150);
  const c42 = summaries.find((s) => s.client.id === 'cli-42')!;
  assert.equal(c42.pinned, true);
  assert.equal(c42.totalAudits, 1);
  assert.equal(c42.closedAuditsCount, 1);
  assert.equal(c42.openCritHighCount, 0);

  const c40 = summaries.find((s) => s.client.id === 'cli-40')!;
  assert.equal(c40.pendingRetestCount, 1);
  assert.equal(c40.openCriticalCount, 1);
});

test('filterAndSortClients floats pinned clients first and filters 150 clients', () => {
  const { clients, audits } = makeScaleDataset(150);
  const summaries = buildClientSummaries(clients, audits, ['cli-150']);

  const retestOnly = filterAndSortClients(summaries, { status: 'retest_pending' });
  assert.equal(retestOnly.length, 15);
  assert.equal(retestOnly[0].client.id, 'cli-150'); // pinned floats first

  const bf = filterAndSortClients(summaries, { industry: 'BFSI' });
  assert.equal(bf.length, 30);

  const search = filterAndSortClients(summaries, { query: 'Enterprise Corp 087' });
  assert.equal(search.length, 1);
  assert.equal(search[0].client.id, 'cli-87');

  assert.equal(getUniqueIndustries(clients).length, 5);
});

test('paginateItems clamps page bounds safely across 150 records', () => {
  const items = Array.from({ length: 150 }, (_, i) => i + 1);
  const p1 = paginateItems(items, 1, 25);
  assert.equal(p1.pageItems.length, 25);
  assert.equal(p1.startIndex, 1);
  assert.equal(p1.endIndex, 25);
  assert.equal(p1.totalPages, 6);

  const overflow = paginateItems(items, 99, 25);
  assert.equal(overflow.page, 6);
  assert.equal(overflow.startIndex, 126);
  assert.equal(overflow.endIndex, 150);

  const empty = paginateItems([], 1, 25);
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);
  assert.equal(empty.totalPages, 1);
});

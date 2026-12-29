import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBurndownSeries,
  computeComplianceHeatmap,
  computeRemediationVelocity,
  getNextFindingIdByKey,
} from './analytics';
import { INITIAL_VAPT_STATE } from '../data/seedData';

test('computeBurndownSeries tracks Stage 1 through Retest iterations monotonically', () => {
  const series = computeBurndownSeries(INITIAL_VAPT_STATE.audits);
  assert.ok(series.length >= 2, 'Expected Stage 1 plus at least one retest iteration');
  assert.equal(series[0].label, 'Stage 1');
  assert.equal(series[0].iteration, 0);
  const total = series[0].totalFindings;
  assert.ok(total > 0);

  for (const pt of series) {
    assert.equal(
      pt.openCount + pt.partiallyFixedCount + pt.closedCount,
      pt.totalFindings,
      'Counts must sum to total findings at every iteration'
    );
  }

  // Final iteration should have more or equal closed findings than Stage 1
  assert.ok(
    series[series.length - 1].closedCount >= series[0].closedCount,
    'Closed count should improve across retest iterations'
  );
});

test('computeComplianceHeatmap aggregates enabled frameworks accurately', () => {
  const rows = computeComplianceHeatmap(INITIAL_VAPT_STATE.audits);
  assert.ok(rows.length >= 2, 'Should produce rows for enabled frameworks like OWASP & CWE');
  const owaspRow = rows.find((r) => r.frameworkId === 'owasp');
  assert.ok(owaspRow, 'OWASP row should be present');
  assert.equal(
    owaspRow.openCount + owaspRow.closedCount,
    owaspRow.totalMapped,
    'Open + Closed must equal totalMapped'
  );
  assert.equal(
    owaspRow.critical + owaspRow.high + owaspRow.medium + owaspRow.lowInfo,
    owaspRow.totalMapped,
    'Severity buckets must sum to totalMapped'
  );
});

test('computeRemediationVelocity calculates MTTR and closure rates', () => {
  const velocity = computeRemediationVelocity(INITIAL_VAPT_STATE.audits);
  assert.ok(velocity.totalCount > 0);
  assert.ok(velocity.closedCount > 0);
  assert.ok(velocity.averageMttrDays !== null && velocity.averageMttrDays >= 1);
  assert.ok(velocity.fastestClosureDays !== null && velocity.fastestClosureDays >= 1);
  assert.equal(
    velocity.overallClosureRatePct,
    Math.round((velocity.closedCount / velocity.totalCount) * 100)
  );
});

test('getNextFindingIdByKey steps safely within bounds', () => {
  const ids = ['f1', 'f2', 'f3'];
  assert.equal(getNextFindingIdByKey(ids, 'f1', 'next'), 'f2');
  assert.equal(getNextFindingIdByKey(ids, 'f3', 'next'), 'f3');
  assert.equal(getNextFindingIdByKey(ids, 'f2', 'prev'), 'f1');
  assert.equal(getNextFindingIdByKey(ids, 'f1', 'prev'), 'f1');
  assert.equal(getNextFindingIdByKey(ids, 'unknown', 'next'), 'f1');
  assert.equal(getNextFindingIdByKey([], 'f1', 'next'), null);
});

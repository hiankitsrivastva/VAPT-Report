import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeFindingTitle,
  partitionLibraryDuplicates,
} from './libraryDuplicate';
import { ReusableLibraryItem } from '../types/vapt';

function makeLibItem(id: string, title: string): ReusableLibraryItem {
  return {
    id,
    title,
    category: 'Web Application',
    severity: 'High',
    cvssVersion: '3.1',
    cvssScore: 7.5,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N',
    description: 'desc',
    businessImpact: 'impact',
    remediation: 'fix',
    compliance: {},
  };
}

test('normalizeFindingTitle ignores case, punctuation, and extra spaces', () => {
  assert.equal(
    normalizeFindingTitle('  SQL Injection (Login Form)! '),
    'sql injection login form'
  );
  assert.equal(
    normalizeFindingTitle('Cross-Site Scripting — Stored'),
    'cross site scripting stored'
  );
});

test('partitionLibraryDuplicates separates matching templates from unique ones', () => {
  const existing = [
    { title: 'SQL Injection (Login Form)' },
    { title: 'Missing Rate Limiting on OTP' },
  ];
  const queued = [
    makeLibItem('1', 'sql injection login form'),
    makeLibItem('2', 'JWT Algorithm Confusion'),
    makeLibItem('3', 'Missing Rate Limiting on OTP!'),
    makeLibItem('4', 'IDOR on Invoice Download'),
  ];

  const result = partitionLibraryDuplicates(queued, existing);
  assert.equal(result.duplicateItems.length, 2);
  assert.equal(result.uniqueItems.length, 2);
  assert.ok(result.duplicateIds.has('1'));
  assert.ok(result.duplicateIds.has('3'));
  assert.deepEqual(
    result.uniqueItems.map((i) => i.id),
    ['2', '4']
  );
});

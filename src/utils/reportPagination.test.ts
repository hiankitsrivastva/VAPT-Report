import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CVSS_RISK_RATING_ROWS,
  buildPaginatedReportPlan,
} from './reportPagination';
import { DEFAULT_REPORT_TEMPLATES } from './reportTemplates';
import { INITIAL_VAPT_STATE } from '../data/seedData';
import { Audit, ReportTemplate } from '../types/vapt';

test('CVSS_RISK_RATING_ROWS defines all 5 standard severities in descending risk order', () => {
  assert.deepEqual(
    CVSS_RISK_RATING_ROWS.map((r) => r.severity),
    ['Critical', 'High', 'Medium', 'Low', 'Info']
  );
  assert.equal(CVSS_RISK_RATING_ROWS[0].scoreRange, '9.0 – 10.0');
  assert.equal(CVSS_RISK_RATING_ROWS[4].scoreRange, '0.0');
});

test('buildPaginatedReportPlan puts each finding on its own page with exact TOC page numbers', () => {
  const formal = DEFAULT_REPORT_TEMPLATES.find((t) => t.id === 'preset-formal-vapt')!;
  const audit = INITIAL_VAPT_STATE.audits[0];
  const plan = buildPaginatedReportPlan(formal, audit);

  assert.equal(plan.pages[0].kind, 'cover');
  assert.equal(plan.pages[0].pageNumber, 1);
  assert.equal(plan.pages[1].kind, 'toc');
  assert.equal(plan.pages[1].pageNumber, 2);

  const findingPages = plan.pages.filter((p) => p.kind === 'finding');
  assert.equal(findingPages.length, audit.findings.length);

  // Finding pages must have strictly consecutive unique page numbers
  for (let i = 1; i < findingPages.length; i++) {
    assert.equal(findingPages[i].pageNumber, findingPages[i - 1].pageNumber + 1);
  }

  // Every TOC entry must match the exact pageNumber of its target page
  for (const entry of plan.tocEntries) {
    const target = plan.pages.find((p) => p.id === entry.id);
    assert.ok(target, `Missing page for TOC entry ${entry.id}`);
    assert.equal(entry.pageNumber, target.pageNumber);
  }

  // Methodology page carries the CVSS risk-rating table
  const methPage = plan.pages.find((p) => p.sectionId === 'methodology');
  assert.ok(methPage?.includeCvssTable);
  assert.equal(plan.totalPages, plan.pages.length);
});

test('buildPaginatedReportPlan handles disabled sections and empty findings gracefully', () => {
  const base = DEFAULT_REPORT_TEMPLATES[0];
  const custom: ReportTemplate = {
    ...base,
    sections: base.sections.map((s) => ({
      ...s,
      enabled: s.id === 'exec-summary' || s.id === 'findings',
    })),
  };
  const emptyAudit: Audit = {
    ...INITIAL_VAPT_STATE.audits[0],
    findings: [],
  };
  const plan = buildPaginatedReportPlan(custom, emptyAudit);

  // TOC + Exec Summary (with CVSS fallback) + Findings Empty Sheet
  assert.equal(plan.pages.length, 3);
  assert.equal(plan.pages[0].kind, 'toc');
  assert.equal(plan.pages[1].includeCvssTable, true);
  assert.equal(plan.pages[2].kind, 'findings-empty');
  assert.equal(plan.pages[2].pageNumber, 3);
});

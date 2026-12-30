import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  ALL_REPORT_SECTION_IDS,
  extractDocxDocumentOutline,
  normalizeExtractedTemplate,
  parseDocxBlocksToTemplate,
  parseDocxXmlToBlocks,
  validateTemplateImportFile,
} from './templateImporter';

test('validateTemplateImportFile accepts PDF and DOCX within size limit and rejects others', () => {
  assert.deepEqual(
    validateTemplateImportFile({ name: 'Acme_VAPT.pdf', size: 1024 }),
    { ok: true, kind: 'pdf' }
  );
  assert.deepEqual(
    validateTemplateImportFile({ name: 'Template.DOCX', size: 2048 }),
    { ok: true, kind: 'docx' }
  );
  assert.equal(
    validateTemplateImportFile({ name: 'report.txt', size: 100 }).ok,
    false
  );
  assert.equal(
    validateTemplateImportFile({ name: 'empty.pdf', size: 0 }).ok,
    false
  );
  assert.equal(
    validateTemplateImportFile({ name: 'huge.pdf', size: 25 * 1024 * 1024 }).ok,
    false
  );
});

test('parseDocxXmlToBlocks extracts styled headings, numbered headings, and decoded paragraphs', () => {
  const xml = `
    <w:document><w:body>
      <w:p>
        <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
        <w:r><w:t>Executive Summary</w:t></w:r>
      </w:p>
      <w:p>
        <w:r><w:t>Prepared for Acme &amp; Co. covering core banking APIs.</w:t></w:r>
      </w:p>
      <w:p>
        <w:r><w:t>2. Testing Methodology</w:t></w:r>
      </w:p>
      <w:p>
        <w:r><w:t>Assessment followed OWASP Top 10 and CVSS v3.1 scoring guidelines.</w:t></w:r>
      </w:p>
    </w:body></w:document>
  `;
  const blocks = parseDocxXmlToBlocks(xml);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].text, 'Executive Summary');
  assert.equal(blocks[1].type, 'paragraph');
  assert.match(blocks[1].text, /Acme & Co\./);
  assert.equal(blocks[2].type, 'heading');
  assert.equal(blocks[2].text, '2. Testing Methodology');
});

test('parseDocxBlocksToTemplate maps detected sections in order and disables unmatched ones', () => {
  const blocks = [
    { type: 'heading' as const, text: '1. Scope & Target Assets', level: 1 },
    {
      type: 'paragraph' as const,
      text: 'The assessment targeted production web portals and REST APIs under PCI-DSS v4.0.',
    },
    { type: 'heading' as const, text: '2. Executive Summary', level: 1 },
    {
      type: 'paragraph' as const,
      text: 'Overall risk posture was rated moderate with remediation guidance included.',
    },
    { type: 'heading' as const, text: '3. Detailed Findings', level: 1 },
    {
      type: 'paragraph' as const,
      text: 'Each finding includes CVSS v3.1 scores, reproduction steps, and remediation.',
    },
  ];

  const { template, matchedCount, notes } = parseDocxBlocksToTemplate(
    blocks,
    'FinTech_Draft_Report.docx',
    'STRICTLY CONFIDENTIAL — DRAFT'
  );

  assert.equal(template.isBuiltIn, false);
  assert.equal(template.category, 'Draft');
  assert.equal(template.includeDraftWatermark, true);
  assert.equal(template.sections.length, ALL_REPORT_SECTION_IDS.length);
  assert.equal(matchedCount, 3);
  assert.equal(template.sections[0].id, 'scope');
  assert.equal(template.sections[1].id, 'exec-summary');
  assert.equal(template.sections[2].id, 'findings');
  assert.equal(template.sections[0].enabled, true);
  assert.equal(template.sections[3].enabled, false);
  assert.ok(template.complianceTags.includes('PCI-DSS v4.0'));
  assert.ok(template.complianceTags.includes('CVSS v3.1'));
  assert.ok(notes.length >= 1);
});

test('normalizeExtractedTemplate deduplicates section IDs and falls back safely when empty', () => {
  const res = normalizeExtractedTemplate(
    {
      name: 'AI Extracted Brief',
      category: 'Executive Brief',
      sections: [
        { id: 'exec-summary', title: 'Board Overview', enabled: true, boilerplate: 'Summary text.' },
        { id: 'exec-summary', title: 'Duplicate', enabled: false, boilerplate: 'Ignored.' },
        { id: 'invalid-id', title: 'Nope', enabled: true, boilerplate: 'Ignored.' },
      ],
    },
    'board.pdf'
  );
  assert.equal(res.template.sections.length, ALL_REPORT_SECTION_IDS.length);
  assert.equal(res.template.sections[0].id, 'exec-summary');
  assert.equal(res.template.sections[0].title, 'Board Overview');
  assert.equal(res.matchedCount, 1);

  const emptyRes = normalizeExtractedTemplate({}, 'blank.pdf');
  assert.equal(emptyRes.template.sections.length, ALL_REPORT_SECTION_IDS.length);
  assert.ok(emptyRes.template.sections.every((s) => s.enabled));
});

test('extractDocxDocumentOutline reads document.xml and header XML from a zipped DOCX buffer', async () => {
  const zip = new JSZip();
  zip.file(
    'word/header1.xml',
    '<w:hdr><w:p><w:r><w:t>CONFIDENTIAL DRAFT</w:t></w:r></w:p></w:hdr>'
  );
  zip.file(
    'word/document.xml',
    `<w:document><w:body>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Executive Summary</w:t></w:r></w:p>
      <w:p><w:r><w:t>This engagement assessed customer onboarding endpoints under OWASP standards.</w:t></w:r></w:p>
    </w:body></w:document>`
  );
  const buffer = await zip.generateAsync({ type: 'arraybuffer' });
  const out = await extractDocxDocumentOutline(buffer);
  assert.equal(out.blocks.length, 2);
  assert.match(out.headerFooterText, /CONFIDENTIAL DRAFT/);
  assert.match(out.outlineText, /## Executive Summary/);
});

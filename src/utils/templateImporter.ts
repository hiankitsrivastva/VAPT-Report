import JSZip from 'jszip';
import {
  ReportSectionId,
  ReportTemplate,
  ReportTemplateCategory,
  ReportTemplateSection,
} from '../types/vapt';
import {
  DEFAULT_REPORT_TEMPLATES,
  REPORT_TEMPLATE_CATEGORIES,
  estimateTemplatePages,
} from './reportTemplates';

export const MAX_TEMPLATE_IMPORT_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_AI_OUTLINE_CHARS = 60000;

export const ALL_REPORT_SECTION_IDS: ReportSectionId[] = [
  'cover',
  'doc-control',
  'exec-summary',
  'methodology',
  'scope',
  'compliance',
  'summary-table',
  'findings',
  'retest-closure',
];

export interface ExtractedTemplatePayload {
  name?: string;
  description?: string;
  category?: string;
  includeDraftWatermark?: boolean;
  includePoCImages?: boolean;
  complianceTags?: string[];
  sections?: Array<{
    id?: string;
    title?: string;
    enabled?: boolean;
    boilerplate?: string;
  }>;
}

export interface ParsedDocxBlock {
  type: 'heading' | 'paragraph';
  text: string;
  level?: number;
}

export interface TemplateImportResult {
  template: ReportTemplate;
  notes: string[];
  matchedCount: number;
}

function getBaseSectionDefaults(): Map<ReportSectionId, ReportTemplateSection> {
  const base = DEFAULT_REPORT_TEMPLATES[0].sections;
  return new Map(base.map((s) => [s.id, { ...s }]));
}

export function cleanFileStemToTemplateName(fileName: string): string {
  const stem = fileName
    .replace(/\.(pdf|docx)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stem) return 'Imported Report Template';
  return stem.slice(0, 72);
}

export function validateTemplateImportFile(file: {
  name: string;
  size: number;
  type?: string;
}): { ok: true; kind: 'pdf' | 'docx' } | { ok: false; error: string } {
  const lowerName = file.name.toLowerCase();
  const isPdf = lowerName.endsWith('.pdf');
  const isDocx = lowerName.endsWith('.docx');

  if (!isPdf && !isDocx) {
    return {
      ok: false,
      error: 'Unsupported file format. Please upload a .pdf or .docx report file.',
    };
  }
  if (file.size === 0) {
    return {
      ok: false,
      error: 'The selected file is empty. Please choose a valid report file.',
    };
  }
  if (file.size > MAX_TEMPLATE_IMPORT_BYTES) {
    return {
      ok: false,
      error: 'File exceeds the 20 MB limit. Please upload a smaller report sample.',
    };
  }
  return { ok: true, kind: isPdf ? 'pdf' : 'docx' };
}

/**
 * Normalizes extracted template JSON (from AI or offline parser) into a safe,
 * complete ReportTemplate containing every valid ReportSectionId exactly once.
 */
export function normalizeExtractedTemplate(
  raw: ExtractedTemplatePayload,
  sourceFileName: string
): TemplateImportResult {
  const defaults = getBaseSectionDefaults();
  const notes: string[] = [];
  const validIdSet = new Set<string>(ALL_REPORT_SECTION_IDS);

  const safeCategory: ReportTemplateCategory =
    typeof raw.category === 'string' &&
    (REPORT_TEMPLATE_CATEGORIES as string[]).includes(raw.category)
      ? (raw.category as ReportTemplateCategory)
      : 'Formal VAPT';

  const seenIds = new Set<ReportSectionId>();
  const normalizedSections: ReportTemplateSection[] = [];
  let matchedCount = 0;

  if (Array.isArray(raw.sections)) {
    for (const sec of raw.sections) {
      if (!sec || typeof sec.id !== 'string' || !validIdSet.has(sec.id)) {
        continue;
      }
      const id = sec.id as ReportSectionId;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const fallback = defaults.get(id)!;
      const enabled = typeof sec.enabled === 'boolean' ? sec.enabled : true;
      if (enabled) matchedCount++;

      const cleanTitle =
        typeof sec.title === 'string' && sec.title.trim()
          ? sec.title.trim().slice(0, 90)
          : fallback.title;
      const cleanBoilerplate =
        typeof sec.boilerplate === 'string' && sec.boilerplate.trim()
          ? sec.boilerplate.trim().slice(0, 2000)
          : fallback.boilerplate;

      normalizedSections.push({
        id,
        title: cleanTitle,
        enabled,
        boilerplate: cleanBoilerplate,
      });
    }
  }

  // If nothing matched, keep all standard sections enabled so the user starts with a usable template
  const hadAnyMatched = normalizedSections.length > 0;
  for (const id of ALL_REPORT_SECTION_IDS) {
    if (!seenIds.has(id)) {
      const fallback = defaults.get(id)!;
      normalizedSections.push({
        ...fallback,
        enabled: !hadAnyMatched,
      });
    }
  }

  if (!hadAnyMatched) {
    matchedCount = ALL_REPORT_SECTION_IDS.length;
    notes.push(
      'No standard section headings were matched; loaded default section order for manual review.'
    );
  } else {
    const missingCount = ALL_REPORT_SECTION_IDS.length - seenIds.size;
    if (missingCount > 0) {
      notes.push(
        `${missingCount} unmatched ${missingCount === 1 ? 'section was' : 'sections were'} added as disabled so you can toggle them on if needed.`
      );
    }
  }

  const safeTags = Array.isArray(raw.complianceTags)
    ? Array.from(
        new Set(
          raw.complianceTags
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.trim().slice(0, 28))
        )
      ).slice(0, 8)
    : [];

  const today = new Date().toISOString().slice(0, 10);
  const safeName =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim().slice(0, 80)
      : cleanFileStemToTemplateName(sourceFileName);
  const safeDescription =
    typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim().slice(0, 300)
      : `Imported from ${sourceFileName}. Review section order, toggles, and boilerplate before saving.`;

  const template: ReportTemplate = {
    id: `tpl-import-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: safeName,
    description: safeDescription,
    category: safeCategory,
    isBuiltIn: false,
    includeDraftWatermark:
      typeof raw.includeDraftWatermark === 'boolean'
        ? raw.includeDraftWatermark
        : safeCategory === 'Draft',
    includePoCImages:
      typeof raw.includePoCImages === 'boolean'
        ? raw.includePoCImages
        : safeCategory !== 'Executive Brief',
    complianceTags: safeTags,
    estimatedPages: 10,
    updatedAt: today,
    sections: normalizedSections,
  };
  template.estimatedPages = estimateTemplatePages(template);

  return { template, notes, matchedCount };
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Pure XML parser for OOXML word/document.xml paragraphs and headings.
 * Works in both browser and Node.js without relying on DOMParser.
 */
export function parseDocxXmlToBlocks(xmlText: string): ParsedDocxBlock[] {
  const blocks: ParsedDocxBlock[] = [];
  const paragraphRegex = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let pMatch: RegExpExecArray | null;

  while ((pMatch = paragraphRegex.exec(xmlText)) !== null) {
    const pInner = pMatch[1];

    // Check style & outline level for heading detection
    let headingLevel: number | undefined;
    const styleMatch = pInner.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/i);
    if (styleMatch) {
      const styleVal = styleMatch[1];
      const hNumMatch = styleVal.match(/^(?:Heading|Heading\s*|Title|H)(\d)$/i);
      if (hNumMatch) {
        headingLevel = parseInt(hNumMatch[1], 10);
      } else if (/^(?:Title|Subtitle)$/i.test(styleVal)) {
        headingLevel = 1;
      } else if (/heading/i.test(styleVal)) {
        headingLevel = 2;
      }
    }
    if (headingLevel === undefined) {
      const outlineMatch = pInner.match(/<w:outlineLvl\b[^>]*w:val="(\d+)"/i);
      if (outlineMatch) {
        const lvl = parseInt(outlineMatch[1], 10);
        if (lvl >= 0 && lvl <= 5) headingLevel = lvl + 1;
      }
    }

    // Collect text runs (<w:t>...</w:t>) and tabs/line breaks cleanly
    const tokenRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g;
    let tMatch: RegExpExecArray | null;
    const parts: string[] = [];
    while ((tMatch = tokenRegex.exec(pInner)) !== null) {
      if (tMatch[1] !== undefined) {
        parts.push(decodeXmlEntities(tMatch[1]));
      } else if (tMatch[0].startsWith('<w:tab')) {
        parts.push(' ');
      } else {
        parts.push('\n');
      }
    }

    const text = parts.join('').replace(/[ \t]+/g, ' ').trim();
    if (!text) continue;

    // Also treat short numbered chapter lines like "1. Executive Summary" as headings
    const looksLikeNumberedHeading =
      text.length <= 72 &&
      !/[.!?]$/.test(text) &&
      /^(?:\d+(?:\.\d+)*\.?\s+)[A-Z][A-Za-z0-9 &/:,()-]{2,64}$/.test(text);

    if (headingLevel !== undefined || looksLikeNumberedHeading) {
      blocks.push({
        type: 'heading',
        text,
        level: headingLevel ?? 2,
      });
    } else {
      blocks.push({
        type: 'paragraph',
        text,
      });
    }
  }

  return blocks;
}

const SECTION_HEADING_PATTERNS: Array<{
  id: ReportSectionId;
  regex: RegExp;
}> = [
  {
    id: 'doc-control',
    regex: /\b(document control|revision history|version history|document history|approval|sign[- ]?off table|distribution list)\b/i,
  },
  {
    id: 'exec-summary',
    regex: /\b(executive summary|management summary|overview|key takeaways|high[- ]level summary)\b/i,
  },
  {
    id: 'methodology',
    regex: /\b(methodology|testing approach|assessment approach|rules of engagement|testing standards|approach)\b/i,
  },
  {
    id: 'scope',
    regex: /\b(scope|target assets?|in[- ]scope|asset inventory|systems? tested|target applications?|targets?)\b/i,
  },
  {
    id: 'compliance',
    regex: /\b(compliance|regulatory|framework mapping|standard mapping|gap matrix|owasp mapping|pci[- ]dss|iso\s*27001|nist|soc\s*2)\b/i,
  },
  {
    id: 'summary-table',
    regex: /\b(summary of findings|findings summary|vulnerability summary|risk matrix|summary table|risk overview|severity distribution)\b/i,
  },
  {
    id: 'retest-closure',
    regex: /\b(retest|remediation verification|closure|safe[- ]to[- ]host|attestation|certificate|conclusion|verification status)\b/i,
  },
  {
    id: 'findings',
    regex: /\b(detailed findings|technical findings|vulnerabilities|observations|security findings|findings|proof of concept)\b/i,
  },
  {
    id: 'cover',
    regex: /\b(cover|title page|engagement metadata|prepared for)\b/i,
  },
];

function matchHeadingToSectionId(text: string): ReportSectionId | null {
  for (const rule of SECTION_HEADING_PATTERNS) {
    if (rule.regex.test(text)) return rule.id;
  }
  return null;
}

const COMPLIANCE_TAG_DETECTORS: Array<{ tag: string; regex: RegExp }> = [
  { tag: 'OWASP', regex: /\bowasp\b/i },
  { tag: 'CVSS v3.1', regex: /\bcvss\s*v?3(\.1)?\b/i },
  { tag: 'CVSS v4.0', regex: /\bcvss\s*v?4(\.0)?\b/i },
  { tag: 'CWE / MITRE', regex: /\b(cwe-\d+|mitre|att&ck)\b/i },
  { tag: 'PCI-DSS v4.0', regex: /\bpci[- ]?dss\b/i },
  { tag: 'ISO 27001:2022', regex: /\biso(\/iec)?\s*27001\b/i },
  { tag: 'CERT-In', regex: /\bcert[- ]?in\b/i },
  { tag: 'NIST 800-53', regex: /\bnist(\s*800[- ]?53|\s*csf)?\b/i },
  { tag: 'SOC 2', regex: /\bsoc\s*2\b/i },
];

/**
 * Pure offline mapper converting parsed DOCX blocks into a normalized ReportTemplate.
 */
export function parseDocxBlocksToTemplate(
  blocks: ParsedDocxBlock[],
  sourceFileName: string,
  headerFooterText = ''
): TemplateImportResult {
  const fullText = [
    headerFooterText,
    ...blocks.slice(0, 300).map((b) => b.text),
  ].join('\n');

  const detectedOrder: ReportSectionId[] = [];
  const sectionTitles = new Map<ReportSectionId, string>();
  const sectionParas = new Map<ReportSectionId, string[]>();

  let currentId: ReportSectionId | null = null;
  const coverLeadLines: string[] = [];

  for (const block of blocks) {
    if (block.type === 'heading') {
      const matched = matchHeadingToSectionId(block.text);
      if (matched) {
        currentId = matched;
        if (!detectedOrder.includes(matched)) {
          detectedOrder.push(matched);
          sectionTitles.set(
            matched,
            block.text.replace(/^\d+(?:\.\d+)*\.?\s*/, '').trim()
          );
          sectionParas.set(matched, []);
        }
        continue;
      }
      // Unrecognized heading closes current paragraph collection only if it looks top-level
      if ((block.level ?? 2) <= 1) {
        currentId = null;
      }
      continue;
    }

    if (currentId) {
      const list = sectionParas.get(currentId) || [];
      const totalChars = list.reduce((sum, s) => sum + s.length, 0);
      if (totalChars < 600 && block.text.length >= 20) {
        list.push(block.text);
        sectionParas.set(currentId, list);
      }
    } else if (detectedOrder.length === 0 && coverLeadLines.length < 3) {
      if (block.text.length >= 16 && block.text.length <= 280) {
        coverLeadLines.push(block.text);
      }
    }
  }

  // Always include cover first if opening text was found and cover wasn't explicitly titled
  if (coverLeadLines.length > 0 && !detectedOrder.includes('cover')) {
    detectedOrder.unshift('cover');
    sectionParas.set('cover', coverLeadLines);
  }

  const lowerAll = `${sourceFileName} ${fullText}`.toLowerCase();
  let category: ReportTemplateCategory = 'Formal VAPT';
  if (/\b(closure certificate|safe[- ]to[- ]host|closure attestation)\b/i.test(lowerAll)) {
    category = 'Closure Certificate';
  } else if (/\b(working draft|draft report|pre[- ]retest draft|\bdraft\b)\b/i.test(headerFooterText + ' ' + sourceFileName)) {
    category = 'Draft';
  } else if (/\b(executive brief|board brief|ciso brief)\b/i.test(lowerAll)) {
    category = 'Executive Brief';
  } else if (/\b(compliance annex|gap matrix|regulatory annex)\b/i.test(lowerAll)) {
    category = 'Compliance Annex';
  }

  const includeDraftWatermark =
    category === 'Draft' || /\bdraft\b/i.test(headerFooterText);

  const includePoCImages =
    category !== 'Executive Brief' || /\b(screenshot|poc|proof of concept|evidence)\b/i.test(lowerAll);

  const complianceTags = COMPLIANCE_TAG_DETECTORS.filter((d) =>
    d.regex.test(fullText)
  ).map((d) => d.tag);

  const defaults = getBaseSectionDefaults();
  const sections = detectedOrder.map((id) => {
    const fallback = defaults.get(id)!;
    const paras = sectionParas.get(id) || [];
    return {
      id,
      title: sectionTitles.get(id) || fallback.title,
      enabled: true,
      boilerplate: paras.length > 0 ? paras.join('\n\n') : fallback.boilerplate,
    };
  });

  return normalizeExtractedTemplate(
    {
      name: cleanFileStemToTemplateName(sourceFileName),
      description: `Offline-parsed from ${sourceFileName}. Review detected section order, toggles, and boilerplate before saving.`,
      category,
      includeDraftWatermark,
      includePoCImages,
      complianceTags,
      sections,
    },
    sourceFileName
  );
}

/**
 * Extracts structured heading/paragraph blocks plus header/footer text from a .docx file
 * locally in the browser using JSZip.
 */
export async function extractDocxDocumentOutline(
  file: Blob | ArrayBuffer
): Promise<{
  blocks: ParsedDocxBlock[];
  outlineText: string;
  headerFooterText: string;
}> {
  const zip = await JSZip.loadAsync(file);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error(
      'Invalid .docx file: could not find word/document.xml inside the archive.'
    );
  }

  const docXml = await docFile.async('string');
  const blocks = parseDocxXmlToBlocks(docXml);

  const hfParts: string[] = [];
  const hfNames = Object.keys(zip.files).filter((name) =>
    /^word\/(?:header|footer)\d*\.xml$/i.test(name)
  );
  for (const name of hfNames.slice(0, 6)) {
    const f = zip.file(name);
    if (!f) continue;
    const xml = await f.async('string');
    const hfBlocks = parseDocxXmlToBlocks(xml);
    for (const b of hfBlocks) {
      if (b.text && !hfParts.includes(b.text)) {
        hfParts.push(b.text);
      }
    }
  }

  const headerFooterText = hfParts.join(' | ').slice(0, 2000);

  const lines: string[] = [];
  if (headerFooterText) {
    lines.push(`[HEADER/FOOTER] ${headerFooterText}`);
  }
  for (const b of blocks) {
    if (b.type === 'heading') {
      lines.push(`\n## ${b.text}`);
    } else {
      lines.push(b.text);
    }
  }

  const outlineText = lines.join('\n').slice(0, MAX_AI_OUTLINE_CHARS);
  return { blocks, outlineText, headerFooterText };
}

/**
 * Reads a Blob/File as a raw base64 string (without the data URL prefix).
 */
export function readFileAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file bytes.'));
    reader.readAsDataURL(file);
  });
}

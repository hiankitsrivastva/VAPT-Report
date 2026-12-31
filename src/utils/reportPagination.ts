import {
  Audit,
  Finding,
  ReportSectionId,
  ReportTemplate,
  ReportTemplateSection,
  SeverityLevel,
} from '../types/vapt';

export interface CvssRiskRatingRow {
  severity: SeverityLevel;
  scoreRange: string;
  responseSla: string;
  definition: string;
}

export const CVSS_RISK_RATING_ROWS: CvssRiskRatingRow[] = [
  {
    severity: 'Critical',
    scoreRange: '9.0 – 10.0',
    responseSla: 'Immediate (24–72 hrs)',
    definition:
      'Remotely exploitable compromise of core systems, sensitive data, or full administrative control with minimal or no attacker prerequisites.',
  },
  {
    severity: 'High',
    scoreRange: '7.0 – 8.9',
    responseSla: 'Urgent (7 days)',
    definition:
      'Significant unauthorized access, privilege escalation, or material data exposure that severely impacts confidentiality, integrity, or availability.',
  },
  {
    severity: 'Medium',
    scoreRange: '4.0 – 6.9',
    responseSla: 'Standard (30 days)',
    definition:
      'Limited impact or requires specific conditions such as user interaction or authenticated privileges to exploit.',
  },
  {
    severity: 'Low',
    scoreRange: '0.1 – 3.9',
    responseSla: 'Planned (60–90 days)',
    definition:
      'Minor security weakness or defense-in-depth hardening gap with low likelihood or minimal standalone business impact.',
  },
  {
    severity: 'Info',
    scoreRange: '0.0',
    responseSla: 'Best Practice',
    definition:
      'Informational observation, configuration note, or hygiene recommendation without direct exploitable impact.',
  },
];

export type ReportPageKind =
  | 'cover'
  | 'toc'
  | 'section'
  | 'finding'
  | 'findings-empty';

export interface ReportPageDescriptor {
  id: string;
  pageNumber: number; // 1-based page number matching TOC and footer
  kind: ReportPageKind;
  title: string;
  sectionId?: ReportSectionId;
  section?: ReportTemplateSection;
  chapterNumber?: number;
  finding?: Finding;
  findingIndex?: number; // 0-based within audit.findings
  findingCount?: number;
  includeCvssTable?: boolean;
  includeDocControl?: boolean;
}

export interface TocEntry {
  id: string;
  label: string;
  pageNumber: number;
  level: 1 | 2;
  severity?: SeverityLevel;
  code?: string;
}

export interface PaginatedReportPlan {
  pages: ReportPageDescriptor[];
  tocEntries: TocEntry[];
  totalPages: number;
}

/**
 * Builds a deterministic A4 page plan from a report template and audit.
 * Guarantees exact 1-based TOC page numbers and places every individual
 * vulnerability finding on its own dedicated A4 page.
 */
export function buildPaginatedReportPlan(
  template: ReportTemplate,
  audit?: Audit | null
): PaginatedReportPlan {
  const enabled = template.sections.filter((s) => s.enabled);
  const pages: ReportPageDescriptor[] = [];
  const tocEntries: TocEntry[] = [];

  if (enabled.length === 0) {
    return { pages: [], tocEntries: [], totalPages: 0 };
  }

  const coverSec = enabled.find((s) => s.id === 'cover');
  const docControlSec = enabled.find((s) => s.id === 'doc-control');
  const hasMethodology = enabled.some((s) => s.id === 'methodology');
  const bodySections = enabled.filter(
    (s) => s.id !== 'cover' && s.id !== 'doc-control'
  );

  // Page 1: Branded Cover Sheet (when cover section is enabled)
  if (coverSec) {
    pages.push({
      id: 'page-cover',
      pageNumber: pages.length + 1,
      kind: 'cover',
      title: template.name || 'VAPT Report',
      sectionId: 'cover',
      section: coverSec,
    });
  }

  // Page 2: Document Control & Auto-Generated Table of Contents
  if (docControlSec || bodySections.length > 0) {
    const tocPageNum = pages.length + 1;
    pages.push({
      id: 'page-toc',
      pageNumber: tocPageNum,
      kind: 'toc',
      title: docControlSec ? docControlSec.title : 'Table of Contents',
      sectionId: 'doc-control',
      section: docControlSec,
      includeDocControl: Boolean(docControlSec),
    });
  }

  // Body chapters in template order
  let chapterNum = 1;
  for (const sec of bodySections) {
    if (sec.id === 'findings') {
      const currentChapter = chapterNum++;
      const findingsList = audit?.findings || [];
      if (findingsList.length === 0) {
        const pageNum = pages.length + 1;
        pages.push({
          id: 'page-findings-empty',
          pageNumber: pageNum,
          kind: 'findings-empty',
          title: sec.title,
          sectionId: 'findings',
          section: sec,
          chapterNumber: currentChapter,
          findingCount: 0,
        });
        tocEntries.push({
          id: 'page-findings-empty',
          label: `${currentChapter}. ${sec.title}`,
          pageNumber: pageNum,
          level: 1,
        });
      } else {
        const firstFindingPageNum = pages.length + 1;
        tocEntries.push({
          id: `page-finding-${findingsList[0].id}`,
          label: `${currentChapter}. ${sec.title} (${findingsList.length})`,
          pageNumber: firstFindingPageNum,
          level: 1,
        });

        findingsList.forEach((finding, idx) => {
          const pageId = `page-finding-${finding.id}`;
          const pageNum = pages.length + 1;
          pages.push({
            id: pageId,
            pageNumber: pageNum,
            kind: 'finding',
            title: `${finding.findingCode}: ${finding.title}`,
            sectionId: 'findings',
            section: sec,
            chapterNumber: currentChapter,
            finding,
            findingIndex: idx,
            findingCount: findingsList.length,
          });
          tocEntries.push({
            id: pageId,
            label: `${currentChapter}.${idx + 1} ${finding.title}`,
            code: finding.findingCode,
            severity: finding.severity,
            pageNumber: pageNum,
            level: 2,
          });
        });
      }
      continue;
    }

    const currentChapter = chapterNum++;
    const pageId = `page-sec-${sec.id}`;
    const pageNum = pages.length + 1;
    // Show CVSS Risk-Rating table on Methodology sheet if enabled, otherwise on Executive Summary sheet
    const includeCvssTable =
      sec.id === 'methodology' ||
      (sec.id === 'exec-summary' && !hasMethodology);

    pages.push({
      id: pageId,
      pageNumber: pageNum,
      kind: 'section',
      title: sec.title,
      sectionId: sec.id,
      section: sec,
      chapterNumber: currentChapter,
      includeCvssTable,
    });
    tocEntries.push({
      id: pageId,
      label: `${currentChapter}. ${sec.title}`,
      pageNumber: pageNum,
      level: 1,
    });
  }

  return {
    pages,
    tocEntries,
    totalPages: pages.length,
  };
}

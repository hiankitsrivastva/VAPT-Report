import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  HeadingLevel,
  PageBreak,
  ShadingType,
  ImageRun,
  Header,
  Footer,
} from 'docx';
import * as XLSX from 'xlsx';
import {
  Audit,
  ClientOrganization,
  BrandingSettings,
  Finding,
  PoCEvidence,
  ReportTemplate,
  SeverityLevel,
} from '../types/vapt';
import { computeClosureReadiness, getContextualOwaspLabel } from './cvss';
import { buildTemplateTokenMap, resolveTemplateTokens } from './reportTemplates';

import { SEVERITY_HEX } from './severityColors';

export type WordTemplateType = 'draft' | 'formal' | 'closure';

function severityColorHex(severity: SeverityLevel): string {
  return SEVERITY_HEX[severity] || SEVERITY_HEX.Info;
}

export async function rasterizePoCToDataUrl(poc: PoCEvidence): Promise<string> {
  const sourceUrl = poc.originalDataUrl || poc.dataUrl;
  if (typeof document === 'undefined' || !sourceUrl) {
    return sourceUrl || '';
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const w = img.naturalWidth || 840;
      const h = img.naturalHeight || 340;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(sourceUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);

      // Draw annotations non-destructively from source image
      if (poc.annotations && poc.annotations.length > 0) {
        for (const ann of poc.annotations) {
          const rx = (ann.x / 100) * w;
          const ry = (ann.y / 100) * h;
          const rw = (ann.w / 100) * w;
          const rh = (ann.h / 100) * h;

          if (ann.type === 'redact') {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(rx, ry, rw, rh);
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2;
            ctx.strokeRect(rx, ry, rw, rh);
            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 11px monospace';
            ctx.fillText(
              '[REDACTED PII / SECRET]',
              rx + 6,
              ry + Math.min(Math.max(rh - 6, 14), 16)
            );
          } else if (ann.type === 'blur') {
            // True pixelation blur redaction (safe & deterministic across browsers)
            const sw = Math.max(2, Math.round(rw));
            const sh = Math.max(2, Math.round(rh));
            const off = document.createElement('canvas');
            const pixelFactor = 10;
            off.width = Math.max(2, Math.round(sw / pixelFactor));
            off.height = Math.max(2, Math.round(sh / pixelFactor));
            const octx = off.getContext('2d');
            if (octx) {
              octx.drawImage(canvas, rx, ry, sw, sh, 0, 0, off.width, off.height);
              ctx.save();
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(off, 0, 0, off.width, off.height, rx, ry, sw, sh);
              ctx.restore();
            }
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(rx, ry, rw, rh);
          } else if (ann.type === 'arrow') {
            const x2 = ((ann.x2 ?? ann.x + 12) / 100) * w;
            const y2 = ((ann.y2 ?? ann.y + 8) / 100) * h;
            const angle = Math.atan2(y2 - ry, x2 - rx);
            const headLen = 14;

            ctx.save();
            ctx.strokeStyle = '#dc2626';
            ctx.fillStyle = '#dc2626';
            ctx.lineWidth = 3.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(x2, y2);
            ctx.lineTo(
              x2 - headLen * Math.cos(angle - Math.PI / 6),
              y2 - headLen * Math.sin(angle - Math.PI / 6)
            );
            ctx.lineTo(
              x2 - headLen * Math.cos(angle + Math.PI / 6),
              y2 - headLen * Math.sin(angle + Math.PI / 6)
            );
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          } else if (ann.type === 'step') {
            const radius = 14;
            ctx.save();
            ctx.beginPath();
            ctx.arc(rx, ry, radius, 0, Math.PI * 2);
            ctx.fillStyle = '#dc2626';
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 13px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(ann.stepNumber ?? 1), rx, ry + 0.5);
            ctx.restore();
          } else {
            // highlight
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
            ctx.strokeRect(rx, ry, rw, rh);
            if (ann.label) {
              ctx.fillStyle = '#ef4444';
              ctx.fillRect(rx, Math.max(0, ry - 18), Math.min(Math.max(rw, 120), 190), 18);
              ctx.fillStyle = '#ffffff';
              ctx.font = 'bold 11px sans-serif';
              ctx.fillText(ann.label, rx + 4, Math.max(13, ry - 5));
            }
          }
        }
      }

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(sourceUrl);
    img.src = sourceUrl;
  });
}

async function dataUrlToPngUint8Array(
  poc: PoCEvidence
): Promise<Uint8Array | null> {
  try {
    const pngDataUrl = await rasterizePoCToDataUrl(poc);
    const match = pngDataUrl.match(/^data:image\/png;base64,(.+)$/);
    if (!match) return null;
    const binary = atob(match[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function logoDataUrlToDocxImage(
  dataUrl?: string
): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  if (!dataUrl || typeof document === 'undefined') return null;
  try {
    const pngInfo = await new Promise<{
      pngUrl: string;
      w: number;
      h: number;
    } | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const srcW = img.naturalWidth || 160;
        const srcH = img.naturalHeight || 56;
        const scale = Math.min(1, 130 / srcW, 44 / srcH);
        const w = Math.max(24, Math.round(srcW * scale));
        const h = Math.max(16, Math.round(srcH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = srcW;
        canvas.height = srcH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, srcW, srcH);
        resolve({ pngUrl: canvas.toDataURL('image/png'), w, h });
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
    if (!pngInfo) return null;
    const match = pngInfo.pngUrl.match(/^data:image\/png;base64,(.+)$/);
    if (!match) return null;
    const binary = atob(match[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { data: bytes, width: pngInfo.w, height: pngInfo.h };
  } catch {
    return null;
  }
}

async function buildDualLogoCoverTable(
  branding: BrandingSettings,
  client: ClientOrganization
): Promise<Table | null> {
  const [firmImg, clientImg] = await Promise.all([
    logoDataUrlToDocxImage(branding.logoDataUrl),
    logoDataUrlToDocxImage(client.logoDataUrl),
  ]);
  if (!firmImg && !clientImg) return null;

  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const borders = {
    top: noBorder,
    bottom: { style: BorderStyle.SINGLE, size: 6, color: 'E2E8F0' },
    left: noBorder,
    right: noBorder,
  };

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders,
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 40, after: 120 },
                children: firmImg
                  ? [
                      new ImageRun({
                        data: firmImg.data,
                        transformation: {
                          width: firmImg.width,
                          height: firmImg.height,
                        },
                        type: 'png',
                      }),
                    ]
                  : [
                      new TextRun({
                        text: branding.auditFirmName,
                        bold: true,
                        size: 22,
                        color: '0F172A',
                      }),
                    ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 40, after: 120 },
                children: clientImg
                  ? [
                      new ImageRun({
                        data: clientImg.data,
                        transformation: {
                          width: clientImg.width,
                          height: clientImg.height,
                        },
                        type: 'png',
                      }),
                    ]
                  : [
                      new TextRun({
                        text: client.name,
                        bold: true,
                        size: 22,
                        color: '334155',
                      }),
                    ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function makeCell(
  text: string,
  opts?: {
    bold?: boolean;
    fillHex?: string;
    colorHex?: string;
    widthPct?: number;
  }
): TableCell {
  return new TableCell({
    width: opts?.widthPct
      ? { size: opts.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    shading: opts?.fillHex
      ? { fill: opts.fillHex, type: ShadingType.CLEAR, color: 'auto' }
      : undefined,
    children: [
      new Paragraph({
        spacing: { before: 80, after: 80 },
        children: [
          new TextRun({
            text: text || '—',
            bold: opts?.bold ?? false,
            color: opts?.colorHex ?? '0F172A',
            size: 20,
          }),
        ],
      }),
    ],
  });
}

function buildComplianceSummaryLines(
  finding: Finding,
  audit: Audit
): string[] {
  const s = audit.complianceSettings;
  const c = finding.compliance || {};
  const lines: string[] = [];
  if (s.cvss) {
    lines.push(
      `CVSS v${finding.cvssVersion}: ${finding.cvssScore.toFixed(1)} (${
        finding.severity
      }) — ${finding.cvssVector}`
    );
  }
  if (s.owasp && c.owasp) {
    lines.push(`${getContextualOwaspLabel(audit.assessmentType)}: ${c.owasp}`);
  }
  if (s.cweMitre) {
    if (c.cweId) lines.push(`CWE: ${c.cweId}`);
    if (c.cveId) lines.push(`CVE: ${c.cveId}`);
    if (c.mitreAttack) lines.push(`MITRE ATT&CK: ${c.mitreAttack}`);
  }
  if (s.certIn && c.certInCategory) {
    lines.push(`CERT-In Guideline Alignment: ${c.certInCategory}`);
  }
  if (s.iso27001 && c.iso27001) {
    lines.push(`ISO/IEC 27001:2022: ${c.iso27001}`);
  }
  if (s.pciDss && c.pciDss) {
    lines.push(`PCI-DSS v4.0: ${c.pciDss}`);
  }
  if (s.nist80053 && c.nist80053) {
    lines.push(`NIST SP 800-53 / CSF: ${c.nist80053}`);
  }
  if (s.soc2 && c.soc2) {
    lines.push(`SOC 2 Trust Criteria: ${c.soc2}`);
  }
  return lines;
}

export async function generateWordReportDocx(
  audit: Audit,
  client: ClientOrganization,
  branding: BrandingSettings,
  templateType: WordTemplateType,
  customTemplate?: ReportTemplate
): Promise<void> {
  const readiness = computeClosureReadiness(
    audit.findings,
    audit.riskAcceptedOverride
  );
  const today = new Date().toISOString().slice(0, 10);

  const severityCounts: Record<SeverityLevel, number> = {
    Critical: 0,
    High: 0,
    Medium: 0,
    Low: 0,
    Info: 0,
  };
  for (const f of audit.findings) {
    severityCounts[f.severity] = (severityCounts[f.severity] || 0) + 1;
  }

  const children: (Paragraph | Table)[] = [];
  const dualLogoTable = await buildDualLogoCoverTable(branding, client);

  if (customTemplate) {
    const tokenMap = buildTemplateTokenMap(audit, client, branding, today);
    const activeSections = customTemplate.sections.filter((s) => s.enabled);
    const isDraftMode =
      customTemplate.includeDraftWatermark ||
      customTemplate.category === 'Draft';
    const isClosureMode = customTemplate.category === 'Closure Certificate';
    const includePoCs = customTemplate.includePoCImages;

    let headingIndex = 1;
    const nextHeading = (title: string): Paragraph =>
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 320, after: 140 },
        children: [
          new TextRun({ text: `${headingIndex++}. ${title}`, bold: true }),
        ],
      });

    const boilerplatePara = (raw: string): Paragraph | null => {
      const resolved = resolveTemplateTokens(raw, tokenMap).trim();
      if (!resolved) return null;
      return new Paragraph({
        spacing: { before: 40, after: 140 },
        children: [
          new TextRun({ text: resolved, size: 21, color: '334155' }),
        ],
      });
    };

    for (const sec of activeSections) {
      if (sec.id === 'cover') {
        if (dualLogoTable) {
          children.push(dualLogoTable);
        }
        if (isDraftMode) {
          children.push(
            new Paragraph({
              spacing: { before: 200, after: 200 },
              children: [
                new TextRun({
                  text: ' [ DRAFT — WORKING REVIEW DOCUMENT ONLY ] ',
                  bold: true,
                  color: 'FFFFFF',
                  shading: {
                    type: ShadingType.CLEAR,
                    fill: 'B45309',
                    color: 'auto',
                  },
                  size: 26,
                }),
              ],
            })
          );
        } else if (isClosureMode) {
          children.push(
            new Paragraph({
              spacing: { before: 200, after: 200 },
              children: [
                new TextRun({
                  text: ' [ CONFIRMATORY VULNERABILITY CLOSURE & CLEARANCE REPORT ] ',
                  bold: true,
                  color: 'FFFFFF',
                  shading: {
                    type: ShadingType.CLEAR,
                    fill: '15803D',
                    color: 'auto',
                  },
                  size: 24,
                }),
              ],
            })
          );
        } else {
          children.push(
            new Paragraph({
              spacing: { before: 200, after: 200 },
              children: [
                new TextRun({
                  text: ` ${branding.documentClassification} `,
                  bold: true,
                  color: 'FFFFFF',
                  shading: {
                    type: ShadingType.CLEAR,
                    fill: '0F172A',
                    color: 'auto',
                  },
                  size: 22,
                }),
              ],
            })
          );
        }

        children.push(
          new Paragraph({
            spacing: { before: 360, after: 100 },
            children: [
              new TextRun({
                text: branding.auditFirmName.toUpperCase(),
                bold: true,
                color: '475569',
                size: 24,
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 80, after: 180 },
            children: [
              new TextRun({
                text: `${customTemplate.name}: ${audit.title}`,
                bold: true,
                color: '0F172A',
                size: 42,
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 60, after: 180 },
            children: [
              new TextRun({
                text: `Prepared for: ${client.name} (${client.industry})`,
                bold: true,
                color: '334155',
                size: 26,
              }),
            ],
          })
        );

        const coverNote = boilerplatePara(sec.boilerplate);
        if (coverNote) children.push(coverNote);

        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('Client Organization', { bold: true, fillHex: 'F1F5F9', widthPct: 35 }),
                  makeCell(`${client.name} — ${client.headquarters}`, { widthPct: 65 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Assessment Title & Type', { bold: true, fillHex: 'F1F5F9' }),
                  makeCell(`${audit.title} (${audit.assessmentType})`),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Template & Version', { bold: true, fillHex: 'F1F5F9' }),
                  makeCell(`${customTemplate.name} (${customTemplate.category}) — ${audit.reportVersion}`),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Lifecycle Stage', { bold: true, fillHex: 'F1F5F9' }),
                  makeCell(
                    `${audit.stage}${
                      audit.currentIteration > 0
                        ? ` — Retest Iteration #${audit.currentIteration}`
                        : ' (Baseline Assessment)'
                    }`
                  ),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Lead Security Auditor', { bold: true, fillHex: 'F1F5F9' }),
                  makeCell(`${audit.leadAuditor} (Reviewed by: ${audit.reviewerName})`),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Document Issue Date', { bold: true, fillHex: 'F1F5F9' }),
                  makeCell(today),
                ],
              }),
            ],
          }),
          new Paragraph({ children: [new PageBreak()] })
        );
      } else if (sec.id === 'doc-control') {
        children.push(nextHeading(sec.title));
        const bp = boilerplatePara(sec.boilerplate);
        if (bp) children.push(bp);

        const revisionRows: TableRow[] = [
          new TableRow({
            children: [
              makeCell('Version', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 16 }),
              makeCell('Date', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 19 }),
              makeCell('Author', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 25 }),
              makeCell('Milestone Description', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 40 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('v1.0'),
              makeCell(audit.stage1DeliveryDate || audit.startDate),
              makeCell(audit.leadAuditor),
              makeCell('Stage 1 Initial VAPT Assessment Report & Baseline Tracker'),
            ],
          }),
        ];
        for (const iter of audit.iterations) {
          revisionRows.push(
            new TableRow({
              children: [
                makeCell(`v2.${iter.iterationNumber}`),
                makeCell(iter.completedAt || iter.startedAt),
                makeCell(iter.leadTester),
                makeCell(`${iter.title}: ${iter.notes}`),
              ],
            })
          );
        }
        if (isClosureMode) {
          revisionRows.push(
            new TableRow({
              children: [
                makeCell('v3.0-CLOSURE', { bold: true }),
                makeCell(audit.closureDate || today, { bold: true }),
                makeCell(branding.signatoryName, { bold: true }),
                makeCell('Confirmatory Closure Verification Issued', { bold: true }),
              ],
            })
          );
        }
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: revisionRows,
          })
        );
      } else if (sec.id === 'exec-summary') {
        children.push(nextHeading(sec.title));
        const bp = boilerplatePara(sec.boilerplate);
        if (bp) children.push(bp);
        if (audit.executiveSummaryText?.trim()) {
          children.push(
            new Paragraph({
              spacing: { before: 40, after: 160 },
              children: [
                new TextRun({ text: audit.executiveSummaryText, size: 21 }),
              ],
            })
          );
        }
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('Critical', { bold: true, fillHex: SEVERITY_HEX.Critical, colorHex: 'FFFFFF' }),
                  makeCell('High', { bold: true, fillHex: SEVERITY_HEX.High, colorHex: 'FFFFFF' }),
                  makeCell('Medium', { bold: true, fillHex: SEVERITY_HEX.Medium, colorHex: 'FFFFFF' }),
                  makeCell('Low', { bold: true, fillHex: SEVERITY_HEX.Low, colorHex: 'FFFFFF' }),
                  makeCell('Info', { bold: true, fillHex: SEVERITY_HEX.Info, colorHex: 'FFFFFF' }),
                  makeCell('Closure Progress', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF' }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell(`${severityCounts.Critical}`, { bold: true }),
                  makeCell(`${severityCounts.High}`, { bold: true }),
                  makeCell(`${severityCounts.Medium}`, { bold: true }),
                  makeCell(`${severityCounts.Low}`, { bold: true }),
                  makeCell(`${severityCounts.Info}`, { bold: true }),
                  makeCell(
                    `${readiness.closedCount} / ${readiness.total} Closed (${readiness.percentage}%)`,
                    { bold: true }
                  ),
                ],
              }),
            ],
          })
        );
      } else if (sec.id === 'methodology') {
        children.push(nextHeading(sec.title));
        const bp = boilerplatePara(sec.boilerplate);
        if (bp) children.push(bp);
        if (audit.methodologySummary?.trim()) {
          children.push(
            new Paragraph({
              spacing: { before: 40, after: 140 },
              children: [
                new TextRun({ text: audit.methodologySummary, size: 20, color: '334155' }),
              ],
            })
          );
        }
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('Critical (9.0–10.0)', { bold: true, fillHex: SEVERITY_HEX.Critical, colorHex: 'FFFFFF' }),
                  makeCell('High (7.0–8.9)', { bold: true, fillHex: SEVERITY_HEX.High, colorHex: 'FFFFFF' }),
                  makeCell('Medium (4.0–6.9)', { bold: true, fillHex: SEVERITY_HEX.Medium, colorHex: 'FFFFFF' }),
                  makeCell('Low (0.1–3.9)', { bold: true, fillHex: SEVERITY_HEX.Low, colorHex: 'FFFFFF' }),
                  makeCell('Info (0.0)', { bold: true, fillHex: SEVERITY_HEX.Info, colorHex: 'FFFFFF' }),
                ],
              }),
            ],
          })
        );
      } else if (sec.id === 'scope') {
        children.push(nextHeading(sec.title));
        const bp = boilerplatePara(sec.boilerplate);
        if (bp) children.push(bp);
        const scopeRows: TableRow[] = [
          new TableRow({
            children: [
              makeCell('Identifier', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 40 }),
              makeCell('Type', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 22 }),
              makeCell('Environment', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 18 }),
              makeCell('Criticality', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 20 }),
            ],
          }),
        ];
        for (const asset of audit.scopeAssets.slice(0, 50)) {
          scopeRows.push(
            new TableRow({
              children: [
                makeCell(asset.identifier),
                makeCell(asset.assetType),
                makeCell(asset.environment),
                makeCell(asset.criticality),
              ],
            })
          );
        }
        if (audit.scopeAssets.length === 0) {
          scopeRows.push(
            new TableRow({
              children: [
                makeCell('No explicit scope assets recorded', { colorHex: '64748B' }),
                makeCell('—'),
                makeCell('—'),
                makeCell('—'),
              ],
            })
          );
        }
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: scopeRows,
          })
        );
      } else if (sec.id === 'compliance') {
        children.push(nextHeading(sec.title));
        const bp = boilerplatePara(sec.boilerplate);
        if (bp) children.push(bp);
        const s = audit.complianceSettings;
        const enabledStandards = [
          s.cvss ? 'CVSS v3.1 / v4.0' : null,
          s.owasp ? getContextualOwaspLabel(audit.assessmentType) : null,
          s.cweMitre ? 'CWE / CVE / MITRE ATT&CK' : null,
          s.certIn ? 'CERT-In Directives' : null,
          s.iso27001 ? 'ISO/IEC 27001:2022' : null,
          s.pciDss ? 'PCI-DSS v4.0' : null,
          s.nist80053 ? 'NIST SP 800-53' : null,
          s.soc2 ? 'SOC 2 Trust Criteria' : null,
        ].filter(Boolean) as string[];
        children.push(
          new Paragraph({
            spacing: { before: 40, after: 140 },
            children: [
              new TextRun({
                text: `Active Standards: ${enabledStandards.join(' · ') || 'Standard CVSS'}`,
                bold: true,
                size: 20,
                color: '0F172A',
              }),
            ],
          })
        );
      } else if (sec.id === 'summary-table') {
        children.push(nextHeading(sec.title));
        const bp = boilerplatePara(sec.boilerplate);
        if (bp) children.push(bp);
        const summaryHeader = new TableRow({
          children: [
            makeCell('ID', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 12 }),
            makeCell('Vulnerability Title', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 33 }),
            makeCell('Target Asset', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 20 }),
            makeCell('Severity', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 13 }),
            makeCell('Retests', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 10 }),
            makeCell('Status', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 12 }),
          ],
        });
        const sRows = audit.findings.map(
          (f) =>
            new TableRow({
              children: [
                makeCell(f.findingCode, { bold: true }),
                makeCell(f.title),
                makeCell(
                  f.affectedHosts.length > 1
                    ? `${f.assetName} (${f.affectedHosts.length} hosts)`
                    : f.assetName
                ),
                makeCell(`${f.severity} (${f.cvssScore.toFixed(1)})`, {
                  bold: true,
                  colorHex: severityColorHex(f.severity),
                }),
                makeCell(`${f.retestHistory.length}`),
                makeCell(f.currentStatus, {
                  bold: true,
                  colorHex: f.currentStatus === 'Closed' ? '15803D' : 'B45309',
                }),
              ],
            })
        );
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [summaryHeader, ...sRows],
          })
        );
      } else if (sec.id === 'findings') {
        const currentNum = headingIndex;
        children.push(nextHeading(sec.title));
        const bp = boilerplatePara(sec.boilerplate);
        if (bp) children.push(bp);

        for (let i = 0; i < audit.findings.length; i++) {
          const f = audit.findings[i];
          const compLines = buildComplianceSummaryLines(f, audit);
          children.push(
            new Paragraph({
              heading: HeadingLevel.HEADING_2,
              pageBreakBefore: true,
              spacing: { before: 120, after: 100 },
              children: [
                new TextRun({
                  text: `${currentNum}.${i + 1} [${f.findingCode}] ${f.title}`,
                  bold: true,
                  color: '0F172A',
                }),
              ],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    makeCell('Severity & CVSS', { bold: true, fillHex: 'F8FAFC', widthPct: 25 }),
                    makeCell(
                      `${f.severity.toUpperCase()} — CVSS v${f.cvssVersion}: ${f.cvssScore.toFixed(1)} (${f.cvssVector})`,
                      { bold: true, colorHex: severityColorHex(f.severity), widthPct: 75 }
                    ),
                  ],
                }),
                new TableRow({
                  children: [
                    makeCell('Status Progression', { bold: true, fillHex: 'F8FAFC' }),
                    makeCell(`Stage 1: ${f.stage1Status} → Current: ${f.currentStatus}`, { bold: true }),
                  ],
                }),
                new TableRow({
                  children: [
                    makeCell('Compliance', { bold: true, fillHex: 'F8FAFC' }),
                    makeCell(compLines.join(' | ')),
                  ],
                }),
              ],
            }),
            new Paragraph({
              spacing: { before: 120, after: 40 },
              children: [new TextRun({ text: 'Technical Description', bold: true, size: 21 })],
            }),
            new Paragraph({
              spacing: { before: 20, after: 100 },
              children: [new TextRun({ text: f.description, size: 20 })],
            }),
            new Paragraph({
              spacing: { before: 80, after: 40 },
              children: [new TextRun({ text: 'Business Impact', bold: true, size: 21 })],
            }),
            new Paragraph({
              spacing: { before: 20, after: 100 },
              children: [new TextRun({ text: f.businessImpact, size: 20 })],
            }),
            new Paragraph({
              spacing: { before: 80, after: 40 },
              children: [new TextRun({ text: 'Recommended Remediation', bold: true, size: 21 })],
            }),
            new Paragraph({
              spacing: { before: 20, after: 120 },
              children: [new TextRun({ text: f.remediation, size: 20 })],
            })
          );

          if (includePoCs && f.pocs && f.pocs.length > 0) {
            for (const poc of f.pocs) {
              const pngBytes = await dataUrlToPngUint8Array(poc);
              if (pngBytes) {
                children.push(
                  new Paragraph({
                    spacing: { before: 60, after: 30 },
                    children: [
                      new ImageRun({
                        data: pngBytes,
                        transformation: { width: 490, height: 200 },
                        type: 'png',
                      }),
                    ],
                  })
                );
              }
              children.push(
                new Paragraph({
                  spacing: { before: 10, after: 100 },
                  children: [
                    new TextRun({
                      text: `Figure: ${poc.caption}`,
                      italics: true,
                      color: '475569',
                      size: 18,
                    }),
                  ],
                })
              );
            }
          }
        }
      } else if (sec.id === 'retest-closure') {
        children.push(nextHeading(sec.title));
        const bp = boilerplatePara(sec.boilerplate);
        if (bp) children.push(bp);

        if (isClosureMode) {
          const certId = `CERT-${audit.id.toUpperCase().slice(0, 12)}-${today.replace(/-/g, '')}`;
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    makeCell('Certificate No.', { bold: true, fillHex: 'F1F5F9', widthPct: 35 }),
                    makeCell(certId, { bold: true, colorHex: '15803D', widthPct: 65 }),
                  ],
                }),
                new TableRow({
                  children: [
                    makeCell('Verified Remediation Posture', { bold: true, fillHex: 'F1F5F9' }),
                    makeCell(
                      `${readiness.closedCount}/${readiness.total} Closed (${readiness.percentage}%) across ${audit.iterations.length} Retest Cycle(s)`,
                      { bold: true, colorHex: '15803D' }
                    ),
                  ],
                }),
                new TableRow({
                  children: [
                    makeCell('Authorized Signatory', { bold: true, fillHex: 'F1F5F9' }),
                    makeCell(`${branding.signatoryName} — ${branding.signatoryTitle}`, { bold: true }),
                  ],
                }),
                new TableRow({
                  children: [
                    makeCell('Practice Reference', { bold: true, fillHex: 'F1F5F9' }),
                    makeCell(branding.certInEmpanelledId),
                  ],
                }),
              ],
            })
          );
        } else {
          for (const iter of audit.iterations) {
            children.push(
              new Paragraph({
                spacing: { before: 60, after: 60 },
                children: [
                  new TextRun({
                    text: `• ${iter.title} (${iter.completedAt || iter.startedAt}) — ${iter.leadTester}: ${iter.notes}`,
                    size: 20,
                  }),
                ],
              })
            );
          }
          if (audit.iterations.length === 0) {
            children.push(
              new Paragraph({
                spacing: { before: 40, after: 100 },
                children: [
                  new TextRun({
                    text: 'No Stage 2 retesting iterations have been recorded yet.',
                    italics: true,
                    color: '64748B',
                    size: 20,
                  }),
                ],
              })
            );
          }
        }
      }
    }

    const customDoc = new Document({
      sections: [
        {
          headers: {
            default: new Header({
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [
                    new TextRun({
                      text: isDraftMode
                        ? `DRAFT — FOR REVIEW ONLY | ${client.name} — ${audit.title}`
                        : `${branding.documentClassification} | ${client.name} — ${audit.title}`,
                      size: 16,
                      color: '64748B',
                    }),
                  ],
                }),
              ],
            }),
          },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: branding.confidentialityFooter,
                      size: 16,
                      color: '64748B',
                    }),
                  ],
                }),
              ],
            }),
          },
          children:
            children.length > 0
              ? children
              : [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: `${customTemplate.name} — No sections enabled.`,
                      }),
                    ],
                  }),
                ],
        },
      ],
    });

    const blob = await Packer.toBlob(customDoc);
    const safeTitle = audit.title.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safeTpl = customTemplate.name
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 32);
    const snapshotTag = audit.reportVersion.includes('SNAPSHOT')
      ? `_Retest${audit.currentIteration}_SNAPSHOT`
      : '';
    const filename = `${client.name.replace(/[^a-zA-Z0-9]+/g, '_')}_${safeTitle}_${safeTpl}${snapshotTag}_${today}.docx`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  // =========================================================================
  // 1. COVER PAGE (Custom tailored per Template Type)
  // =========================================================================
  if (dualLogoTable) {
    children.push(dualLogoTable);
  }
  if (templateType === 'draft') {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 200 },
        children: [
          new TextRun({
            text: ' [ DRAFT — WORKING REVIEW DOCUMENT ONLY ] ',
            bold: true,
            color: 'FFFFFF',
            shading: {
              type: ShadingType.CLEAR,
              fill: 'D97706',
              color: 'auto',
            },
            size: 28,
          }),
        ],
      })
    );
  } else if (templateType === 'closure') {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 200 },
        children: [
          new TextRun({
            text: ' [ CONFIRMATORY VULNERABILITY CLOSURE & CLEARANCE REPORT ] ',
            bold: true,
            color: 'FFFFFF',
            shading: {
              type: ShadingType.CLEAR,
              fill: '15803D',
              color: 'auto',
            },
            size: 26,
          }),
        ],
      })
    );
  } else {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 200 },
        children: [
          new TextRun({
            text: ` ${branding.documentClassification} `,
            bold: true,
            color: 'FFFFFF',
            shading: {
              type: ShadingType.CLEAR,
              fill: '0F172A',
              color: 'auto',
            },
            size: 22,
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { before: 400, after: 120 },
      children: [
        new TextRun({
          text: branding.auditFirmName.toUpperCase(),
          bold: true,
          color: '0284C7',
          size: 24,
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 100, after: 200 },
      children: [
        new TextRun({
          text:
            templateType === 'closure'
              ? `Final VAPT Closure Report & Safe-to-Host Certificate: ${audit.title}`
              : templateType === 'draft'
              ? `Working Draft VAPT Assessment Review: ${audit.title}`
              : `Vulnerability Assessment & Penetration Testing Report: ${audit.title}`,
          bold: true,
          color: '0F172A',
          size: 44,
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 100, after: 400 },
      children: [
        new TextRun({
          text: `Prepared for: ${client.name} (${client.industry})`,
          bold: true,
          color: '334155',
          size: 28,
        }),
      ],
    })
  );

  // Cover Metadata Table
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            makeCell('Client Organization', { bold: true, fillHex: 'F1F5F9', widthPct: 35 }),
            makeCell(`${client.name} — ${client.headquarters}`, { widthPct: 65 }),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Assessment Title & Type', { bold: true, fillHex: 'F1F5F9' }),
            makeCell(`${audit.title} (${audit.assessmentType})`),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Audit Lifecycle Stage', { bold: true, fillHex: 'F1F5F9' }),
            makeCell(
              `${audit.stage}${
                audit.currentIteration > 0
                  ? ` — Retest Iteration #${audit.currentIteration}`
                  : ' (Baseline Assessment)'
              }`
            ),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Report Template & Version', { bold: true, fillHex: 'F1F5F9' }),
            makeCell(
              `${templateType.toUpperCase()} TEMPLATE — ${audit.reportVersion}`
            ),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Lead Security Auditor', { bold: true, fillHex: 'F1F5F9' }),
            makeCell(`${audit.leadAuditor} (Reviewed by: ${audit.reviewerName})`),
          ],
        }),
        new TableRow({
          children: [
            makeCell('CERT-In / Practice Reference', { bold: true, fillHex: 'F1F5F9' }),
            makeCell(branding.certInEmpanelledId),
          ],
        }),
        new TableRow({
          children: [
            makeCell('Document Issue Date', { bold: true, fillHex: 'F1F5F9' }),
            makeCell(today),
          ],
        }),
      ],
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // =========================================================================
  // 2. DOCUMENT CONTROL & EXECUTIVE SUMMARY
  // =========================================================================
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 200, after: 160 },
      children: [new TextRun({ text: '1. Document Control & Revision History', bold: true })],
    })
  );

  const revisionRows: TableRow[] = [
    new TableRow({
      children: [
        makeCell('Version', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 15 }),
        makeCell('Date', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 20 }),
        makeCell('Author', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 25 }),
        makeCell('Milestone Description', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 40 }),
      ],
    }),
    new TableRow({
      children: [
        makeCell('v1.0'),
        makeCell(audit.stage1DeliveryDate || audit.startDate),
        makeCell(audit.leadAuditor),
        makeCell('Stage 1 Initial VAPT Assessment Report & Baseline Tracker'),
      ],
    }),
  ];

  for (const iter of audit.iterations) {
    revisionRows.push(
      new TableRow({
        children: [
          makeCell(`v2.${iter.iterationNumber}`),
          makeCell(iter.completedAt || iter.startedAt),
          makeCell(iter.leadTester),
          makeCell(`${iter.title}: ${iter.notes}`),
        ],
      })
    );
  }

  if (templateType === 'closure') {
    revisionRows.push(
      new TableRow({
        children: [
          makeCell('v3.0-CLOSURE', { bold: true }),
          makeCell(audit.closureDate || today, { bold: true }),
          makeCell(branding.signatoryName, { bold: true }),
          makeCell('100% Vulnerability Remediation Verified — Final Closure Report Issued', {
            bold: true,
          }),
        ],
      })
    );
  }

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: revisionRows,
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 360, after: 160 },
      children: [new TextRun({ text: '2. Executive Summary & Posture Overview', bold: true })],
    }),
    new Paragraph({
      spacing: { before: 80, after: 200 },
      children: [new TextRun({ text: audit.executiveSummaryText, size: 22 })],
    }),
    new Paragraph({
      spacing: { before: 80, after: 200 },
      children: [
        new TextRun({
          text: `Methodology & Scope Alignment: ${audit.methodologySummary}`,
          size: 21,
          color: '334155',
        }),
      ],
    })
  );

  // Severity & Remediation Distribution Table
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            makeCell('Critical', { bold: true, fillHex: SEVERITY_HEX.Critical, colorHex: 'FFFFFF' }),
            makeCell('High', { bold: true, fillHex: SEVERITY_HEX.High, colorHex: 'FFFFFF' }),
            makeCell('Medium', { bold: true, fillHex: SEVERITY_HEX.Medium, colorHex: 'FFFFFF' }),
            makeCell('Low', { bold: true, fillHex: SEVERITY_HEX.Low, colorHex: 'FFFFFF' }),
            makeCell('Info', { bold: true, fillHex: SEVERITY_HEX.Info, colorHex: 'FFFFFF' }),
            makeCell('Closure Progress', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF' }),
          ],
        }),
        new TableRow({
          children: [
            makeCell(`${severityCounts.Critical}`, { bold: true }),
            makeCell(`${severityCounts.High}`, { bold: true }),
            makeCell(`${severityCounts.Medium}`, { bold: true }),
            makeCell(`${severityCounts.Low}`, { bold: true }),
            makeCell(`${severityCounts.Info}`, { bold: true }),
            makeCell(
              `${readiness.closedCount} / ${readiness.total} Closed (${readiness.percentage}%)`,
              { bold: true }
            ),
          ],
        }),
      ],
    })
  );

  // =========================================================================
  // 3. VULNERABILITY SUMMARY / CLOSURE MATRIX TABLE
  // =========================================================================
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 360, after: 160 },
      children: [
        new TextRun({
          text:
            templateType === 'closure'
              ? '3. Complete Vulnerability Remediation & Closure Matrix'
              : '3. Summary Table of Findings',
          bold: true,
        }),
      ],
    })
  );

  const summaryHeaderRow = new TableRow({
    children: [
      makeCell('ID', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 12 }),
      makeCell('Vulnerability Title', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 33 }),
      makeCell('Target Asset / Hosts', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 20 }),
      makeCell('Initial Severity', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 13 }),
      makeCell('Retests Taken', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 10 }),
      makeCell('Current Status', { bold: true, fillHex: '0F172A', colorHex: 'FFFFFF', widthPct: 12 }),
    ],
  });

  const summaryRows = audit.findings.map(
    (f) =>
      new TableRow({
        children: [
          makeCell(f.findingCode, { bold: true }),
          makeCell(f.title),
          makeCell(
            f.affectedHosts.length > 1
              ? `${f.assetName} (${f.affectedHosts.length} hosts)`
              : f.assetName
          ),
          makeCell(`${f.severity} (${f.cvssScore.toFixed(1)})`, {
            bold: true,
            colorHex: severityColorHex(f.severity),
          }),
          makeCell(`${f.retestHistory.length} iteration(s)`),
          makeCell(
            f.closureDate ? `${f.currentStatus} (${f.closureDate})` : f.currentStatus,
            {
              bold: true,
              colorHex: f.currentStatus === 'Closed' ? '15803D' : 'B45309',
            }
          ),
        ],
      })
  );

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [summaryHeaderRow, ...summaryRows],
    }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // =========================================================================
  // 4. DETAILED TECHNICAL FINDINGS (OR CLOSURE EVIDENCE APPENDIX)
  // =========================================================================
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 200, after: 200 },
      children: [
        new TextRun({
          text:
            templateType === 'closure'
              ? '4. Confirmatory Retest Evidence Appendix'
              : '4. Detailed Technical Findings & Proof of Concept Evidence',
          bold: true,
        }),
      ],
    })
  );

  for (let i = 0; i < audit.findings.length; i++) {
    const f = audit.findings[i];
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        pageBreakBefore: true,
        spacing: { before: 120, after: 120 },
        children: [
          new TextRun({
            text: `4.${i + 1} [${f.findingCode}] ${f.title}`,
            bold: true,
            color: '0F172A',
          }),
        ],
      })
    );

    const complianceLines = buildComplianceSummaryLines(f, audit);

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell('Severity & CVSS', { bold: true, fillHex: 'F8FAFC', widthPct: 25 }),
              makeCell(
                `${f.severity.toUpperCase()} — CVSS v${f.cvssVersion}: ${f.cvssScore.toFixed(
                  1
                )} (${f.cvssVector})`,
                { bold: true, colorHex: severityColorHex(f.severity), widthPct: 75 }
              ),
            ],
          }),
          new TableRow({
            children: [
              makeCell('Status Progression', { bold: true, fillHex: 'F8FAFC' }),
              makeCell(
                `Stage 1: ${f.stage1Status} → Current: ${f.currentStatus}${
                  f.closureDate ? ` (Closed on ${f.closureDate})` : ''
                }`,
                { bold: true }
              ),
            ],
          }),
          new TableRow({
            children: [
              makeCell('Target Asset / Hosts', { bold: true, fillHex: 'F8FAFC' }),
              makeCell(
                f.affectedHosts.length > 0
                  ? `${f.assetName} — Affected Hosts (${f.affectedHosts.length}): ${f.affectedHosts
                      .slice(0, 18)
                      .map((h) => h.ipOrUrl)
                      .join(', ')}${
                      f.affectedHosts.length > 18
                        ? ` ... (+${f.affectedHosts.length - 18} more hosts)`
                        : ''
                    }`
                  : f.assetName
              ),
            ],
          }),
          new TableRow({
            children: [
              makeCell('Compliance Standards', { bold: true, fillHex: 'F8FAFC' }),
              makeCell(complianceLines.join(' | ')),
            ],
          }),
        ],
      })
    );

    if (templateType === 'draft') {
      children.push(
        new Paragraph({
          spacing: { before: 140, after: 100 },
          children: [
            new TextRun({
              text: `[DRAFT REVIEWER / CLIENT DISCUSSION NOTE]: ${
                f.reviewerRemarks ||
                'Please verify asset owner assignment and target remediation SLA prior to locking Stage 1 report.'
              }`,
              italics: true,
              bold: true,
              color: 'B45309',
            }),
          ],
        })
      );
    }

    children.push(
      new Paragraph({
        spacing: { before: 160, after: 60 },
        children: [new TextRun({ text: 'Technical Description', bold: true, size: 22 })],
      }),
      new Paragraph({
        spacing: { before: 40, after: 120 },
        children: [new TextRun({ text: f.description, size: 20 })],
      }),
      new Paragraph({
        spacing: { before: 120, after: 60 },
        children: [new TextRun({ text: 'Business & Security Impact', bold: true, size: 22 })],
      }),
      new Paragraph({
        spacing: { before: 40, after: 120 },
        children: [new TextRun({ text: f.businessImpact, size: 20 })],
      }),
      new Paragraph({
        spacing: { before: 120, after: 60 },
        children: [new TextRun({ text: 'Steps to Reproduce', bold: true, size: 22 })],
      }),
      new Paragraph({
        spacing: { before: 40, after: 120 },
        children: [new TextRun({ text: f.stepsToReproduce || 'Refer to numbered PoC screenshots below.', size: 20 })],
      }),
      new Paragraph({
        spacing: { before: 120, after: 60 },
        children: [new TextRun({ text: 'Recommended Remediation', bold: true, size: 22 })],
      }),
      new Paragraph({
        spacing: { before: 40, after: 140 },
        children: [new TextRun({ text: f.remediation, size: 20 })],
      })
    );

    // Embed Stage 1 PoC Screenshots
    if (f.pocs && f.pocs.length > 0) {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 80 },
          children: [
            new TextRun({
              text: `Proof of Concept Evidence (${f.pocs.length} Screenshot(s))`,
              bold: true,
              size: 22,
            }),
          ],
        })
      );

      for (const poc of f.pocs) {
        const pngBytes = await dataUrlToPngUint8Array(poc);
        if (pngBytes) {
          children.push(
            new Paragraph({
              spacing: { before: 80, after: 40 },
              children: [
                new ImageRun({
                  data: pngBytes,
                  transformation: { width: 490, height: 200 },
                  type: 'png',
                }),
              ],
            })
          );
        }
        children.push(
          new Paragraph({
            spacing: { before: 20, after: 120 },
            children: [
              new TextRun({
                text: `Figure: ${poc.caption}`,
                italics: true,
                color: '475569',
                size: 18,
              }),
            ],
          })
        );
      }
    }

    // Retest History & Confirmatory PoCs
    if (f.retestHistory && f.retestHistory.length > 0) {
      children.push(
        new Paragraph({
          spacing: { before: 140, after: 80 },
          children: [
            new TextRun({
              text: 'Stage 2 Confirmatory Retesting History',
              bold: true,
              color: '0284C7',
              size: 22,
            }),
          ],
        })
      );

      for (const rt of f.retestHistory) {
        children.push(
          new Paragraph({
            spacing: { before: 60, after: 60 },
            children: [
              new TextRun({
                text: `• Retest #${rt.iterationNumber} (${rt.date}) — Status: ${rt.status} — Tester: ${rt.testerName}`,
                bold: true,
                size: 20,
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 20, after: 80 },
            children: [
              new TextRun({
                text: `Remarks: ${rt.testerRemarks}`,
                size: 19,
              }),
            ],
          })
        );

        for (const rtpoc of rt.pocs || []) {
          const pngBytes = await dataUrlToPngUint8Array(rtpoc);
          if (pngBytes) {
            children.push(
              new Paragraph({
                spacing: { before: 60, after: 40 },
                children: [
                  new ImageRun({
                    data: pngBytes,
                    transformation: { width: 490, height: 200 },
                    type: 'png',
                  }),
                ],
              })
            );
          }
          children.push(
            new Paragraph({
              spacing: { before: 20, after: 100 },
              children: [
                new TextRun({
                  text: `Confirmatory Figure: ${rtpoc.caption}`,
                  italics: true,
                  color: '15803D',
                  size: 18,
                }),
              ],
            })
          );
        }
      }
    }
  }

  // =========================================================================
  // 5. FORMAL VULNERABILITY CLOSURE / SAFE-TO-HOST CERTIFICATE PAGE
  // =========================================================================
  if (templateType === 'closure') {
    const certId = `CERT-${audit.id.toUpperCase().slice(0, 12)}-${today.replace(/-/g, '')}`;
    children.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 300, after: 120 },
        children: [
          new TextRun({
            text: branding.auditFirmName.toUpperCase(),
            bold: true,
            color: '0284C7',
            size: 26,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 200 },
        children: [
          new TextRun({
            text: 'VULNERABILITY CLOSURE & SAFE-TO-HOST CLEARANCE CERTIFICATE',
            bold: true,
            color: '0F172A',
            size: 36,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: 280 },
        children: [
          new TextRun({
            text: `Certificate No: ${certId} | Practice Ref: ${branding.certInEmpanelledId}`,
            bold: true,
            color: '15803D',
            size: 22,
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 140, after: 200 },
        children: [
          new TextRun({
            text: `This is to formally certify that ${branding.auditFirmName} conducted a comprehensive ${audit.assessmentType} security assessment and subsequent confirmatory retesting of "${audit.title}" for ${client.name}. All security vulnerabilities identified during Stage 1 initial assessment (${readiness.total} findings total) have been remediated and verified as CLOSED (${readiness.closedCount} Closed, ${readiness.riskAcceptedCount} Risk Accepted) as of ${audit.closureDate || today}.`,
            size: 22,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell('Certified Client Organization', { bold: true, fillHex: 'F1F5F9', widthPct: 35 }),
              makeCell(client.name, { bold: true, widthPct: 65 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('Certified Scope / Target URLs & Assets', { bold: true, fillHex: 'F1F5F9' }),
              makeCell(
                audit.scopeAssets
                  .slice(0, 10)
                  .map((s) => s.identifier)
                  .join(', ') +
                  (audit.scopeAssets.length > 10
                    ? ` (+${audit.scopeAssets.length - 10} additional in-scope assets)`
                    : '')
              ),
            ],
          }),
          new TableRow({
            children: [
              makeCell('Final Remediation Posture', { bold: true, fillHex: 'F1F5F9' }),
              makeCell(
                `100% Closed (${readiness.closedCount}/${readiness.total} Findings Remediated across ${audit.iterations.length} Retest Iterations)`,
                { bold: true, colorHex: '15803D' }
              ),
            ],
          }),
          new TableRow({
            children: [
              makeCell('Authorized Signatory', { bold: true, fillHex: 'F1F5F9' }),
              makeCell(`${branding.signatoryName} — ${branding.signatoryTitle}`, { bold: true }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('Certificate Issue Date', { bold: true, fillHex: 'F1F5F9' }),
              makeCell(audit.closureDate || today, { bold: true }),
            ],
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text:
                      templateType === 'draft'
                        ? `DRAFT — FOR REVIEW ONLY | ${client.name} — ${audit.title}`
                        : `${branding.documentClassification} | ${client.name} — ${audit.title}`,
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: branding.confidentialityFooter,
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeTitle = audit.title.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const snapshotTag = audit.reportVersion.includes('SNAPSHOT')
    ? `_Retest${audit.currentIteration}_SNAPSHOT`
    : '';
  const filename = `${client.name.replace(/[^a-zA-Z0-9]+/g, '_')}_${safeTitle}_${templateType.toUpperCase()}${snapshotTag}_${today}.docx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates multi-sheet Excel Tracker (.xlsx):
 * - Sheet 1: Dashboard Summary
 * - Sheet 2: Vulnerability Tracker (with dynamic Stage 1 + Retest 1..N columns)
 * - Sheet 3: Asset Scope Inventory (with finding counts per host)
 */
export function generateExcelTrackerXlsx(
  audit: Audit,
  client: ClientOrganization,
  branding: BrandingSettings
): void {
  const wb = XLSX.utils.book_new();
  const readiness = computeClosureReadiness(
    audit.findings,
    audit.riskAcceptedOverride
  );

  // Determine maximum retest iteration across the audit
  const maxIter = Math.max(
    audit.currentIteration,
    audit.iterations.length,
    ...audit.findings.map((f) =>
      f.retestHistory.reduce((m, r) => Math.max(m, r.iterationNumber), 0)
    )
  );

  // -------------------------------------------------------------------------
  // Sheet 1: Dashboard Summary
  // -------------------------------------------------------------------------
  const sevCounts: Record<SeverityLevel, { total: number; open: number; closed: number }> = {
    Critical: { total: 0, open: 0, closed: 0 },
    High: { total: 0, open: 0, closed: 0 },
    Medium: { total: 0, open: 0, closed: 0 },
    Low: { total: 0, open: 0, closed: 0 },
    Info: { total: 0, open: 0, closed: 0 },
  };

  for (const f of audit.findings) {
    sevCounts[f.severity].total++;
    if (f.currentStatus === 'Closed') sevCounts[f.severity].closed++;
    else sevCounts[f.severity].open++;
  }

  const dashboardAoA: (string | number)[][] = [
    ['AEGISVAPT — ENTERPRISE VULNERABILITY ASSESSMENT & RETESTING TRACKER'],
    ['Classification', branding.documentClassification],
    ['Client Organization', client.name],
    ['Audit Title', audit.title],
    ['Assessment Type', audit.assessmentType],
    ['Current Lifecycle Stage', `${audit.stage} (Retest Iteration #${audit.currentIteration})`],
    ['Report Version', audit.reportVersion],
    ['Lead Security Auditor', audit.leadAuditor],
    ['Total In-Scope Assets', audit.scopeAssets.length],
    ['Closure Readiness', `${readiness.closedCount} / ${readiness.total} Closed (${readiness.percentage}%)`],
    [],
    ['SEVERITY DISTRIBUTION & REMEDIATION SUMMARY'],
    ['Severity Level', 'Total Identified (Stage 1)', 'Currently Open / Partial', 'Verified Closed'],
    ['Critical', sevCounts.Critical.total, sevCounts.Critical.open, sevCounts.Critical.closed],
    ['High', sevCounts.High.total, sevCounts.High.open, sevCounts.High.closed],
    ['Medium', sevCounts.Medium.total, sevCounts.Medium.open, sevCounts.Medium.closed],
    ['Low', sevCounts.Low.total, sevCounts.Low.open, sevCounts.Low.closed],
    ['Info', sevCounts.Info.total, sevCounts.Info.open, sevCounts.Info.closed],
    ['TOTAL', readiness.total, readiness.total - readiness.closedCount, readiness.closedCount],
  ];

  const wsDashboard = XLSX.utils.aoa_to_sheet(dashboardAoA);
  wsDashboard['!cols'] = [{ wch: 30 }, { wch: 28 }, { wch: 28 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsDashboard, 'Dashboard Summary');

  // -------------------------------------------------------------------------
  // Sheet 2: Vulnerability Tracker
  // -------------------------------------------------------------------------
  const cs = audit.complianceSettings;
  const trackerHeader: string[] = [
    'Finding ID',
    'Primary Asset / Group',
    'Affected Hosts Count',
    'Affected IPs / URLs',
    'Vulnerability Title',
    'Severity',
  ];

  if (cs.cvss) {
    trackerHeader.push('CVSS Score', 'CVSS Vector');
  }
  if (cs.owasp) {
    trackerHeader.push(getContextualOwaspLabel(audit.assessmentType));
  }
  if (cs.cweMitre) {
    trackerHeader.push('CWE / CVE / MITRE ATT&CK');
  }
  if (cs.certIn) {
    trackerHeader.push('CERT-In Guideline Category');
  }
  if (cs.iso27001) {
    trackerHeader.push('ISO 27001:2022');
  }
  if (cs.pciDss) {
    trackerHeader.push('PCI-DSS v4.0');
  }
  if (cs.nist80053) {
    trackerHeader.push('NIST 800-53 / CSF');
  }
  if (cs.soc2) {
    trackerHeader.push('SOC 2');
  }

  trackerHeader.push(
    'Technical Description',
    'Business Impact',
    'Steps to Reproduce',
    'Actionable Remediation',
    'Stage 1 Status'
  );

  for (let iter = 1; iter <= maxIter; iter++) {
    trackerHeader.push(`Retest ${iter} Status & Remarks`);
  }

  trackerHeader.push('Final Status', 'Closure Date');

  const trackerRows: (string | number)[][] = [trackerHeader];

  for (const f of audit.findings) {
    const row: (string | number)[] = [
      f.findingCode,
      f.assetName,
      f.affectedHosts.length || 1,
      f.affectedHosts.map((h) => h.ipOrUrl).join(', ') || f.assetName,
      f.title,
      f.severity,
    ];

    if (cs.cvss) {
      row.push(f.cvssScore, f.cvssVector);
    }
    if (cs.owasp) {
      row.push(f.compliance.owasp || '—');
    }
    if (cs.cweMitre) {
      row.push(
        [f.compliance.cweId, f.compliance.cveId, f.compliance.mitreAttack]
          .filter(Boolean)
          .join(' | ') || '—'
      );
    }
    if (cs.certIn) {
      row.push(f.compliance.certInCategory || '—');
    }
    if (cs.iso27001) {
      row.push(f.compliance.iso27001 || '—');
    }
    if (cs.pciDss) {
      row.push(f.compliance.pciDss || '—');
    }
    if (cs.nist80053) {
      row.push(f.compliance.nist80053 || '—');
    }
    if (cs.soc2) {
      row.push(f.compliance.soc2 || '—');
    }

    row.push(
      f.description,
      f.businessImpact,
      f.stepsToReproduce,
      f.remediation,
      f.stage1Status
    );

    for (let iter = 1; iter <= maxIter; iter++) {
      const entry = f.retestHistory.find((r) => r.iterationNumber === iter);
      if (entry) {
        row.push(`[${entry.status}] (${entry.date}) ${entry.testerRemarks}`);
      } else {
        row.push('—');
      }
    }

    row.push(f.currentStatus, f.closureDate || 'Pending');
    trackerRows.push(row);
  }

  const wsTracker = XLSX.utils.aoa_to_sheet(trackerRows);
  wsTracker['!cols'] = trackerHeader.map(() => ({ wch: 24 }));
  XLSX.utils.book_append_sheet(wb, wsTracker, 'Vulnerability Tracker');

  // -------------------------------------------------------------------------
  // Sheet 3: Asset Scope Inventory
  // -------------------------------------------------------------------------
  const assetHeader = [
    'Asset #',
    'Target Identifier (IP / URL / Package)',
    'Hostname / FQDN',
    'Asset Type',
    'Environment',
    'Criticality',
    'OS / Technology Stack',
    'Total Findings Mapped',
    'Open Findings on Asset',
  ];

  const assetRows: (string | number)[][] = [assetHeader];

  audit.scopeAssets.forEach((asset, idx) => {
    let totalOnHost = 0;
    let openOnHost = 0;
    for (const f of audit.findings) {
      const matchesHost =
        f.assetName.includes(asset.identifier) ||
        f.affectedHosts.some((h) => h.ipOrUrl.includes(asset.identifier));
      if (matchesHost) {
        totalOnHost++;
        if (f.currentStatus !== 'Closed') openOnHost++;
      }
    }

    assetRows.push([
      idx + 1,
      asset.identifier,
      asset.hostname || '—',
      asset.assetType,
      asset.environment,
      asset.criticality,
      asset.osOrTechStack || '—',
      totalOnHost,
      openOnHost,
    ]);
  });

  const wsAssets = XLSX.utils.aoa_to_sheet(assetRows);
  wsAssets['!cols'] = [
    { wch: 10 },
    { wch: 34 },
    { wch: 32 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 30 },
    { wch: 20 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAssets, 'Asset Scope Inventory');

  const today = new Date().toISOString().slice(0, 10);
  const safeTitle = audit.title.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const snapshotTag = audit.reportVersion.includes('SNAPSHOT') ? '_SNAPSHOT' : '';
  const filename = `${client.name.replace(/[^a-zA-Z0-9]+/g, '_')}_${safeTitle}_Tracker_Iter${audit.currentIteration}${snapshotTag}_${today}.xlsx`;

  XLSX.writeFile(wb, filename);
}

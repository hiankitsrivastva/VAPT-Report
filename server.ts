import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '35mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please ensure your Gemini API key is set in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.post('/api/ai/generate-finding', async (req, res) => {
  try {
    const {
      assessmentType,
      assetName,
      vulnerabilityFolderName,
      currentTitle,
      stepsToReproduce,
      complianceSettings,
      pocImages,
    } = req.body;

    const ai = getGeminiClient();

    const enabledStandards: string[] = [];
    if (complianceSettings?.cvss) enabledStandards.push('CVSS v3.1 Vector & Numeric Score');
    if (complianceSettings?.owasp) enabledStandards.push(`OWASP (${assessmentType})`);
    if (complianceSettings?.cweMitre) enabledStandards.push('CWE ID, CVE ID (if applicable), and MITRE ATT&CK Technique');
    if (complianceSettings?.certIn) enabledStandards.push('CERT-In Technical Guidelines & Reporting Category');
    if (complianceSettings?.iso27001) enabledStandards.push('ISO/IEC 27001:2022 Annex A Control');
    if (complianceSettings?.pciDss) enabledStandards.push('PCI-DSS v4.0 Requirement');
    if (complianceSettings?.nist80053) enabledStandards.push('NIST SP 800-53 Rev. 5 / CSF Control');
    if (complianceSettings?.soc2) enabledStandards.push('AICPA SOC 2 Trust Services Criteria');

    const promptText = `You are a Principal Offensive Security Consultant and CERT-In / CREST Lead Penetration Tester writing a formal VAPT finding report.

Assessment Context:
- Assessment Type: ${assessmentType || 'Web Application'}
- Target Asset / IP / Package: ${assetName || 'Target Application'}
- Ingested Vulnerability Folder Name: ${vulnerabilityFolderName || currentTitle || 'Security Vulnerability'}
- Current Working Title: ${currentTitle || vulnerabilityFolderName || 'Untitled Finding'}
- Tester's Optional Notes / Steps to Reproduce: ${stepsToReproduce || 'None provided — infer detailed step-by-step reproduction aligned to PoC 1, PoC 2, etc. from the vulnerability context and any attached PoC screenshots.'}
- Number of PoC Screenshots Attached: ${Array.isArray(pocImages) ? pocImages.length : 0}
- Enabled Compliance Frameworks to Map: ${enabledStandards.join(', ') || 'CVSS v3.1, OWASP, CWE'}

Generate an authoritative, executive- and developer-ready VAPT finding writeup in structured JSON.
Ensure:
1. "title" is a polished, authoritative cybersecurity vulnerability title.
2. "description" explains the root technical vulnerability, attack surface, and why the observed behavior occurs (2-3 crisp paragraphs).
3. "businessImpact" details concrete confidentiality, integrity, availability, regulatory, and business impact.
4. "stepsToReproduce" provides numbered, reproducible steps explicitly referencing PoC 1, PoC 2, etc.
5. "remediation" provides stack-aware, actionable engineering remediation guidance with code/config hardening directives.
6. "cvssVector" is a valid CVSS:3.1/AV:.../AC:.../PR:.../UI:.../S:.../C:.../I:.../A:... string matching the risk.
7. Populate compliance fields accurately for the requested frameworks.`;

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    // Attach up to 4 PoC screenshots if they are base64 raster images (PNG/JPEG/WEBP)
    if (Array.isArray(pocImages)) {
      for (const img of pocImages.slice(0, 4)) {
        if (typeof img?.dataUrl === 'string' && img.dataUrl.startsWith('data:image/')) {
          const match = img.dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
          if (match) {
            parts.push({
              inlineData: {
                mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1],
                data: match[2],
              },
            });
          }
        }
      }
    }

    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction:
          'You are an authoritative enterprise VAPT report writer. Always output valid JSON adhering strictly to the provided responseSchema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            severity: {
              type: Type.STRING,
              description: 'One of: Critical, High, Medium, Low, Info',
            },
            cvssScore: { type: Type.NUMBER },
            cvssVector: {
              type: Type.STRING,
              description: 'Valid CVSS v3.1 vector string starting with CVSS:3.1/',
            },
            description: { type: Type.STRING },
            businessImpact: { type: Type.STRING },
            stepsToReproduce: { type: Type.STRING },
            remediation: { type: Type.STRING },
            pocCaptions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Suggested concise technical captions for PoC 1, PoC 2, etc.',
            },
            compliance: {
              type: Type.OBJECT,
              properties: {
                owasp: { type: Type.STRING },
                cweId: { type: Type.STRING },
                cveId: { type: Type.STRING },
                mitreAttack: { type: Type.STRING },
                certInCategory: { type: Type.STRING },
                iso27001: { type: Type.STRING },
                pciDss: { type: Type.STRING },
                nist80053: { type: Type.STRING },
                soc2: { type: Type.STRING },
              },
            },
          },
          required: [
            'title',
            'severity',
            'cvssScore',
            'cvssVector',
            'description',
            'businessImpact',
            'stepsToReproduce',
            'remediation',
            'compliance',
          ],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);
    res.json({ success: true, finding: parsed });
  } catch (error: unknown) {
    const errMsg =
      error instanceof Error ? error.message : 'Failed to generate AI writeup.';
    console.error('Gemini API Error:', errMsg);
    res.status(500).json({
      success: false,
      error: errMsg,
    });
  }
});

const TEMPLATE_SECTION_IDS = [
  'cover',
  'doc-control',
  'exec-summary',
  'methodology',
  'scope',
  'compliance',
  'summary-table',
  'findings',
  'retest-closure',
] as const;

const TEMPLATE_CATEGORIES = [
  'Formal VAPT',
  'Draft',
  'Closure Certificate',
  'Executive Brief',
  'Compliance Annex',
] as const;

const MAX_PDF_BASE64_CHARS = 28 * 1024 * 1024; // ~20 MB decoded PDF
const MAX_DOCX_OUTLINE_CHARS = 65000;

app.post('/api/templates/extract', async (req, res) => {
  try {
    const body = req.body as {
      sourceKind?: unknown;
      fileName?: unknown;
      pdfBase64?: unknown;
      outlineText?: unknown;
    };

    const sourceKind = body?.sourceKind;
    const rawFileName =
      typeof body?.fileName === 'string'
        ? body.fileName.replace(/[\r\n]+/g, ' ').trim().slice(0, 120)
        : 'report';

    if (sourceKind !== 'pdf' && sourceKind !== 'docx') {
      res.status(400).json({
        success: false,
        error: 'Invalid sourceKind. Expected "pdf" or "docx".',
      });
      return;
    }

    const ai = getGeminiClient();

    const extractionInstructions = `Analyze the provided security assessment / VAPT report ("${rawFileName}") and extract a reusable, editable report template configuration.

Allowed section IDs (use each at most once, ordered exactly as they appear in the document):
- "cover": Cover Page & Metadata Table
- "doc-control": Document Control & Revision History
- "exec-summary": Executive Summary & Risk Posture
- "methodology": Testing Methodology & Approach
- "scope": Target Scope & Asset Inventory
- "compliance": Compliance & Regulatory Mapping
- "summary-table": Vulnerability Summary Table
- "findings": Detailed Technical Findings
- "retest-closure": Retest History & Closure Attestation

Available merge tokens you may use in reusable boilerplate where client- or audit-specific values appeared (do NOT keep real client names, dates, or specific vulnerability counts from the sample report):
{{client_name}}, {{client_industry}}, {{audit_title}}, {{assessment_type}}, {{total_findings}}, {{open_findings}}, {{closed_findings}}, {{closure_rate}}, {{retest_iteration}}, {{report_version}}, {{firm_name}}, {{lead_auditor}}, {{audit_date}}

Rules:
1. "name": Short, reusable template name inferred from the report style (max 60 chars, without client name).
2. "description": 1 concise sentence summarizing the template structure and purpose.
3. "category": Strictly one of "Formal VAPT", "Draft", "Closure Certificate", "Executive Brief", or "Compliance Annex".
4. "includeDraftWatermark": true only if the report is marked Draft / Working Draft.
5. "includePoCImages": true if the report contains screenshots / PoC evidence appendices.
6. "complianceTags": Array of up to 8 short framework tags referenced (e.g. "OWASP", "CVSS v3.1", "PCI-DSS v4.0", "ISO 27001:2022", "CERT-In", "NIST 800-53", "SOC 2", "CWE / MITRE").
7. "sections": Ordered list of detected sections. For each section set "enabled": true if present in the report, keep its concise title, and rewrite its opening intro text as clean reusable boilerplate using merge tokens where appropriate. Omit or mark enabled: false for sections clearly absent from the report.`;

    const input: Array<
      | { type: 'document'; mime_type: 'application/pdf'; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (sourceKind === 'pdf') {
      if (typeof body.pdfBase64 !== 'string' || body.pdfBase64.length === 0) {
        res.status(400).json({
          success: false,
          error: 'Missing PDF file payload.',
        });
        return;
      }
      if (body.pdfBase64.length > MAX_PDF_BASE64_CHARS) {
        res.status(413).json({
          success: false,
          error: 'PDF exceeds the 20 MB upload limit.',
        });
        return;
      }
      if (!/^[A-Za-z0-9+/=\s]+$/.test(body.pdfBase64)) {
        res.status(400).json({
          success: false,
          error: 'Invalid base64 encoding for PDF upload.',
        });
        return;
      }
      input.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: body.pdfBase64.replace(/\s+/g, ''),
      });
      input.push({ type: 'text', text: extractionInstructions });
    } else {
      if (
        typeof body.outlineText !== 'string' ||
        body.outlineText.trim().length < 10
      ) {
        res.status(400).json({
          success: false,
          error: 'The uploaded DOCX contained insufficient readable text to extract.',
        });
        return;
      }
      const trimmedOutline = body.outlineText.trim().slice(0, MAX_DOCX_OUTLINE_CHARS);
      input.push({
        type: 'text',
        text: `${extractionInstructions}\n\n--- EXTRACTED DOCX OUTLINE ---\n${trimmedOutline}`,
      });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You extract reusable cybersecurity VAPT report templates as clean JSON adhering strictly to the provided schema. Never copy sensitive client names or secrets into boilerplate; generalize them using merge tokens.',
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            category: {
              type: 'string',
              enum: [...TEMPLATE_CATEGORIES],
            },
            includeDraftWatermark: { type: 'boolean' },
            includePoCImages: { type: 'boolean' },
            complianceTags: {
              type: 'array',
              items: { type: 'string' },
            },
            sections: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: {
                    type: 'string',
                    enum: [...TEMPLATE_SECTION_IDS],
                  },
                  title: { type: 'string' },
                  enabled: { type: 'boolean' },
                  boilerplate: { type: 'string' },
                },
                required: ['id', 'title', 'enabled', 'boilerplate'],
              },
            },
          },
          required: [
            'name',
            'description',
            'category',
            'includeDraftWatermark',
            'includePoCImages',
            'sections',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        success: false,
        error: 'The AI extractor returned an empty response. Please try again.',
      });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({ success: true, template: parsed });
  } catch (error: unknown) {
    const errMsg =
      error instanceof Error
        ? error.message
        : 'Failed to extract template from uploaded document.';
    console.error('Template Extraction Error:', errMsg);
    const status =
      /GEMINI_API_KEY|PERMISSION_DENIED|API_KEY_INVALID/i.test(errMsg)
        ? 400
        : /RESOURCE_EXHAUSTED|429/i.test(errMsg)
        ? 429
        : 500;
    res.status(status).json({
      success: false,
      error: errMsg,
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AegisVAPT Server listening on http://localhost:${PORT}`);
  });
}

startServer();

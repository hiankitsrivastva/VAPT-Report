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

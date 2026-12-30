import React, { useState, useRef } from 'react';
import JSZip from 'jszip';
import {
  FolderUp,
  FileArchive,
  Sparkles,
  FileSpreadsheet,
  Plus,
  CheckCircle2,
  FolderTree,
} from 'lucide-react';
import {
  parseStructuredPoCFiles,
  RawFolderFile,
  ParsedVulnerabilityFolder,
} from '../utils/folderParser';
import { Finding, SeverityLevel } from '../types/vapt';
import { makeTerminalSvgDataUrl } from '../data/seedData';

interface PoCFolderImporterProps {
  auditPrefix: string;
  existingFindingCount: number;
  onIngestFindings: (newFindings: Finding[], autoRunAi?: boolean) => void;
}

export const PoCFolderImporter: React.FC<PoCFolderImporterProps> = ({
  auditPrefix,
  existingFindingCount,
  onIngestFindings,
}) => {
  const [parsedPreview, setParsedPreview] = useState<
    ParsedVulnerabilityFolder[]
  >([]);
  const [loadingMsg, setLoadingMsg] = useState<string | null>(null);
  const [csvText, setCsvText] = useState('');
  const [manualAsset, setManualAsset] = useState('api.apexfinserve.com');
  const [manualVulnFolder, setManualVulnFolder] = useState(
    'Broken_Function_Level_Authorization_Admin_Export'
  );
  const [manualSteps, setManualSteps] = useState(
    '1. Authenticate as low-privilege customer user.\n2. Send POST request to /api/v2/admin/export-users.\n3. Observe 200 OK response containing full user directory CSV.'
  );

  const folderInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const handleDirectoryUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setLoadingMsg('Parsing local directory tree...');

    const rawFiles: RawFolderFile[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const relPath =
        (f as File & { webkitRelativePath?: string }).webkitRelativePath ||
        f.name;
      const lower = f.name.toLowerCase();

      if (lower.endsWith('.txt') || lower.endsWith('.md')) {
        const textContent = await f.text();
        rawFiles.push({
          relativePath: relPath,
          filename: f.name,
          mimeType: f.type || 'text/plain',
          textContent,
        });
      } else if (
        f.type.startsWith('image/') ||
        /\.(png|jpg|jpeg|webp|gif)$/i.test(lower)
      ) {
        const dataUrl = await readFileAsDataUrl(f);
        rawFiles.push({
          relativePath: relPath,
          filename: f.name,
          mimeType: f.type || 'image/png',
          dataUrl,
        });
      }
    }

    const structured = parseStructuredPoCFiles(rawFiles);
    setParsedPreview(structured);
    setLoadingMsg(null);
  };

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoadingMsg('Extracting & parsing .zip PoC archive...');

    try {
      const zip = await JSZip.loadAsync(file);
      const rawFiles: RawFolderFile[] = [];

      const entries = Object.keys(zip.files);
      for (const relPath of entries) {
        const zipEntry = zip.files[relPath];
        if (zipEntry.dir) continue;
        const filename = relPath.split('/').pop() || relPath;
        const lower = filename.toLowerCase();

        if (lower.endsWith('.txt') || lower.endsWith('.md')) {
          const textContent = await zipEntry.async('string');
          rawFiles.push({
            relativePath: relPath,
            filename,
            mimeType: 'text/plain',
            textContent,
          });
        } else if (/\.(png|jpg|jpeg|webp|gif)$/i.test(lower)) {
          const base64 = await zipEntry.async('base64');
          const ext = lower.endsWith('.jpg') || lower.endsWith('.jpeg') ? 'jpeg' : 'png';
          rawFiles.push({
            relativePath: relPath,
            filename,
            mimeType: `image/${ext}`,
            dataUrl: `data:image/${ext};base64,${base64}`,
          });
        }
      }

      const structured = parseStructuredPoCFiles(rawFiles);
      setParsedPreview(structured);
    } catch (err) {
      console.error('Failed to parse zip:', err);
    } finally {
      setLoadingMsg(null);
    }
  };

  const handleSimulateSampleFolderTree = () => {
    const simulatedFiles: RawFolderFile[] = [
      {
        relativePath:
          'PoC_Evidence_Drop/payments.apexfinserve.com/Race_Condition_Double_Coupon_Redemption/1.png',
        filename: '1.png',
        mimeType: 'image/png',
        dataUrl: makeTerminalSvgDataUrl(
          'PoC 1 — Burp Turbo Intruder Single-Packet Attack Setup',
          'POST /api/v2/wallet/redeem-voucher (20 Parallel HTTP/2 Streams)',
          [
            'Voucher Code: APEX-CASHBACK-5000 (Single-Use Limit: 1)',
            'Engine: HTTP/2 Single-Packet Last-Byte Sync',
          ],
          '#0284c7'
        ),
      },
      {
        relativePath:
          'PoC_Evidence_Drop/payments.apexfinserve.com/Race_Condition_Double_Coupon_Redemption/2.png',
        filename: '2.png',
        mimeType: 'image/png',
        dataUrl: makeTerminalSvgDataUrl(
          'PoC 2 — 14 Concurrent 200 OK Responses Crediting Wallet 14x',
          'Turbo Intruder Result Table — 14 x HTTP/2 200 OK',
          [
            'Stream #1: HTTP/2 200 OK {"credited":5000,"newBalance":15000} [VULNERABLE]',
            'Stream #2: HTTP/2 200 OK {"credited":5000,"newBalance":20000} [VULNERABLE]',
            'Stream #3..14: HTTP/2 200 OK {"credited":5000,"newBalance":75000} [VULNERABLE]',
          ],
          '#dc2626'
        ),
      },
      {
        relativePath:
          'PoC_Evidence_Drop/payments.apexfinserve.com/Race_Condition_Double_Coupon_Redemption/steps.txt',
        filename: 'steps.txt',
        mimeType: 'text/plain',
        textContent:
          '1. Send POST /api/v2/wallet/redeem-voucher to Burp Turbo Intruder.\n2. Configure 20 concurrent requests using HTTP/2 single-packet gate.\n3. Observe 14 simultaneous 200 OK responses crediting the promotional balance multiple times.',
      },
      {
        relativePath:
          'PoC_Evidence_Drop/10.40.1.25_AuthNode/Redis_Unauthenticated_Keyspace_Dump/1.png',
        filename: '1.png',
        mimeType: 'image/png',
        dataUrl: makeTerminalSvgDataUrl(
          'PoC 1 — Unauthenticated Redis 6379/TCP Session Cache Access',
          'redis-cli -h 10.40.1.25 INFO keyspace',
          [
            '# Keyspace',
            'db0:keys=48219,expires=48200,avg_ttl=1792410 [VULNERABLE - NO AUTH]',
            'GET "sess:customer:991827" -> {"uid":"CUST-109","jwt":"eyJ..."}',
          ],
          '#dc2626'
        ),
      },
    ];

    setParsedPreview(parseStructuredPoCFiles(simulatedFiles));
  };

  const handleAddManualFolderItem = () => {
    if (!manualAsset.trim() || !manualVulnFolder.trim()) return;
    const item: ParsedVulnerabilityFolder = {
      assetName: manualAsset.trim(),
      vulnerabilityFolderName: manualVulnFolder.trim(),
      cleanTitle: manualVulnFolder
        .trim()
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (l) => l.toUpperCase()),
      stepsText: manualSteps.trim(),
      pocs: [
        {
          orderNumber: 1,
          filename: '1.png',
          caption: `PoC 1 — ${manualVulnFolder.replace(/[_-]+/g, ' ')}`,
          dataUrl: makeTerminalSvgDataUrl(
            `PoC 1 — ${manualAsset.trim()}`,
            `Testing ${manualVulnFolder.trim()}`,
            [
              `Target Asset: ${manualAsset.trim()}`,
              'HTTP/2 200 OK [VULNERABLE EVIDENCE CAPTURED]',
            ],
            '#dc2626'
          ),
        },
      ],
    };
    setParsedPreview([...parsedPreview, item]);
  };

  const commitParsedFoldersToAudit = (autoRunAi: boolean) => {
    if (parsedPreview.length === 0) return;

    const created: Finding[] = parsedPreview.map((item, idx) => {
      const codeNum = String(existingFindingCount + idx + 1).padStart(3, '0');
      return {
        id: `finding-ingested-${Date.now()}-${idx}`,
        findingCode: `${auditPrefix}-${codeNum}`,
        assetName: item.assetName,
        affectedHosts: [
          {
            ipOrUrl: item.assetName,
            status: 'Open',
            evidenceNote: `Ingested from folder ${item.assetName}/${item.vulnerabilityFolderName}`,
          },
        ],
        folderRawName: item.vulnerabilityFolderName,
        title: item.cleanTitle,
        severity: 'High',
        cvssVersion: '3.1',
        cvssScore: 7.5,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N',
        stage1Status: 'Open',
        currentStatus: 'Open',
        description: `Draft finding ingested from structured PoC folder "${item.assetName} / ${item.vulnerabilityFolderName}" with ${item.pocs.length} ordered PoC screenshot(s). Click "Generate Finding with AI" to auto-populate full technical analysis.`,
        businessImpact:
          'Pending AI writeup enrichment or tester verification.',
        stepsToReproduce:
          item.stepsText ||
          item.pocs
            .map(
              (p) =>
                `${p.orderNumber}. Refer to ${p.caption} (${p.filename}) for reproduction evidence.`
            )
            .join('\n'),
        remediation:
          'Pending AI stack-aware remediation generation.',
        pocs: item.pocs.map((p, pIdx) => ({
          id: `poc-${Date.now()}-${idx}-${pIdx}`,
          orderNumber: p.orderNumber,
          filename: p.filename,
          caption: p.caption,
          dataUrl: p.dataUrl,
        })),
        compliance: {
          owasp: 'OWASP Top 10 — Pending AI Classification',
          cweId: 'CWE-Other',
        },
        retestHistory: [],
      };
    });

    onIngestFindings(created, autoRunAi);
    setParsedPreview([]);
  };

  const handleBulkCsvImport = () => {
    if (!csvText.trim()) return;
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const created: Finding[] = [];
    lines.forEach((line, idx) => {
      // Skip header row if detected
      if (
        idx === 0 &&
        /^(host|ip|asset|plugin)/i.test(line) &&
        line.includes(',')
      ) {
        return;
      }
      const cols = line.split(',').map((c) => c.trim());
      const host = cols[0] || '10.40.1.50';
      const title = cols[1] || 'Scanner Finding';
      const rawSev = (cols[2] || 'Medium') as SeverityLevel;
      const severity: SeverityLevel = [
        'Critical',
        'High',
        'Medium',
        'Low',
        'Info',
      ].includes(rawSev)
        ? rawSev
        : 'Medium';
      const port = cols[3] || '443/TCP';

      const codeNum = String(
        existingFindingCount + created.length + 1
      ).padStart(3, '0');

      created.push({
        id: `finding-csv-${Date.now()}-${idx}`,
        findingCode: `${auditPrefix}-${codeNum}`,
        assetName: host,
        affectedHosts: [
          {
            ipOrUrl: host,
            portProtocol: port,
            status: 'Open',
            evidenceNote: `Imported from Nessus/Burp/Nmap CSV (${port})`,
          },
        ],
        title,
        severity,
        cvssVersion: '3.1',
        cvssScore:
          severity === 'Critical'
            ? 9.1
            : severity === 'High'
            ? 7.8
            : severity === 'Medium'
            ? 5.4
            : 3.1,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:N',
        stage1Status: 'Open',
        currentStatus: 'Open',
        description:
          cols[4] ||
          `Imported via bulk scanner CSV for host ${host} on port ${port}.`,
        businessImpact: 'Potential unauthorized access or service exposure.',
        stepsToReproduce: `1. Probe ${host} on port ${port}.\n2. Verify ${title}.`,
        remediation:
          cols[5] || 'Apply vendor security patch or harden service configuration.',
        pocs: [],
        compliance: {
          owasp: 'A05:2021 - Security Misconfiguration',
          cweId: 'CWE-200',
        },
        retestHistory: [],
      });
    });

    if (created.length > 0) {
      onIngestFindings(created, false);
      setCsvText('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Architecture Spec Banner */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Structured PoC Directory & ZIP Ingestion Engine
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl">
              Upload a local PoC folder or <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.zip</code> archive organized strictly as{' '}
              <code className="font-mono text-xs font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded">
                Application_or_IP_Name / Vulnerability_Name / 1.png, 2.png, 3.png ... (+ optional steps.txt)
              </code>
              . The engine automatically extracts Target Assets, Findings, and Numerically Ordered PoCs (<code className="font-mono text-xs">PoC 1, PoC 2, PoC 3</code>).
            </p>
          </div>

          <button
            type="button"
            onClick={handleSimulateSampleFolderTree}
            className="flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderTree className="h-4 w-4" />
            Load Sample PoC Folder Tree (2 Findings)
          </button>
        </div>

        {/* Upload Dropzones */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Folder Picker */}
          <div className="flex flex-col justify-between rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-5 hover:border-slate-400 transition-colors">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                <FolderUp className="h-5 w-5 text-sky-600" />
                <span>Option A: Local Directory Picker (webkitdirectory)</span>
              </div>
              <p className="text-xs text-slate-600">
                Select your root engagement PoC folder directly from disk. Preserves nested subfolder hierarchy and numerical image order.
              </p>
            </div>
            <div className="mt-4">
              <input
                ref={folderInputRef}
                type="file"
                multiple
                {...({
                  webkitdirectory: 'true',
                  directory: 'true',
                } as React.InputHTMLAttributes<HTMLInputElement>)}
                onChange={handleDirectoryUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Select Local PoC Folder...
              </button>
            </div>
          </div>

          {/* ZIP Archive Picker */}
          <div className="flex flex-col justify-between rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-5 hover:border-slate-400 transition-colors">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                <FileArchive className="h-5 w-5 text-sky-600" />
                <span>Option B: Structured .ZIP Archive Upload</span>
              </div>
              <p className="text-xs text-slate-600">
                Upload a compressed <code className="font-mono">.zip</code> containing <code className="font-mono">Asset_Name/Vuln_Name/1.png, 2.png...</code> folders.
              </p>
            </div>
            <div className="mt-4">
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={handleZipUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => zipInputRef.current?.click()}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                Upload PoC .ZIP Archive...
              </button>
            </div>
          </div>
        </div>

        {loadingMsg && (
          <div className="mt-4 rounded-lg bg-sky-50 border border-sky-200 px-4 py-3 text-xs font-medium text-sky-900">
            {loadingMsg}
          </div>
        )}

        {/* Parsed Tree Preview Queue */}
        {parsedPreview.length > 0 && (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Parsed PoC Directory Tree Ready ({parsedPreview.length} Vulnerability Folder(s) Detected)
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => commitParsedFoldersToAudit(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                >
                  Ingest as Draft Findings
                </button>
                <button
                  type="button"
                  onClick={() => commitParsedFoldersToAudit(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-slate-300" />
                  Ingest & Auto-Generate Writeups with Gemini AI
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {parsedPreview.map((item, i) => (
                <div key={i} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 font-mono">
                      {item.assetName} / <span className="text-slate-900 font-semibold">{item.vulnerabilityFolderName}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {item.cleanTitle}
                    </div>
                    {item.stepsText && (
                      <div className="text-xs text-slate-600 line-clamp-1">
                        Steps included: {item.stepsText}
                      </div>
                    )}
                  </div>
                  <div className="text-xs font-mono text-slate-700">
                    {item.pocs.length} Ordered PoC(s):{' '}
                    {item.pocs.map((p) => `PoC ${p.orderNumber} (${p.filename})`).join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Manual Folder Builder & Scanner CSV Bulk Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Manual Asset -> Vulnerability -> Numbered PoCs Builder */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">
            Manual Asset → Vulnerability → Numbered PoC Builder
          </h3>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Application or IP Folder Name
              </label>
              <input
                type="text"
                value={manualAsset}
                onChange={(e) => setManualAsset(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vulnerability Folder Name
              </label>
              <input
                type="text"
                value={manualVulnFolder}
                onChange={(e) => setManualVulnFolder(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Optional Steps to Reproduce (steps.txt)
              </label>
              <textarea
                rows={3}
                value={manualSteps}
                onChange={(e) => setManualSteps(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={handleAddManualFolderItem}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Stage Folder Structure in Queue
            </button>
          </div>
        </div>

        {/* Nessus / Burp / Nmap CSV Importer */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Bulk Nessus / Burp / Nmap CSV Importer
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                setCsvText(
                  'Host,Vulnerability Title,Severity,Port,Description,Remediation\n10.40.2.19,PostgreSQL Cleartext Password Authentication Enabled,High,5432/TCP,pg_hba.conf permits password authentication without TLS encryption,Enforce hostssl with scram-sha-256 in pg_hba.conf\n10.40.4.22,TLS 1.0 and Sweet32 64-bit Block Cipher Supported,Medium,443/TCP,Remote HTTPS service accepts legacy TLSv1.0 and 3DES cipher suites,Disable TLS 1.0/1.1 and restrict ciphers to TLS 1.2/1.3 AEAD suites'
                )
              }
              className="text-xs font-semibold text-sky-600 hover:text-sky-800"
            >
              Insert Sample Scanner CSV
            </button>
          </div>
          <p className="text-xs text-slate-600">
            Paste CSV lines formatted as: <code className="font-mono">Host/IP, Vulnerability Title, Severity, Port, Description, Remediation</code>
          </p>
          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="10.40.2.19,PostgreSQL Cleartext Auth,High,5432/TCP,..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900"
          />
          <button
            type="button"
            onClick={handleBulkCsvImport}
            disabled={!csvText.trim()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            Import Scanner CSV Rows into Findings
          </button>
        </div>
      </div>
    </div>
  );
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

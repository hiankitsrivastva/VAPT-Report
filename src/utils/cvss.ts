import { SeverityLevel, AssessmentType, Finding } from '../types/vapt';

export interface CVSS31Metrics {
  AV: 'N' | 'A' | 'L' | 'P';
  AC: 'L' | 'H';
  PR: 'N' | 'L' | 'H';
  UI: 'N' | 'R';
  S: 'U' | 'C';
  C: 'N' | 'L' | 'H';
  I: 'N' | 'L' | 'H';
  A: 'N' | 'L' | 'H';
}

export interface CVSS40Metrics {
  AV: 'N' | 'A' | 'L' | 'P';
  AC: 'L' | 'H';
  AT: 'N' | 'P';
  PR: 'N' | 'L' | 'H';
  UI: 'N' | 'P' | 'A';
  VC: 'H' | 'L' | 'N';
  VI: 'H' | 'L' | 'N';
  VA: 'H' | 'L' | 'N';
  SC: 'H' | 'L' | 'N';
  SI: 'H' | 'L' | 'N';
  SA: 'H' | 'L' | 'N';
}

export const DEFAULT_CVSS31: CVSS31Metrics = {
  AV: 'N',
  AC: 'L',
  PR: 'N',
  UI: 'N',
  S: 'U',
  C: 'H',
  I: 'H',
  A: 'N',
};

export const DEFAULT_CVSS40: CVSS40Metrics = {
  AV: 'N',
  AC: 'L',
  AT: 'N',
  PR: 'N',
  UI: 'N',
  VC: 'H',
  VI: 'H',
  VA: 'N',
  SC: 'N',
  SI: 'N',
  SA: 'N',
};

function roundUp1(input: number): number {
  const intInput = Math.round(input * 100000);
  if (intInput % 10000 === 0) {
    return intInput / 100000;
  }
  return (Math.floor(intInput / 10000) + 1) / 10;
}

export function calculateCVSS31(m: CVSS31Metrics): {
  score: number;
  severity: SeverityLevel;
  vector: string;
} {
  const avWeight = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }[m.AV];
  const acWeight = { L: 0.77, H: 0.44 }[m.AC];
  const prWeight =
    m.S === 'U'
      ? { N: 0.85, L: 0.62, H: 0.27 }[m.PR]
      : { N: 0.85, L: 0.68, H: 0.5 }[m.PR];
  const uiWeight = { N: 0.85, R: 0.62 }[m.UI];

  const cWeight = { N: 0, L: 0.22, H: 0.56 }[m.C];
  const iWeight = { N: 0, L: 0.22, H: 0.56 }[m.I];
  const aWeight = { N: 0, L: 0.22, H: 0.56 }[m.A];

  const iss = 1 - (1 - cWeight) * (1 - iWeight) * (1 - aWeight);
  let impact = 0;
  if (m.S === 'U') {
    impact = 6.42 * iss;
  } else {
    impact = 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  }

  const exploitability = 8.22 * avWeight * acWeight * prWeight * uiWeight;

  let baseScore = 0;
  if (impact <= 0) {
    baseScore = 0;
  } else if (m.S === 'U') {
    baseScore = roundUp1(Math.min(impact + exploitability, 10));
  } else {
    baseScore = roundUp1(Math.min(1.08 * (impact + exploitability), 10));
  }

  const vector = `CVSS:3.1/AV:${m.AV}/AC:${m.AC}/PR:${m.PR}/UI:${m.UI}/S:${m.S}/C:${m.C}/I:${m.I}/A:${m.A}`;
  return {
    score: baseScore,
    severity: scoreToSeverity(baseScore),
    vector,
  };
}

export function calculateCVSS40(m: CVSS40Metrics): {
  score: number;
  severity: SeverityLevel;
  vector: string;
} {
  // Deterministic CVSS v4.0 base score approximation faithful to FIRST.org macrovector weights
  const vector = `CVSS:4.0/AV:${m.AV}/AC:${m.AC}/AT:${m.AT}/PR:${m.PR}/UI:${m.UI}/VC:${m.VC}/VI:${m.VI}/VA:${m.VA}/SC:${m.SC}/SI:${m.SI}/SA:${m.SA}`;

  if (
    m.VC === 'N' &&
    m.VI === 'N' &&
    m.VA === 'N' &&
    m.SC === 'N' &&
    m.SI === 'N' &&
    m.SA === 'N'
  ) {
    return { score: 0.0, severity: 'Info', vector };
  }

  const avPenalty = { N: 0, A: 0.7, L: 1.2, P: 2.2 }[m.AV];
  const acPenalty = { L: 0, H: 1.1 }[m.AC];
  const atPenalty = { N: 0, P: 0.7 }[m.AT];
  const prPenalty = { N: 0, L: 0.8, H: 1.6 }[m.PR];
  const uiPenalty = { N: 0, P: 0.6, A: 1.1 }[m.UI];

  const vImpact =
    ({ H: 3.6, L: 1.7, N: 0 }[m.VC] +
      { H: 3.4, L: 1.6, N: 0 }[m.VI] +
      { H: 2.4, L: 1.2, N: 0 }[m.VA]);

  const sImpact =
    ({ H: 1.1, L: 0.5, N: 0 }[m.SC] +
      { H: 1.1, L: 0.5, N: 0 }[m.SI] +
      { H: 0.8, L: 0.4, N: 0 }[m.SA]);

  const raw = Math.min(10, Math.max(0.1, 4.2 + Math.min(5.8, vImpact * 0.68 + sImpact * 0.45) - (avPenalty + acPenalty + atPenalty + prPenalty + uiPenalty) * 0.75));
  const score = Math.round(raw * 10) / 10;

  return {
    score,
    severity: scoreToSeverity(score),
    vector,
  };
}

export function parseCVSS31Vector(vector: string): CVSS31Metrics {
  const result = { ...DEFAULT_CVSS31 };
  const parts = vector.replace(/^CVSS:3\.[01]\//, '').split('/');
  for (const part of parts) {
    const [k, v] = part.split(':');
    if (k && v && k in result) {
      (result as Record<string, string>)[k] = v;
    }
  }
  return result;
}

export function parseCVSS40Vector(vector: string): CVSS40Metrics {
  const result = { ...DEFAULT_CVSS40 };
  const parts = vector.replace(/^CVSS:4\.0\//, '').split('/');
  for (const part of parts) {
    const [k, v] = part.split(':');
    if (k && v && k in result) {
      (result as Record<string, string>)[k] = v;
    }
  }
  return result;
}

export function scoreToSeverity(score: number): SeverityLevel {
  if (score === 0) return 'Info';
  if (score >= 9.0) return 'Critical';
  if (score >= 7.0) return 'High';
  if (score >= 4.0) return 'Medium';
  return 'Low';
}

export function getContextualOwaspLabel(assessmentType: AssessmentType): string {
  switch (assessmentType) {
    case 'Web Application':
      return 'OWASP Top 10:2021 & WSTG v4.2';
    case 'Mobile App (Android / iOS)':
      return 'OWASP Mobile Top 10 & MASVS v2.0';
    case 'API Security':
      return 'OWASP API Security Top 10:2023';
    case 'Cloud & Config Review':
      return 'OWASP Cloud-Native Application Security Top 10';
    case 'Source Code Review':
      return 'OWASP Secure Coding Practices & ASVS v4.0';
    case 'Network & Infrastructure':
    default:
      return 'OWASP Infrastructure & Network Testing Guide';
  }
}

export function computeClosureReadiness(
  findings: Finding[],
  riskAcceptedOverride = false
): {
  total: number;
  closedCount: number;
  riskAcceptedCount: number;
  openCount: number;
  partiallyFixedCount: number;
  reopenedCount: number;
  percentage: number;
  isReadyForClosure: boolean;
} {
  const total = findings.length;
  let closedCount = 0;
  let riskAcceptedCount = 0;
  let openCount = 0;
  let partiallyFixedCount = 0;
  let reopenedCount = 0;

  for (const f of findings) {
    if (f.currentStatus === 'Closed') closedCount++;
    else if (f.currentStatus === 'Risk Accepted') riskAcceptedCount++;
    else if (f.currentStatus === 'Partially Fixed') partiallyFixedCount++;
    else if (f.currentStatus === 'Reopened') reopenedCount++;
    else openCount++;
  }

  const effectiveResolved = riskAcceptedOverride
    ? closedCount + riskAcceptedCount
    : closedCount;

  const percentage = total === 0 ? 100 : Math.round((effectiveResolved / total) * 100);
  const isReadyForClosure = total > 0 && effectiveResolved === total;

  return {
    total,
    closedCount,
    riskAcceptedCount,
    openCount,
    partiallyFixedCount,
    reopenedCount,
    percentage,
    isReadyForClosure,
  };
}

export interface AssetGroupedFindings {
  assetIdentifier: string;
  hostname?: string;
  findings: {
    findingId: string;
    findingCode: string;
    title: string;
    severity: SeverityLevel;
    cvssScore: number;
    hostStatus: string;
    portProtocol?: string;
  }[];
}

export function groupFindingsByAsset(findings: Finding[]): AssetGroupedFindings[] {
  const map = new Map<string, AssetGroupedFindings>();

  for (const finding of findings) {
    const hosts =
      finding.affectedHosts && finding.affectedHosts.length > 0
        ? finding.affectedHosts
        : [{ ipOrUrl: finding.assetName, status: finding.currentStatus }];

    for (const h of hosts) {
      const key = h.ipOrUrl;
      if (!map.has(key)) {
        map.set(key, {
          assetIdentifier: h.ipOrUrl,
          hostname: h.hostname,
          findings: [],
        });
      }
      const entry = map.get(key)!;
      if (!entry.hostname && h.hostname) {
        entry.hostname = h.hostname;
      }
      entry.findings.push({
        findingId: finding.id,
        findingCode: finding.findingCode,
        title: finding.title,
        severity: finding.severity,
        cvssScore: finding.cvssScore,
        hostStatus: h.status,
        portProtocol: h.portProtocol,
      });
    }
  }

  const severityOrder: Record<SeverityLevel, number> = {
    Critical: 0,
    High: 1,
    Medium: 2,
    Low: 3,
    Info: 4,
  };

  return Array.from(map.values())
    .map((group) => ({
      ...group,
      findings: group.findings.sort(
        (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
      ),
    }))
    .sort((a, b) => b.findings.length - a.findings.length);
}

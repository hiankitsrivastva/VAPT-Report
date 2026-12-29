export interface RawFolderFile {
  relativePath: string; // e.g., "RootFolder/10.20.1.14_Portal/SQL_Injection_Login/1.png" or "10.20.1.14_Portal/SQL_Injection_Login/1.png"
  filename: string;
  mimeType: string;
  dataUrl?: string;
  textContent?: string;
}

export interface ParsedVulnerabilityFolder {
  assetName: string;
  vulnerabilityFolderName: string;
  cleanTitle: string;
  stepsText: string;
  pocs: {
    orderNumber: number;
    filename: string;
    caption: string;
    dataUrl: string;
  }[];
}

export function extractNumericOrder(filename: string): number {
  const base = filename.replace(/\.[^.]+$/, '');
  const match = base.match(/(\d+)/);
  if (match) {
    return parseInt(match[1], 10);
  }
  return 999;
}

export function humanizeFolderTitle(rawName: string): string {
  return rawName
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

/**
 * Parses a structured folder hierarchy:
 * [Optional_Wrapper_Root /] Application_or_IP_Name / Vulnerability_Name / 1.png, 2.png, 3.png ... (+ optional steps.txt / notes.md)
 */
export function parseStructuredPoCFiles(
  files: RawFolderFile[]
): ParsedVulnerabilityFolder[] {
  const grouped = new Map<
    string,
    {
      assetName: string;
      vulnerabilityFolderName: string;
      stepsChunks: string[];
      imageFiles: RawFolderFile[];
    }
  >();

  for (const file of files) {
    const cleanPath = file.relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const segments = cleanPath.split('/').filter(Boolean);

    // Ignore macOS metadata or hidden files
    if (
      segments.some((s) => s === '__MACOSX' || s.startsWith('.')) ||
      segments.length < 2
    ) {
      continue;
    }

    // Take the two parent folders immediately preceding the file:
    // .../Asset_or_IP_Name/Vulnerability_Name/file.ext
    let assetName = 'Default Target Asset';
    let vulnFolder = 'Untitled Vulnerability';

    if (segments.length >= 3) {
      assetName = segments[segments.length - 3];
      vulnFolder = segments[segments.length - 2];
    } else if (segments.length === 2) {
      vulnFolder = segments[0];
    }

    const key = `${assetName}:::${vulnFolder}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        assetName,
        vulnerabilityFolderName: vulnFolder,
        stepsChunks: [],
        imageFiles: [],
      });
    }

    const entry = grouped.get(key)!;
    const lowerName = file.filename.toLowerCase();

    if (
      (lowerName.endsWith('.txt') || lowerName.endsWith('.md')) &&
      file.textContent
    ) {
      entry.stepsChunks.push(file.textContent.trim());
    } else if (
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.webp') ||
      lowerName.endsWith('.gif') ||
      file.mimeType.startsWith('image/')
    ) {
      entry.imageFiles.push(file);
    }
  }

  const results: ParsedVulnerabilityFolder[] = [];

  for (const item of grouped.values()) {
    const sortedImages = [...item.imageFiles].sort((a, b) => {
      const numA = extractNumericOrder(a.filename);
      const numB = extractNumericOrder(b.filename);
      if (numA !== numB) return numA - numB;
      return a.filename.localeCompare(b.filename);
    });

    const pocs = sortedImages.map((img, idx) => {
      const orderNum =
        extractNumericOrder(img.filename) !== 999
          ? extractNumericOrder(img.filename)
          : idx + 1;
      return {
        orderNumber: idx + 1,
        filename: img.filename,
        caption: `PoC ${idx + 1} — ${humanizeFolderTitle(
          item.vulnerabilityFolderName
        )} (${img.filename})`,
        dataUrl: img.dataUrl || '',
      };
    });

    results.push({
      assetName: item.assetName,
      vulnerabilityFolderName: item.vulnerabilityFolderName,
      cleanTitle: humanizeFolderTitle(item.vulnerabilityFolderName),
      stepsText: item.stepsChunks.join('\n\n'),
      pocs,
    });
  }

  return results;
}

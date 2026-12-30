import { Finding, ReusableLibraryItem } from '../types/vapt';

/**
 * Normalizes a finding or template title for reliable, fast duplicate detection.
 * Lowercases, removes punctuation, and collapses repeated whitespace.
 */
export function normalizeFindingTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface DuplicateCheckResult {
  existingKeys: Set<string>;
  duplicateIds: Set<string>;
  uniqueItems: ReusableLibraryItem[];
  duplicateItems: ReusableLibraryItem[];
}

/**
 * Partitions queued Knowledge Base templates into unique vs already-present
 * findings for a given target report.
 */
export function partitionLibraryDuplicates(
  items: ReusableLibraryItem[],
  existingFindings: Pick<Finding, 'title'>[]
): DuplicateCheckResult {
  const existingKeys = new Set(
    existingFindings
      .map((f) => normalizeFindingTitle(f.title))
      .filter(Boolean)
  );
  const duplicateIds = new Set<string>();
  const uniqueItems: ReusableLibraryItem[] = [];
  const duplicateItems: ReusableLibraryItem[] = [];

  for (const item of items) {
    const key = normalizeFindingTitle(item.title);
    if (key && existingKeys.has(key)) {
      duplicateIds.add(item.id);
      duplicateItems.push(item);
    } else {
      uniqueItems.push(item);
    }
  }

  return {
    existingKeys,
    duplicateIds,
    uniqueItems,
    duplicateItems,
  };
}

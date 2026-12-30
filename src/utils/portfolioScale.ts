import { Audit, ClientOrganization } from '../types/vapt';

export interface ClientPortfolioSummary {
  client: ClientOrganization;
  pinned: boolean;
  totalAudits: number;
  stage1Count: number;
  stage2Count: number;
  closedAuditsCount: number;
  totalFindings: number;
  closedFindings: number;
  openCritHighCount: number;
  openCriticalCount: number;
  openHighCount: number;
  pendingRetestCount: number;
  closurePct: number;
  auditTitlesLower: string;
}

export type ClientStatusFilter =
  | 'all'
  | 'pinned'
  | 'retest_pending'
  | 'open_crit_high'
  | 'closure_ready';

export type ClientSortKey =
  | 'name_asc'
  | 'open_crit_high_desc'
  | 'audits_desc'
  | 'closure_asc'
  | 'closure_desc';

export interface PaginationResult<T> {
  pageItems: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  startIndex: number; // 1-based inclusive for UI display
  endIndex: number; // 1-based inclusive for UI display
}

/**
 * Single-pass O(Clients + Audits) aggregation so rendering and filtering
 * stay instant even with 100-1,000+ clients and thousands of engagements.
 */
export function buildClientSummaries(
  clients: ClientOrganization[],
  audits: Audit[],
  pinnedClientIds: string[] = []
): ClientPortfolioSummary[] {
  const pinnedSet = new Set(pinnedClientIds);
  const auditsByClient = new Map<string, Audit[]>();

  for (const audit of audits) {
    const existing = auditsByClient.get(audit.clientId);
    if (existing) {
      existing.push(audit);
    } else {
      auditsByClient.set(audit.clientId, [audit]);
    }
  }

  return clients.map((client) => {
    const list = auditsByClient.get(client.id) || [];
    let stage1Count = 0;
    let stage2Count = 0;
    let closedAuditsCount = 0;
    let totalFindings = 0;
    let closedFindings = 0;
    let openCriticalCount = 0;
    let openHighCount = 0;
    let pendingRetestCount = 0;
    const titles: string[] = [];

    for (const aud of list) {
      titles.push(aud.title.toLowerCase());
      if (aud.stage === 'Stage 1') stage1Count++;
      else if (aud.stage === 'Stage 2') stage2Count++;
      else if (aud.stage === 'Closed') closedAuditsCount++;

      for (const f of aud.findings) {
        totalFindings++;
        if (f.currentStatus === 'Closed' || f.currentStatus === 'Risk Accepted') {
          closedFindings++;
        } else {
          if (f.severity === 'Critical') openCriticalCount++;
          else if (f.severity === 'High') openHighCount++;
        }
        if (f.clientRetestRequest?.pending) {
          pendingRetestCount++;
        }
      }
    }

    const closurePct =
      totalFindings === 0 ? 100 : Math.round((closedFindings / totalFindings) * 100);

    return {
      client,
      pinned: pinnedSet.has(client.id),
      totalAudits: list.length,
      stage1Count,
      stage2Count,
      closedAuditsCount,
      totalFindings,
      closedFindings,
      openCritHighCount: openCriticalCount + openHighCount,
      openCriticalCount,
      openHighCount,
      pendingRetestCount,
      closurePct,
      auditTitlesLower: titles.join(' '),
    };
  });
}

export function getUniqueIndustries(clients: ClientOrganization[]): string[] {
  const set = new Set<string>();
  for (const c of clients) {
    if (c.industry?.trim()) set.add(c.industry.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function filterAndSortClients(
  summaries: ClientPortfolioSummary[],
  opts: {
    query?: string;
    industry?: string;
    status?: ClientStatusFilter;
    sortBy?: ClientSortKey;
  }
): ClientPortfolioSummary[] {
  const q = (opts.query || '').trim().toLowerCase();
  const industry = opts.industry && opts.industry !== 'ALL' ? opts.industry : null;
  const status = opts.status || 'all';
  const sortBy = opts.sortBy || 'open_crit_high_desc';

  const filtered = summaries.filter((s) => {
    if (industry && s.client.industry !== industry) return false;
    if (status === 'pinned' && !s.pinned) return false;
    if (status === 'retest_pending' && s.pendingRetestCount === 0) return false;
    if (status === 'open_crit_high' && s.openCritHighCount === 0) return false;
    if (status === 'closure_ready') {
      if (s.totalAudits === 0 || s.closedAuditsCount !== s.totalAudits) return false;
    }

    if (q) {
      const hay =
        `${s.client.name} ${s.client.industry} ${s.client.headquarters} ${s.client.primaryContactName} ${s.client.primaryContactEmail} ${s.auditTitlesLower}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    // Always float pinned clients to the top so favorites stay reachable
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;

    switch (sortBy) {
      case 'name_asc':
        return a.client.name.localeCompare(b.client.name);
      case 'audits_desc':
        return b.totalAudits - a.totalAudits || a.client.name.localeCompare(b.client.name);
      case 'closure_asc':
        return a.closurePct - b.closurePct || a.client.name.localeCompare(b.client.name);
      case 'closure_desc':
        return b.closurePct - a.closurePct || a.client.name.localeCompare(b.client.name);
      case 'open_crit_high_desc':
      default:
        return (
          b.openCritHighCount - a.openCritHighCount ||
          b.pendingRetestCount - a.pendingRetestCount ||
          a.client.name.localeCompare(b.client.name)
        );
    }
  });

  return filtered;
}

export function paginateItems<T>(
  items: T[],
  requestedPage: number,
  pageSize: number
): PaginationResult<T> {
  const safePageSize = Math.max(1, pageSize);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const start = (page - 1) * safePageSize;
  const pageItems = items.slice(start, start + safePageSize);

  return {
    pageItems,
    page,
    pageSize: safePageSize,
    total,
    totalPages,
    startIndex: total === 0 ? 0 : start + 1,
    endIndex: total === 0 ? 0 : start + pageItems.length,
  };
}

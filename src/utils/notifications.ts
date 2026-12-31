import {
  Audit,
  ClientOrganization,
  NotificationPreferences,
  WorkspaceNotification,
} from '../types/vapt';
import { computeClosureReadiness } from './cvss';

export const MAX_STORED_EVENTS = 50;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  retestRequests: true,
  closureReady: true,
  slaOverdue: true,
  activityEvents: true,
  criticalSlaDays: 7,
  highSlaDays: 14,
};

export function normalizeNotificationPrefs(
  prefs?: Partial<NotificationPreferences>
): NotificationPreferences {
  const clampDays = (val: unknown, fallback: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(1, Math.min(365, Math.round(n)));
  };
  return {
    retestRequests:
      typeof prefs?.retestRequests === 'boolean'
        ? prefs.retestRequests
        : DEFAULT_NOTIFICATION_PREFS.retestRequests,
    closureReady:
      typeof prefs?.closureReady === 'boolean'
        ? prefs.closureReady
        : DEFAULT_NOTIFICATION_PREFS.closureReady,
    slaOverdue:
      typeof prefs?.slaOverdue === 'boolean'
        ? prefs.slaOverdue
        : DEFAULT_NOTIFICATION_PREFS.slaOverdue,
    activityEvents:
      typeof prefs?.activityEvents === 'boolean'
        ? prefs.activityEvents
        : DEFAULT_NOTIFICATION_PREFS.activityEvents,
    criticalSlaDays: clampDays(
      prefs?.criticalSlaDays,
      DEFAULT_NOTIFICATION_PREFS.criticalSlaDays
    ),
    highSlaDays: clampDays(
      prefs?.highSlaDays,
      DEFAULT_NOTIFICATION_PREFS.highSlaDays
    ),
  };
}

function daysBetweenIso(fromDateStr: string, nowDate: Date): number {
  const parsed = Date.parse(fromDateStr);
  if (!Number.isFinite(parsed)) return 0;
  const diffMs = nowDate.getTime() - parsed;
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Computes live, deterministic workspace alerts directly from current engagements.
 * When the underlying condition is resolved (e.g. finding closed or retest completed),
 * its alert automatically disappears.
 */
export function computeLiveAlerts(
  clients: ClientOrganization[],
  audits: Audit[],
  prefsInput?: Partial<NotificationPreferences>,
  nowDate: Date = new Date()
): WorkspaceNotification[] {
  const prefs = normalizeNotificationPrefs(prefsInput);
  const clientMap = new Map(clients.map((c) => [c.id, c]));
  const alerts: WorkspaceNotification[] = [];

  for (const audit of audits) {
    const clientName = clientMap.get(audit.clientId)?.name || 'Client';
    const refDate = audit.stage1DeliveryDate || audit.startDate || '';
    const ageDays = refDate ? daysBetweenIso(refDate, nowDate) : 0;

    // 1. Pending Client Retest Requests
    if (prefs.retestRequests) {
      for (const f of audit.findings) {
        if (f.clientRetestRequest?.pending) {
          const reqAt = f.clientRetestRequest.requestedAt || refDate || nowDate.toISOString().slice(0, 10);
          alerts.push({
            id: `live:retest:${audit.id}:${f.id}:${reqAt}`,
            kind: 'retest-request',
            categoryLabel: 'Retest Request',
            title: `${f.findingCode}: ${f.title}`,
            detail: `${clientName} · ${audit.title} · Requested by ${f.clientRetestRequest.requestedBy}`,
            timestamp: reqAt,
            severity: 'warning',
            isLiveAlert: true,
            target: {
              section: 'audit',
              clientId: audit.clientId,
              auditId: audit.id,
              auditTab: 'retest',
              findingId: f.id,
            },
          });
        }
      }
    }

    // 2. Closure-Ready Engagements (100% closed or risk-accepted, not yet marked Closed)
    if (prefs.closureReady && audit.stage !== 'Closed' && audit.findings.length > 0) {
      const readiness = computeClosureReadiness(
        audit.findings,
        audit.riskAcceptedOverride
      );
      if (readiness.isReadyForClosure) {
        alerts.push({
          id: `live:closure:${audit.id}:${readiness.closedCount}`,
          kind: 'closure-ready',
          categoryLabel: 'Closure Ready',
          title: `Ready for final sign-off: ${audit.title}`,
          detail: `${clientName} · ${readiness.closedCount}/${readiness.total} findings verified closed`,
          timestamp: audit.closureDate || refDate || nowDate.toISOString().slice(0, 10),
          severity: 'success',
          isLiveAlert: true,
          target: {
            section: 'audit',
            clientId: audit.clientId,
            auditId: audit.id,
            auditTab: 'deliverables',
          },
        });
      }
    }

    // 3. Overdue Open Critical / High SLA Findings
    if (prefs.slaOverdue && audit.stage !== 'Closed' && refDate) {
      let overdueCritical = 0;
      let overdueHigh = 0;
      let firstFindingId = '';
      for (const f of audit.findings) {
        if (f.currentStatus === 'Closed' || f.currentStatus === 'Risk Accepted') {
          continue;
        }
        if (f.severity === 'Critical' && ageDays >= prefs.criticalSlaDays) {
          overdueCritical++;
          if (!firstFindingId) firstFindingId = f.id;
        } else if (f.severity === 'High' && ageDays >= prefs.highSlaDays) {
          overdueHigh++;
          if (!firstFindingId) firstFindingId = f.id;
        }
      }

      if (overdueCritical > 0 || overdueHigh > 0) {
        const parts: string[] = [];
        if (overdueCritical > 0) {
          parts.push(`${overdueCritical} Critical`);
        }
        if (overdueHigh > 0) {
          parts.push(`${overdueHigh} High`);
        }
        alerts.push({
          id: `live:sla:${audit.id}:${overdueCritical}:${overdueHigh}:${prefs.criticalSlaDays}:${prefs.highSlaDays}`,
          kind: 'sla-overdue',
          categoryLabel: 'SLA Alert',
          title: `${parts.join(' & ')} open past SLA (${ageDays}d)`,
          detail: `${clientName} · ${audit.title}`,
          timestamp: refDate,
          severity: overdueCritical > 0 ? 'critical' : 'warning',
          isLiveAlert: true,
          target: {
            section: 'audit',
            clientId: audit.clientId,
            auditId: audit.id,
            auditTab: 'findings',
            findingId: firstFindingId || undefined,
          },
        });
      }
    }
  }

  return alerts;
}

const KIND_PRIORITY: Record<WorkspaceNotification['kind'], number> = {
  'retest-request': 0,
  'sla-overdue': 1,
  'closure-ready': 2,
  event: 3,
};

export interface MergedNotificationsResult {
  items: WorkspaceNotification[];
  unreadCount: number;
  readSet: Set<string>;
}

/**
 * Combines live computed alerts with persisted event notifications,
 * applying rule toggles, dismissed IDs, and unread count calculation.
 */
export function buildMergedNotifications(
  clients: ClientOrganization[],
  audits: Audit[],
  storedEvents: WorkspaceNotification[] = [],
  readIds: string[] = [],
  dismissedIds: string[] = [],
  prefsInput?: Partial<NotificationPreferences>,
  nowDate: Date = new Date()
): MergedNotificationsResult {
  const prefs = normalizeNotificationPrefs(prefsInput);
  const dismissedSet = new Set(dismissedIds);
  const readSet = new Set(readIds);

  const liveAlerts = computeLiveAlerts(clients, audits, prefs, nowDate);
  const events = prefs.activityEvents ? storedEvents : [];

  const combined = [...liveAlerts, ...events].filter(
    (item) => !dismissedSet.has(item.id)
  );

  combined.sort((a, b) => {
    const pDiff = KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind];
    if (pDiff !== 0) return pDiff;
    return b.timestamp.localeCompare(a.timestamp);
  });

  const unreadCount = combined.reduce(
    (count, item) => (readSet.has(item.id) ? count : count + 1),
    0
  );

  return { items: combined, unreadCount, readSet };
}

export function createEventNotification(
  input: Omit<WorkspaceNotification, 'id' | 'kind' | 'timestamp' | 'isLiveAlert'> & {
    timestamp?: string;
  }
): WorkspaceNotification {
  const nowStr =
    input.timestamp || new Date().toISOString().slice(0, 16).replace('T', ' ');
  return {
    id: `evt:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
    kind: 'event',
    categoryLabel: input.categoryLabel,
    title: input.title,
    detail: input.detail,
    timestamp: nowStr,
    severity: input.severity || 'info',
    target: input.target,
    isLiveAlert: false,
  };
}

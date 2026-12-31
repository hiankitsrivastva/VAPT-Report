import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import {
  Audit,
  ClientOrganization,
  NotificationPreferences,
  NotificationTarget,
  WorkspaceNotification,
} from '../types/vapt';
import {
  buildMergedNotifications,
  normalizeNotificationPrefs,
} from '../utils/notifications';

interface NotificationsCenterProps {
  clients: ClientOrganization[];
  audits: Audit[];
  events: WorkspaceNotification[];
  readIds: string[];
  dismissedIds: string[];
  prefs?: NotificationPreferences;
  onMarkRead: (ids: string[]) => void;
  onDismiss: (id: string) => void;
  onClearReadEvents: () => void;
  onUpdatePrefs: (next: NotificationPreferences) => void;
  onNavigate: (target: NotificationTarget) => void;
}

const SEVERITY_TEXT_CLASS: Record<
  NonNullable<WorkspaceNotification['severity']>,
  string
> = {
  critical: 'text-red-700',
  warning: 'text-amber-700',
  success: 'text-emerald-700',
  info: 'text-slate-500',
};

export const NotificationsCenter: React.FC<NotificationsCenterProps> = ({
  clients,
  audits,
  events,
  readIds,
  dismissedIds,
  prefs,
  onMarkRead,
  onDismiss,
  onClearReadEvents,
  onUpdatePrefs,
  onNavigate,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'unread' | 'all' | 'rules'>('unread');
  const rootRef = useRef<HTMLDivElement>(null);

  const activePrefs = useMemo(
    () => normalizeNotificationPrefs(prefs),
    [prefs]
  );

  const merged = useMemo(
    () =>
      buildMergedNotifications(
        clients,
        audits,
        events,
        readIds,
        dismissedIds,
        activePrefs
      ),
    [clients, audits, events, readIds, dismissedIds, activePrefs]
  );

  const visibleList = useMemo(() => {
    if (tab === 'unread') {
      return merged.items.filter((item) => !merged.readSet.has(item.id));
    }
    return merged.items;
  }, [merged, tab]);

  const hasReadEvents = useMemo(
    () => events.some((evt) => merged.readSet.has(evt.id)),
    [events, merged.readSet]
  );

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleItemClick = (item: WorkspaceNotification) => {
    if (!merged.readSet.has(item.id)) {
      onMarkRead([item.id]);
    }
    if (item.target) {
      onNavigate(item.target);
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          merged.unreadCount > 0
            ? `Notifications (${merged.unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        className="relative inline-flex items-center justify-center h-8 w-8 rounded-md border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors"
      >
        <Bell className="h-4 w-4" />
        {merged.unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-slate-900 text-[10px] font-mono font-bold text-white tabular-nums leading-none">
            {merged.unreadCount > 99 ? '99+' : merged.unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Automated notifications"
          className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-10 z-50 w-[calc(100vw-24px)] sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="text-xs font-bold text-slate-900">
                Notifications
              </h3>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {merged.unreadCount} unread
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {tab !== 'rules' && merged.unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onMarkRead(merged.items.map((item) => item.id))
                  }
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Segmented Tabs */}
          <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/70">
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-200/70">
              {(
                [
                  { id: 'unread', label: `Unread (${merged.unreadCount})` },
                  { id: 'all', label: `All (${merged.items.length})` },
                  { id: 'rules', label: 'Rules' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap tabular-nums ${
                    tab === t.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Body */}
          {tab === 'rules' ? (
            <div className="p-4 space-y-4 text-xs">
              <p className="text-[11px] text-slate-500">
                Choose which automated alerts appear in your local workspace bell.
              </p>

              <div className="divide-y divide-slate-100 border-y border-slate-100">
                <label className="flex items-start justify-between gap-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-900">
                      Pending client retest requests
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Alert when a client flags a finding as fixed in the portal.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={activePrefs.retestRequests}
                    onChange={(e) =>
                      onUpdatePrefs({
                        ...activePrefs,
                        retestRequests: e.target.checked,
                      })
                    }
                    className="mt-0.5 rounded border-slate-300 text-slate-900 shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-900">
                      Closure-ready reports
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Alert when 100% of findings are verified closed.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={activePrefs.closureReady}
                    onChange={(e) =>
                      onUpdatePrefs({
                        ...activePrefs,
                        closureReady: e.target.checked,
                      })
                    }
                    className="mt-0.5 rounded border-slate-300 text-slate-900 shrink-0"
                  />
                </label>

                <div className="py-2.5 space-y-2.5">
                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="font-semibold text-slate-900">
                        Overdue Critical / High SLA alerts
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Alert when open high-risk findings age past your thresholds.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={activePrefs.slaOverdue}
                      onChange={(e) =>
                        onUpdatePrefs({
                          ...activePrefs,
                          slaOverdue: e.target.checked,
                        })
                      }
                      className="mt-0.5 rounded border-slate-300 text-slate-900 shrink-0"
                    />
                  </label>

                  {activePrefs.slaOverdue && (
                    <div className="grid grid-cols-2 gap-2.5 pl-0.5">
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-600">
                          Critical SLA (days)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={activePrefs.criticalSlaDays}
                          onChange={(e) =>
                            onUpdatePrefs({
                              ...activePrefs,
                              criticalSlaDays: Math.max(
                                1,
                                Math.min(365, Number(e.target.value) || 7)
                              ),
                            })
                          }
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono tabular-nums text-slate-900"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-600">
                          High SLA (days)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={activePrefs.highSlaDays}
                          onChange={(e) =>
                            onUpdatePrefs({
                              ...activePrefs,
                              highSlaDays: Math.max(
                                1,
                                Math.min(365, Number(e.target.value) || 14)
                              ),
                            })
                          }
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono tabular-nums text-slate-900"
                        />
                      </label>
                    </div>
                  )}
                </div>

                <label className="flex items-start justify-between gap-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-900">
                      Workspace activity events
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Log additions from Knowledge Base, new reports, and saved templates.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={activePrefs.activityEvents}
                    onChange={(e) =>
                      onUpdatePrefs({
                        ...activePrefs,
                        activityEvents: e.target.checked,
                      })
                    }
                    className="mt-0.5 rounded border-slate-300 text-slate-900 shrink-0"
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {visibleList.length > 0 ? (
                visibleList.map((item) => {
                  const isRead = merged.readSet.has(item.id);
                  const sevClass =
                    SEVERITY_TEXT_CLASS[item.severity || 'info'];
                  return (
                    <div
                      key={item.id}
                      className={`group flex items-start gap-2 px-4 py-3 transition-colors ${
                        isRead
                          ? 'bg-white hover:bg-slate-50'
                          : 'bg-slate-50/80 hover:bg-slate-100/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className="flex-1 min-w-0 text-left space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-semibold ${sevClass}`}>
                            {item.categoryLabel}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                            {item.timestamp}
                          </span>
                        </div>
                        <div
                          className={`text-xs truncate ${
                            isRead
                              ? 'font-medium text-slate-700'
                              : 'font-semibold text-slate-900'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.detail}
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={`Dismiss notification: ${item.title}`}
                        title="Dismiss"
                        onClick={() => onDismiss(item.id)}
                        className="mt-0.5 rounded p-1 text-slate-300 opacity-70 hover:opacity-100 hover:bg-slate-200/60 hover:text-slate-700 shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="px-6 py-10 text-center space-y-1">
                  <div className="text-xs font-semibold text-slate-800">
                    {tab === 'unread'
                      ? "You're all caught up"
                      : 'No notifications yet'}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {tab === 'unread'
                      ? 'No unread alerts or activity events right now.'
                      : 'Alerts for retests, SLA thresholds, and closure readiness appear here automatically.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          {tab !== 'rules' && hasReadEvents && (
            <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 flex justify-end">
              <button
                type="button"
                onClick={onClearReadEvents}
                className="text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
              >
                Clear read events
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

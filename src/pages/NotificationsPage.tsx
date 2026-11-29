import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import type { NotificationCategory, NotificationRecord } from '../types/finance';
import { formatRelativeTime } from '../utils/finance';

type NotifTab = 'all' | NotificationCategory;

function getNotifVisual(notif: NotificationRecord): {
  icon: string;
  boxClass: string;
} {
  if (notif.severity === 'error') {
    return {
      icon: 'warning',
      boxClass: 'bg-error/15 border-error/30 text-on-error-container',
    };
  }
  if (notif.category === 'renewal') {
    return {
      icon: 'autorenew',
      boxClass: 'bg-warning/15 border-warning/30 text-warning',
    };
  }
  if (notif.category === 'goal' || notif.severity === 'success') {
    return {
      icon: 'emoji_events',
      boxClass: 'bg-success/15 border-success/30 text-success',
    };
  }
  if (notif.severity === 'warning') {
    return {
      icon: 'restaurant',
      boxClass: 'bg-warning/15 border-warning/30 text-warning',
    };
  }
  return {
    icon: 'notifications',
    boxClass: 'bg-primary/15 border-primary/30 text-on-primary-container',
  };
}

export function NotificationsPage() {
  const {
    notifications,
    unreadCount,
    loading,
    readNotification,
    readAllNotifications,
    removeNotification,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<NotifTab>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const filtered = useMemo(() => {
    if (activeTab === 'all') return notifications;
    return notifications.filter((n) => n.category === activeTab);
  }, [notifications, activeTab]);

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await readAllNotifications();
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <AppLayout title="Notifications" maxWidthClass="max-w-[1000px]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">Notification Center</h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {unreadCount === 0
              ? 'All caught up — no unread notifications.'
              : `You have ${unreadCount} unread ${unreadCount === 1 ? 'alert' : 'alerts'} across budgets, renewals, and goals.`}
          </p>
        </div>
        <button
          type="button"
          disabled={unreadCount === 0 || markingAll}
          onClick={handleMarkAllRead}
          className="inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-lg hover:bg-surface-container-highest transition-colors disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            done_all
          </span>
          <span>{markingAll ? 'Updating...' : 'Mark all as read'}</span>
        </button>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Notification categories">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'budget', label: 'Budget Warnings' },
            { id: 'renewal', label: 'Renewals' },
            { id: 'goal', label: 'Goals' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Notification List */}
      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 rounded-lg bg-surface-container border border-outline-variant animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-surface-container border border-outline-variant rounded-lg p-gutter-xl text-center flex flex-col items-center gap-3">
          <span className="w-12 h-12 rounded-md bg-surface-container-high text-on-surface-variant flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">notifications_off</span>
          </span>
          <div>
            <h3 className="font-title text-title-md text-on-surface">No notifications here</h3>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Alerts for budget thresholds, upcoming subscription renewals, and goal milestones will
              appear here automatically.
            </p>
          </div>
        </div>
      ) : (
        <section className="flex flex-col gap-3">
          {filtered.map((notif) => {
            const visual = getNotifVisual(notif);
            const isUnread = !notif.read;
            return (
              <article
                key={notif.id}
                className={`bg-surface-container border rounded-lg p-gutter-md flex items-start justify-between gap-gutter-md transition-opacity ${
                  isUnread ? 'border-primary/40' : 'border-outline-variant opacity-75'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-md border flex items-center justify-center shrink-0 ${visual.boxClass}`}
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {visual.icon}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-title text-title-md text-on-surface">{notif.title}</h3>
                      {isUnread && (
                        <span
                          className="w-2 h-2 rounded-full bg-primary shrink-0"
                          aria-label="Unread"
                        />
                      )}
                    </div>
                    <p className="font-body text-body-md text-on-surface-variant mt-0.5">
                      {notif.message}
                    </p>
                    <span className="font-body text-body-sm text-on-surface-variant mt-1 inline-block">
                      {formatRelativeTime(notif.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {isUnread && (
                    <button
                      type="button"
                      onClick={() => readNotification(notif.id)}
                      className="text-label-md text-on-primary-container hover:underline shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeNotification(notif.id)}
                    aria-label="Dismiss notification"
                    className="w-7 h-7 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </AppLayout>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  getTodayIso,
} from '../utils/finance';

interface AppLayoutProps {
  title: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/income', label: 'Income', icon: 'payments' },
  { to: '/expenses', label: 'Expenses', icon: 'receipt_long' },
  { to: '/subscriptions', label: 'Subscriptions', icon: 'autorenew' },
  { to: '/budgets', label: 'Budgets', icon: 'pie_chart' },
  { to: '/savings-goals', label: 'Savings Goals', icon: 'savings' },
  { to: '/reports', label: 'Reports', icon: 'analytics' },
  { to: '/notifications', label: 'Notifications', icon: 'notifications', hasBadge: true },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

export function AppLayout({
  title,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  maxWidthClass = 'max-w-[1440px]',
  children,
}: AppLayoutProps) {
  const { user, profile, logout } = useAuth();
  const { unreadCount, currentMonthBudgetSummary, currency, loading, error } = useFinance();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const displayName = profile?.displayName || user?.displayName || 'Aarav Mehta';
  const email = profile?.email || user?.email || 'user@fintrack.in';
  const photoUrl = profile?.photoUrl || user?.photoURL || '';
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const todayFormatted = formatDisplayDate(getTodayIso());
  const monthNameOnly = formatMonthLabel(currentMonthBudgetSummary.monthKey).split(' ')[0];
  const budgetPct = currentMonthBudgetSummary.pct;
  const barWidth = Math.min(100, budgetPct);
  const budgetBarColor =
    budgetPct >= 100 ? 'bg-error' : budgetPct >= 80 ? 'bg-warning' : 'bg-primary';
  const budgetTextColor =
    budgetPct >= 100 ? 'text-on-error-container' : budgetPct >= 80 ? 'text-warning' : 'text-on-primary-container';

  return (
    <div className="min-h-screen flex bg-surface">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-surface-dim/80 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar — Exact Stitch Layout */}
      <aside
        className={`fixed lg:sticky top-0 inset-y-0 left-0 z-50 ${
          collapsed ? 'w-20' : 'w-64'
        } shrink-0 bg-surface-container-low border-r border-outline-variant h-screen flex flex-col justify-between transition-all duration-surface-enter ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col gap-gutter-lg p-gutter-md overflow-y-auto">
          {/* Brand & Collapse Toggle */}
          <div className="flex items-center justify-between px-2 py-1">
            <Link to="/dashboard" className="flex items-center gap-gutter-sm group min-w-0">
              <div className="w-9 h-9 rounded-md bg-primary flex items-center justify-center text-on-primary shrink-0">
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 17l6-6 4 4 8-8" />
                  <path d="M17 7h4v4" />
                </svg>
              </div>
              {!collapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-md text-on-surface tracking-tight truncate">
                    FinTrack
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant truncate">
                    Smart Finance
                  </span>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {collapsed ? 'dock_to_right' : 'dock_to_left'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          {/* Primary Navigation Links */}
          <nav aria-label="Primary Navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center ${
                    item.hasBadge && !collapsed ? 'justify-between' : ''
                  } gap-3 px-3 py-2.5 rounded font-label text-label-lg transition-colors duration-state-change ${
                    isActive
                      ? 'bg-primary/15 text-on-primary-container border border-primary/30'
                      : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface border border-transparent'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[20px] shrink-0 ${
                          isActive ? 'material-symbols-filled' : ''
                        }`}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {item.hasBadge && !collapsed && unreadCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-on-primary font-label text-label-sm tabular-nums shrink-0">
                        {unreadCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer Card — Monthly Budget Progress */}
        {!collapsed && (
          <div className="p-gutter-md border-t border-outline-variant">
            <Link
              to="/budgets"
              className="block bg-surface-container border border-outline-variant hover:border-primary/40 rounded-md p-3 flex flex-col gap-2 transition-colors duration-state-change"
            >
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-on-surface">
                  {monthNameOnly} Budget
                </span>
                <span className={`font-label text-label-sm tabular-nums ${budgetTextColor}`}>
                  {budgetPct}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                <div
                  className={`h-full rounded-full ${budgetBarColor} transition-all duration-surface-enter`}
                  style={{ width: `${barWidth}%` }}
                />
              </div>
              <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {formatCurrency(currentMonthBudgetSummary.totalSpent, currency)} of{' '}
                {formatCurrency(currentMonthBudgetSummary.totalLimit, currency)}
              </span>
            </Link>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Header */}
        <header className="h-16 bg-surface-container-low border-b border-outline-variant px-gutter-lg flex items-center justify-between gap-gutter-md sticky top-0 z-30">
          <div className="flex items-center gap-gutter-md min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                menu
              </span>
            </button>
            <h1 className="font-headline text-title-lg text-on-surface truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-gutter-md shrink-0">
            {/* Global / Contextual Search */}
            {onSearchChange && (
              <div className="hidden md:flex items-center relative w-64">
                <span
                  className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={searchValue || ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full pl-9 pr-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
            )}

            {/* Current Date Pill */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                calendar_today
              </span>
              <span className="font-label text-label-md tabular-nums">{todayFormatted}</span>
            </div>

            {/* Notification Bell Icon */}
            <Link
              to="/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                notifications
              </span>
              {unreadCount > 0 && (
                <span
                  className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-primary text-on-primary font-label text-label-sm flex items-center justify-center tabular-nums"
                  aria-hidden="true"
                >
                  {unreadCount}
                </span>
              )}
            </Link>

            {/* User Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full bg-surface-container border border-outline-variant hover:bg-surface-container-high transition-colors duration-state-change"
              >
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-primary/20 text-on-primary-container font-label text-label-sm flex items-center justify-center">
                    {initials}
                  </div>
                )}
                <span className="hidden sm:inline font-label text-label-md text-on-surface max-w-[140px] truncate">
                  {displayName}
                </span>
                <span
                  className="material-symbols-outlined text-[16px] text-on-surface-variant"
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-surface-container-high border border-outline-variant rounded-md py-1.5 z-40 shadow-lg">
                  <div className="px-3 py-2 border-b border-outline-variant">
                    <p className="font-label text-label-md text-on-surface truncate">{displayName}</p>
                    <p className="font-body text-body-sm text-on-surface-variant truncate">{email}</p>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-body-sm text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      person
                    </span>
                    <span>Account Settings</span>
                  </Link>
                  <Link
                    to="/reports"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-body-sm text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      download
                    </span>
                    <span>Monthly Statement</span>
                  </Link>
                  <div className="my-1 border-t border-outline-variant" />
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      void logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-body-sm text-on-error-container hover:bg-error-container/50 text-left"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      logout
                    </span>
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Page Content */}
        <main className={`flex-1 p-gutter-lg flex flex-col gap-section ${maxWidthClass} w-full mx-auto`}>
          {error && (
            <div
              role="alert"
              className="p-gutter-md rounded-lg bg-error-container/50 border border-error/40 text-on-error-container flex items-center gap-2.5"
            >
              <span className="material-symbols-outlined text-[20px] text-error shrink-0" aria-hidden="true">
                error
              </span>
              <span className="font-body text-body-md">{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col gap-section animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-36 bg-surface-container border border-outline-variant rounded-lg p-gutter-lg"
                  />
                ))}
              </div>
              <div className="h-72 bg-surface-container border border-outline-variant rounded-lg" />
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

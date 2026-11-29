import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import {
  BILLING_CYCLES,
  FIELD_LIMITS,
  SUBSCRIPTION_CATEGORIES,
  type BillingCycle,
  type SubscriptionCategory,
  type SubscriptionRecord,
} from '../types/finance';
import {
  calculateNextRenewalDate,
  formatCurrency,
  formatDisplayDate,
  getBillingCycleLabel,
  getCurrentMonthKey,
  getDaysUntil,
  getSubscriptionAnnualCost,
  getSubscriptionMonthlyCost,
  getTodayIso,
  roundMoney,
} from '../utils/finance';

function getCategoryIcon(cat: SubscriptionCategory, name: string): { icon: string; style: string } {
  const lower = name.toLowerCase();
  if (lower.includes('spotify')) {
    return { icon: 'graphic_eq', style: 'bg-success/15 border-success/30 text-success' };
  }
  if (lower.includes('netflix')) {
    return { icon: 'movie', style: 'bg-error/15 border-error/30 text-on-error-container' };
  }
  if (cat === 'Cloud') {
    return { icon: 'cloud', style: 'bg-primary/15 border-primary/30 text-on-primary-container' };
  }
  if (cat === 'Productivity') {
    return { icon: 'palette', style: 'bg-primary/15 border-primary/30 text-on-primary-container' };
  }
  if (cat === 'Fitness') {
    return {
      icon: 'fitness_center',
      style: 'bg-secondary/15 border-secondary/30 text-on-secondary-container',
    };
  }
  if (cat === 'Entertainment') {
    return { icon: 'live_tv', style: 'bg-warning/15 border-warning/30 text-warning' };
  }
  return { icon: 'autorenew', style: 'bg-primary/15 border-primary/30 text-on-primary-container' };
}

export function SubscriptionsPage() {
  const {
    subscriptions,
    expenses,
    currency,
    addSubscription,
    editSubscription,
    changeSubscriptionStatus,
    removeSubscription,
  } = useFinance();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | SubscriptionCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'CANCELLED'>('ALL');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubscriptionRecord | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [category, setCategory] = useState<SubscriptionCategory>('Entertainment');
  const [nextRenewalDate, setNextRenewalDate] = useState(
    calculateNextRenewalDate(getTodayIso(), 'MONTHLY')
  );
  const [paymentMethod, setPaymentMethod] = useState('HDFC UPI');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const metrics = useMemo(() => {
    const active = subscriptions.filter((s) => s.status === 'ACTIVE');
    const monthlyRecurring = roundMoney(
      active.reduce((acc, s) => acc + getSubscriptionMonthlyCost(s), 0)
    );
    const annualRecurring = roundMoney(
      active.reduce((acc, s) => acc + getSubscriptionAnnualCost(s), 0)
    );
    const dueNext7 = active.filter((s) => {
      const days = getDaysUntil(s.nextRenewalDate);
      return days >= 0 && days <= 7;
    });
    const dueNext7Total = roundMoney(dueNext7.reduce((acc, s) => acc + s.amount, 0));

    const curMonthSpend = roundMoney(
      expenses
        .filter((e) => e.date.startsWith(getCurrentMonthKey()))
        .reduce((acc, e) => acc + e.amount, 0)
    );
    const spendShare =
      curMonthSpend > 0 ? Math.round((monthlyRecurring / curMonthSpend) * 1000) / 10 : 0;

    const cycleCounts = new Map<BillingCycle, number>();
    active.forEach((s) => cycleCounts.set(s.billingCycle, (cycleCounts.get(s.billingCycle) || 0) + 1));
    const cycleSummary = Array.from(cycleCounts.entries())
      .map(([c, count]) => `${count} ${getBillingCycleLabel(c).toLowerCase()}`)
      .join(' • ');

    return {
      activeCount: active.length,
      cancelledCount: subscriptions.length - active.length,
      monthlyRecurring,
      annualRecurring,
      dueNext7,
      dueNext7Total,
      spendShare,
      cycleSummary: cycleSummary || 'No active cycles',
    };
  }, [subscriptions, expenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptions.filter((sub) => {
      const matchCat = catFilter === 'all' || sub.category === catFilter;
      const matchStatus = statusFilter === 'ALL' || sub.status === statusFilter;
      const matchQ =
        !q ||
        sub.name.toLowerCase().includes(q) ||
        sub.category.toLowerCase().includes(q) ||
        sub.paymentMethod.toLowerCase().includes(q);
      return matchCat && matchStatus && matchQ;
    });
  }, [subscriptions, catFilter, statusFilter, search]);

  function openAddModal() {
    setEditing(null);
    setName('');
    setAmount('');
    setBillingCycle('MONTHLY');
    setCategory('Entertainment');
    setNextRenewalDate(calculateNextRenewalDate(getTodayIso(), 'MONTHLY'));
    setPaymentMethod('HDFC UPI');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(sub: SubscriptionRecord) {
    setEditing(sub);
    setName(sub.name);
    setAmount(String(sub.amount));
    setBillingCycle(sub.billingCycle);
    setCategory(sub.category);
    setNextRenewalDate(sub.nextRenewalDate);
    setPaymentMethod(sub.paymentMethod);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    const numeric = Number(amount);
    if (!trimmed || !Number.isFinite(numeric) || numeric <= 0) {
      setFormError('Please enter a service name and valid positive amount.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: trimmed,
        category,
        amount: numeric,
        billingCycle,
        nextRenewalDate,
        paymentMethod: paymentMethod.trim() || 'HDFC UPI',
      };
      if (editing) {
        await editSubscription(editing.id, payload);
      } else {
        await addSubscription(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save subscription.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(sub: SubscriptionRecord) {
    const nextStatus = sub.status === 'ACTIVE' ? 'CANCELLED' : 'ACTIVE';
    const nextDate =
      nextStatus === 'ACTIVE' && getDaysUntil(sub.nextRenewalDate) < 0
        ? calculateNextRenewalDate(getTodayIso(), sub.billingCycle)
        : sub.nextRenewalDate;
    await changeSubscriptionStatus(sub.id, nextStatus, nextDate);
  }

  return (
    <AppLayout
      title="Subscriptions"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search subscriptions..."
    >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            Recurring Subscriptions
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Keep track of active memberships, billing cycles, and upcoming renewals.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-gutter-md py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container hover:text-on-primary-container transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span>Add Subscription</span>
        </button>
      </div>

      {/* 4 Recurring Payment Summary KPI Cards */}
      <section
        aria-label="Subscription Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              Active Subscriptions
            </span>
            <span
              className="material-symbols-outlined text-[20px] text-on-primary-container"
              aria-hidden="true"
            >
              subscriptions
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {metrics.activeCount}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant">
            {metrics.cycleSummary}
          </span>
        </article>

        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              Monthly Recurring
            </span>
            <span
              className="material-symbols-outlined text-[20px] text-on-secondary-container"
              aria-hidden="true"
            >
              calendar_month
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(metrics.monthlyRecurring, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {metrics.spendShare}% of monthly spend
          </span>
        </article>

        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              Annual Recurring
            </span>
            <span className="material-symbols-outlined text-[20px] text-success" aria-hidden="true">
              trending_up
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(metrics.annualRecurring, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant">
            Projected 12-month total (active only)
          </span>
        </article>

        <article className="h-full bg-surface-container border border-warning/40 rounded-lg p-gutter-lg flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              Due Next 7 Days
            </span>
            <span className="material-symbols-outlined text-[20px] text-warning" aria-hidden="true">
              schedule
            </span>
          </div>
          <p className="font-headline text-headline-lg text-warning tabular-nums">
            {formatCurrency(metrics.dueNext7Total, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant truncate">
            {metrics.dueNext7.length > 0
              ? metrics.dueNext7.map((s) => s.name).join(' & ')
              : 'No renewals in next 7 days'}
          </span>
        </article>
      </section>

      {/* Upcoming Renewals Banner */}
      {metrics.dueNext7.length > 0 && (
        <section className="bg-surface-container border border-warning/40 rounded-lg p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-md bg-warning/15 border border-warning/30 flex items-center justify-center text-warning shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                event_upcoming
              </span>
            </div>
            <div>
              <h3 className="font-title text-title-md text-on-surface">Upcoming Renewals</h3>
              <p className="font-body text-body-md text-on-surface-variant">
                {metrics.dueNext7
                  .map((s) => {
                    const d = getDaysUntil(s.nextRenewalDate);
                    return `${s.name} (${formatCurrency(s.amount, currency)}) renews ${
                      d === 0 ? 'today' : `in ${d} ${d === 1 ? 'day' : 'days'}`
                    } on ${formatDisplayDate(s.nextRenewalDate)}`;
                  })
                  .join(', ')}
                . Subscriptions are tracked as reminders and never auto-deducted.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-warning-container/70 text-on-warning-container border border-warning/30 font-label text-label-sm whitespace-nowrap shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true" />
            <span>{metrics.dueNext7.length} Renewing Soon</span>
          </span>
        </section>
      )}

      {/* Category & Status Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Subscription category filters"
        >
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
              catFilter === 'all'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            All Categories
          </button>
          {(['Entertainment', 'Productivity', 'Cloud', 'Fitness', 'Utilities'] as SubscriptionCategory[]).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                  catFilter === cat
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {cat === 'Cloud' ? 'Cloud & Storage' : cat}
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'CANCELLED')}
            aria-label="Filter by subscription status"
            className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only ({metrics.activeCount})</option>
            <option value="CANCELLED">Cancelled ({metrics.cancelledCount})</option>
          </select>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Showing {filtered.length} {filtered.length === 1 ? 'subscription' : 'subscriptions'}
          </span>
        </div>
      </div>

      {/* Subscription Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-surface-container border border-outline-variant rounded-lg p-gutter-xl text-center">
          <p className="font-body text-body-md text-on-surface-variant">
            No subscriptions match your current filters.
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch">
          {filtered.map((sub) => {
            const isCancelled = sub.status === 'CANCELLED';
            const days = getDaysUntil(sub.nextRenewalDate);
            const isDueSoon = !isCancelled && days >= 0 && days <= 7;
            const monthlyEq = getSubscriptionMonthlyCost(sub);
            const { icon, style } = getCategoryIcon(sub.category, sub.name);

            return (
              <article
                key={sub.id}
                className={`h-full bg-surface-container border rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors ${
                  isCancelled
                    ? 'border-outline-variant opacity-75'
                    : isDueSoon
                      ? 'border-warning/40 hover:border-warning'
                      : 'border-outline-variant hover:border-primary/40'
                }`}
              >
                <header className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-md border flex items-center justify-center shrink-0 ${style}`}
                    >
                      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                        {icon}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-title text-title-md text-on-surface truncate">
                        {sub.name}
                      </h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {getBillingCycleLabel(sub.billingCycle)} • {sub.category}
                      </p>
                    </div>
                  </div>
                  {isCancelled ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant border border-outline-variant font-label text-label-sm whitespace-nowrap shrink-0">
                      Cancelled
                    </span>
                  ) : isDueSoon ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-warning-container/70 text-on-warning-container border border-warning/30 font-label text-label-sm whitespace-nowrap shrink-0">
                      {days === 0 ? 'Due today' : `Due in ${days} ${days === 1 ? 'day' : 'days'}`}
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container/70 text-on-success-container border border-success/30 font-label text-label-sm whitespace-nowrap shrink-0">
                      {days < 0 ? 'Overdue' : `In ${days} days`}
                    </span>
                  )}
                </header>

                <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
                  <div>
                    <p className="font-headline text-headline-md text-on-surface tabular-nums">
                      {formatCurrency(isCancelled ? sub.amount : monthlyEq, currency)}
                      <span className="text-body-sm text-on-surface-variant font-normal">/mo</span>
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {isCancelled
                        ? 'Excluded from recurring costs'
                        : `Renews ${formatDisplayDate(sub.nextRenewalDate)}`}
                      {sub.billingCycle !== 'MONTHLY' && !isCancelled
                        ? ` (${formatCurrency(sub.amount, currency)} billed)`
                        : ''}
                    </p>
                  </div>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {sub.paymentMethod}
                  </span>
                </div>

                <footer className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(sub)}
                    className={`px-3 py-1.5 rounded font-label text-label-md transition-colors ${
                      isCancelled
                        ? 'bg-primary/15 text-on-primary-container border border-primary/30 hover:bg-primary/25'
                        : 'bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {isCancelled ? 'Reactivate' : 'Cancel'}
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(sub)}
                      aria-label={`Edit ${sub.name}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        edit
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeSubscription(sub.id)}
                      aria-label={`Delete ${sub.name}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-error-container/60 hover:text-on-error-container"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </div>
                </footer>
              </article>
            );
          })}
        </section>
      )}

      {/* Add / Edit Subscription Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-modal-title"
        >
          <div className="w-full max-w-md bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 id="sub-modal-title" className="font-title text-title-lg text-on-surface">
                {editing ? 'Edit Subscription' : 'Add Subscription'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface-variant">
                  Service Name
                </span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.subscriptionNameMax}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., YouTube Premium"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Billing Cost ({currency})
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="149"
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Billing Cycle
                  </span>
                  <select
                    value={billingCycle}
                    onChange={(e) => {
                      const nextCycle = e.target.value as BillingCycle;
                      setBillingCycle(nextCycle);
                      if (!editing) {
                        setNextRenewalDate(calculateNextRenewalDate(getTodayIso(), nextCycle));
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    {BILLING_CYCLES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SubscriptionCategory)}
                    className="w-full px-3 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    {SUBSCRIPTION_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c === 'Cloud' ? 'Cloud & Storage' : c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Next Renewal
                  </span>
                  <input
                    type="date"
                    required
                    value={nextRenewalDate}
                    onChange={(e) => setNextRenewalDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface-variant">
                  Payment Method
                </span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.paymentMethodMax}
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  placeholder="HDFC UPI"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>

              {formError && (
                <p className="text-body-sm text-on-error-container" role="alert">
                  {formError}
                </p>
              )}

              <footer className="flex items-center justify-end gap-gutter-sm pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-gutter-md py-2 rounded text-on-surface-variant hover:bg-surface-container-high font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container font-label text-label-lg disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update Subscription' : 'Save Subscription'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

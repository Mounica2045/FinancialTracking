import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import { FIELD_LIMITS, type BudgetRecord } from '../types/finance';
import {
  computeBudgetProgress,
  formatCurrency,
  formatMonthLabel,
  getCurrentMonthKey,
  getCurrencySymbol,
  getRecentMonthKeys,
  roundMoney,
  type ComputedBudget,
} from '../utils/finance';

type StatusFilter = 'all' | 'exceeded' | 'warning' | 'ontrack';

function getBudgetIcon(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes('shop')) return 'shopping_bag';
  if (lower.includes('food') || lower.includes('dining') || lower.includes('grocer')) return 'restaurant';
  if (lower.includes('hous') || lower.includes('rent') || lower.includes('util')) return 'home';
  if (lower.includes('sub') || lower.includes('media')) return 'autorenew';
  if (lower.includes('trans') || lower.includes('fuel') || lower.includes('travel')) return 'directions_car';
  if (lower.includes('health') || lower.includes('well') || lower.includes('fit')) return 'favorite';
  if (lower.includes('edu') || lower.includes('course')) return 'school';
  return 'category';
}

function getDaysLeftLabel(monthKey: string): string {
  const currentMonth = getCurrentMonthKey();
  if (monthKey < currentMonth) return 'Cycle completed';
  if (monthKey > currentMonth) return 'Upcoming cycle';
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const left = Math.max(0, lastDay - now.getDate());
  return left === 1 ? '1 day left in cycle' : `${left} days left in cycle`;
}

export function BudgetsPage() {
  const { budgets, expenses, currency, loading, addBudget, editBudget, removeBudget } = useFinance();

  const currentMonthKey = getCurrentMonthKey();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetRecord | null>(null);
  const [catInput, setCatInput] = useState('');
  const [limitInput, setLimitInput] = useState('');
  const [thresholdInput, setThresholdInput] = useState('85');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation
  const [deletingBudget, setDeletingBudget] = useState<BudgetRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const monthOptions = useMemo(() => {
    const recent = getRecentMonthKeys(6).reverse();
    const set = new Set<string>(recent);
    budgets.forEach((b) => set.add(b.month));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [budgets]);

  // All budgets for selected month with real expense computation
  const monthBudgets = useMemo<ComputedBudget[]>(() => {
    const statusOrder = { exceeded: 0, warning: 1, ontrack: 2 };
    return budgets
      .filter((b) => b.month === selectedMonth)
      .map((b) => computeBudgetProgress(b, expenses))
      .sort((a, b) => {
        if (statusOrder[a.status] !== statusOrder[b.status]) {
          return statusOrder[a.status] - statusOrder[b.status];
        }
        return b.percentage - a.percentage;
      });
  }, [budgets, expenses, selectedMonth]);

  const filteredBudgets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthBudgets.filter((b) => {
      const statusOk = statusFilter === 'all' || b.status === statusFilter;
      const nameOk = !q || b.category.toLowerCase().includes(q);
      return statusOk && nameOk;
    });
  }, [monthBudgets, statusFilter, searchQuery]);

  const summary = useMemo(() => {
    const totalLimit = roundMoney(monthBudgets.reduce((acc, b) => acc + b.limitAmount, 0));
    const totalSpent = roundMoney(monthBudgets.reduce((acc, b) => acc + b.spent, 0));
    const remaining = roundMoney(totalLimit - totalSpent);
    const pct = totalLimit > 0 ? roundMoney((totalSpent / totalLimit) * 100) : 0;
    const exceededCount = monthBudgets.filter((b) => b.status === 'exceeded').length;
    const warningCount = monthBudgets.filter((b) => b.status === 'warning').length;
    return { totalLimit, totalSpent, remaining, pct, exceededCount, warningCount };
  }, [monthBudgets]);

  const openCreateModal = () => {
    setEditingBudget(null);
    setCatInput('');
    setLimitInput('');
    setThresholdInput('85');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (b: BudgetRecord) => {
    setEditingBudget(b);
    setCatInput(b.category);
    setLimitInput(String(b.limitAmount));
    setThresholdInput(String(b.alertThreshold));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const category = catInput.trim();
    const limitAmount = Number(limitInput);
    const alertThreshold = Number(thresholdInput);

    if (!category || category.length > FIELD_LIMITS.budgetCategoryMax) {
      setFormError(`Please enter a category name (max ${FIELD_LIMITS.budgetCategoryMax} characters).`);
      return;
    }
    if (!Number.isFinite(limitAmount) || limitAmount < 100 || limitAmount > FIELD_LIMITS.maxAmount) {
      setFormError(`Please enter a monthly limit of at least ${getCurrencySymbol(currency)}100.`);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (editingBudget) {
        await editBudget(editingBudget.id, {
          category,
          month: editingBudget.month,
          limitAmount,
          alertThreshold,
        });
      } else {
        await addBudget({
          category,
          month: selectedMonth,
          limitAmount,
          alertThreshold,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save budget.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingBudget) return;
    setDeleting(true);
    try {
      await removeBudget(deletingBudget.id);
      setDeletingBudget(null);
    } finally {
      setDeleting(false);
    }
  };

  const overallBarColor =
    summary.pct > 100 ? 'bg-error' : summary.pct >= 80 ? 'bg-warning' : 'bg-success';

  const alertSummaryText =
    summary.exceededCount > 0 || summary.warningCount > 0
      ? [
          summary.exceededCount > 0 ? `${summary.exceededCount} Exceeded` : null,
          summary.warningCount > 0 ? `${summary.warningCount} Near Limit` : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : 'All categories on track';

  return (
    <AppLayout
      title="Budget Management"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search budget categories..."
    >
      {/* Header & Month Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            Monthly Budgets — {formatMonthLabel(selectedMonth)}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Set category limits and monitor real-time spending thresholds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="relative inline-flex items-center">
            <span
              className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 pointer-events-none"
              aria-hidden="true"
            >
              calendar_month
            </span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Select budget month"
              className="pl-9 pr-8 py-2.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-lg focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-gutter-md py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container hover:text-on-primary-container transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Create Budget</span>
          </button>
        </div>
      </div>

      {/* Overall Monthly Budget Summary */}
      <section className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <div className="bg-surface-container-low/70 border border-outline-variant rounded-md p-gutter-md flex items-start justify-between gap-3">
            <div>
              <span className="font-label text-label-md text-on-surface-variant">
                Overall Monthly Budget
              </span>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                {formatCurrency(summary.totalLimit, currency)}
              </p>
              <span className="font-body text-body-sm text-on-surface-variant mt-1 inline-block">
                {monthBudgets.length} active {monthBudgets.length === 1 ? 'category' : 'categories'}
              </span>
            </div>
            <span className="w-10 h-10 rounded-md bg-primary/15 text-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                account_balance_wallet
              </span>
            </span>
          </div>

          <div className="bg-surface-container-low/70 border border-outline-variant rounded-md p-gutter-md flex items-start justify-between gap-3">
            <div>
              <span className="font-label text-label-md text-on-surface-variant">Total Spent</span>
              <p
                className={`font-headline text-headline-lg tabular-nums mt-1 ${
                  summary.pct > 100
                    ? 'text-error'
                    : summary.pct >= 80
                    ? 'text-warning'
                    : 'text-on-surface'
                }`}
              >
                {formatCurrency(summary.totalSpent, currency)}
              </p>
              <span className="font-body text-body-sm text-on-surface-variant tabular-nums mt-1 inline-block">
                {summary.pct.toFixed(1)}% of monthly limit
              </span>
            </div>
            <span className="w-10 h-10 rounded-md bg-warning-container/60 text-on-warning-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                trending_up
              </span>
            </span>
          </div>

          <div className="bg-surface-container-low/70 border border-outline-variant rounded-md p-gutter-md flex items-start justify-between gap-3">
            <div>
              <span className="font-label text-label-md text-on-surface-variant">
                Remaining Budget
              </span>
              <p
                className={`font-headline text-headline-lg tabular-nums mt-1 ${
                  summary.remaining < 0 ? 'text-error' : 'text-success'
                }`}
              >
                {formatCurrency(summary.remaining, currency)}
              </p>
              <span className="font-body text-body-sm text-on-surface-variant tabular-nums mt-1 inline-block">
                {getDaysLeftLabel(selectedMonth)}
              </span>
            </div>
            <span className="w-10 h-10 rounded-md bg-success-container/60 text-on-success-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                savings
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {summary.pct.toFixed(1)}% of total monthly budget used (
              {formatCurrency(summary.totalSpent, currency)} of{' '}
              {formatCurrency(summary.totalLimit, currency)})
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-label text-label-sm ${
                summary.exceededCount > 0
                  ? 'bg-error-container/70 text-on-error-container border-error/30'
                  : summary.warningCount > 0
                  ? 'bg-warning-container/70 text-on-warning-container border-warning/30'
                  : 'bg-success-container/70 text-on-success-container border-success/30'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  summary.exceededCount > 0
                    ? 'bg-error'
                    : summary.warningCount > 0
                    ? 'bg-warning'
                    : 'bg-success'
                }`}
                aria-hidden="true"
              />
              <span>{alertSummaryText}</span>
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden">
            <div
              className={`h-full rounded-full ${overallBarColor} transition-all duration-surface-enter`}
              style={{ width: `${Math.min(100, summary.pct)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter budgets by status">
          {(
            [
              { id: 'all', label: 'All Categories' },
              { id: 'exceeded', label: 'Exceeded' },
              { id: 'warning', label: 'Near Limit' },
              { id: 'ontrack', label: 'On Track' },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
          Showing {filteredBudgets.length}{' '}
          {filteredBudgets.length === 1 ? 'category' : 'categories'}
        </span>
      </div>

      {/* Category Budgets Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-44 rounded-lg bg-surface-container border border-outline-variant animate-pulse"
            />
          ))}
        </div>
      ) : filteredBudgets.length === 0 ? (
        <div className="bg-surface-container border border-outline-variant rounded-lg p-gutter-xl text-center flex flex-col items-center gap-3">
          <span className="w-12 h-12 rounded-md bg-surface-container-high text-on-surface-variant flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">pie_chart</span>
          </span>
          <div>
            <h3 className="font-title text-title-md text-on-surface">No budgets found</h3>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              {monthBudgets.length === 0
                ? `Create a category budget for ${formatMonthLabel(selectedMonth)} to start tracking spending limits.`
                : 'Try adjusting your status filter or search query.'}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-1 inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container hover:text-on-primary-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Create Budget</span>
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
          {filteredBudgets.map((b) => {
            const isExceeded = b.status === 'exceeded';
            const isWarning = b.status === 'warning';
            const borderClass = isExceeded
              ? 'border-error/45'
              : isWarning
              ? 'border-warning/40'
              : 'border-outline-variant';
            const iconBoxClass = isExceeded
              ? 'bg-error-container/70 text-on-error-container border-error/30'
              : isWarning
              ? 'bg-warning-container/60 text-on-warning-container border-warning/30'
              : 'bg-primary/15 text-on-primary-container border-primary/30';
            const barClass = isExceeded ? 'bg-error' : isWarning ? 'bg-warning' : 'bg-success';

            return (
              <article
                key={b.id}
                className={`bg-surface-container border ${borderClass} rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md`}
              >
                <header className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-md border flex items-center justify-center shrink-0 ${iconBoxClass}`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {getBudgetIcon(b.category)}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-title text-title-md text-on-surface truncate">
                        {b.category}
                      </h3>
                      <p
                        className={`font-body text-body-sm tabular-nums ${
                          isExceeded
                            ? 'text-on-error-container'
                            : isWarning
                            ? 'text-warning'
                            : 'text-success'
                        }`}
                      >
                        {isExceeded
                          ? `${formatCurrency(Math.abs(b.remaining), currency)} over limit`
                          : `${formatCurrency(b.remaining, currency)} remaining`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isExceeded ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-error-container/70 text-on-error-container border border-error/30 font-label text-label-sm">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          error
                        </span>
                        <span>Exceeded · {b.percentage}%</span>
                      </span>
                    ) : isWarning ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-warning-container/70 text-on-warning-container border border-warning/30 font-label text-label-sm">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          warning
                        </span>
                        <span>Near Limit · {b.percentage}%</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container/70 text-on-success-container border border-success/30 font-label text-label-sm">
                        <span>On Track · {b.percentage}%</span>
                      </span>
                    )}
                  </div>
                </header>

                <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barClass} transition-all duration-surface-enter`}
                    style={{ width: `${Math.min(100, b.percentage)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-body-sm text-on-surface-variant tabular-nums">
                  <div className="flex items-center gap-4">
                    <span>
                      Spent:{' '}
                      <strong className="text-on-surface font-medium">
                        {formatCurrency(b.spent, currency)}
                      </strong>
                    </span>
                    <span>Limit: {formatCurrency(b.limitAmount, currency)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(b)}
                      aria-label={`Edit ${b.category} budget`}
                      className="w-7 h-7 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingBudget(b)}
                      aria-label={`Delete ${b.category} budget`}
                      className="w-7 h-7 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-error-container/60 hover:text-on-error-container transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Create / Edit Budget Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="budget-modal-title"
        >
          <div className="w-full max-w-md bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 id="budget-modal-title" className="font-title text-title-lg text-on-surface">
                {editingBudget ? 'Edit Category Budget' : 'Create Category Budget'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </header>
            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface-variant">
                  Category Name
                </span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.budgetCategoryMax}
                  value={catInput}
                  onChange={(e) => setCatInput(e.target.value)}
                  placeholder="e.g., Food & Dining, Education & Courses"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Monthly Limit ({getCurrencySymbol(currency)})
                  </span>
                  <input
                    type="number"
                    min="100"
                    step="any"
                    required
                    value={limitInput}
                    onChange={(e) => setLimitInput(e.target.value)}
                    placeholder="5000"
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Alert Threshold
                  </span>
                  <select
                    value={thresholdInput}
                    onChange={(e) => setThresholdInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    <option value="80">At 80% used</option>
                    <option value="85">At 85% used</option>
                    <option value="90">At 90% used</option>
                  </select>
                </label>
              </div>
              {formError && (
                <p className="font-body text-body-sm text-on-error-container">{formError}</p>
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
                  disabled={submitting}
                  className="px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container font-label text-label-lg disabled:opacity-60"
                >
                  {submitting
                    ? 'Saving...'
                    : editingBudget
                    ? 'Save Budget'
                    : 'Create Budget'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Delete Budget Confirmation Modal */}
      {deletingBudget && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-on-surface">Delete category budget?</h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Remove the <strong className="text-on-surface">{deletingBudget.category}</strong>{' '}
              budget for {formatMonthLabel(deletingBudget.month)}? Your recorded expenses will not
              be affected.
            </p>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setDeletingBudget(null)}
                className="px-gutter-md py-2 rounded text-on-surface-variant hover:bg-surface-container-high font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-gutter-md py-2 rounded bg-error text-on-error font-label text-label-lg disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

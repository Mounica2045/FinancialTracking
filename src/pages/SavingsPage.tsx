import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import { FIELD_LIMITS, type SavingsGoalRecord } from '../types/finance';
import {
  formatCurrency,
  formatDisplayDate,
  getCurrencySymbol,
  roundMoney,
} from '../utils/finance';

type GoalFilter = 'all' | 'inprogress' | 'near' | 'completed';

const GOAL_ICON_OPTIONS = [
  { value: 'laptop_mac', label: 'Laptop / Tech' },
  { value: 'shield', label: 'Emergency Fund' },
  { value: 'flight_takeoff', label: 'Travel' },
  { value: 'home', label: 'Home' },
  { value: 'directions_car', label: 'Vehicle' },
  { value: 'school', label: 'Education' },
  { value: 'menu_book', label: 'Personal' },
  { value: 'stars', label: 'Milestone' },
];

function getGoalCategoryStatus(goal: SavingsGoalRecord): 'completed' | 'near' | 'inprogress' {
  if (goal.status === 'COMPLETED' || goal.savedAmount >= goal.targetAmount) return 'completed';
  const pct = goal.targetAmount > 0 ? (goal.savedAmount / goal.targetAmount) * 100 : 0;
  if (pct >= 75) return 'near';
  return 'inprogress';
}

export function SavingsPage() {
  const {
    savingsGoals,
    currency,
    loading,
    addSavingsGoal,
    contributeToGoal,
    withdrawFromGoal,
    removeSavingsGoal,
  } = useFinance();

  const [filter, setFilter] = useState<GoalFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Goal Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalInitial, setGoalInitial] = useState('0');
  const [goalDate, setGoalDate] = useState('2027-06-30');
  const [goalIcon, setGoalIcon] = useState('stars');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Contribution / Withdrawal Modal
  const [adjustGoal, setAdjustGoal] = useState<SavingsGoalRecord | null>(null);
  const [adjustMode, setAdjustMode] = useState<'contribute' | 'withdraw'>('contribute');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);

  // Delete confirmation
  const [deletingGoal, setDeletingGoal] = useState<SavingsGoalRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const summary = useMemo(() => {
    const totalSaved = roundMoney(savingsGoals.reduce((acc, g) => acc + g.savedAmount, 0));
    const totalTarget = roundMoney(savingsGoals.reduce((acc, g) => acc + g.targetAmount, 0));
    const completedCount = savingsGoals.filter(
      (g) => g.status === 'COMPLETED' || g.savedAmount >= g.targetAmount
    ).length;
    const remaining = roundMoney(Math.max(0, totalTarget - totalSaved));
    const pct = totalTarget > 0 ? roundMoney((totalSaved / totalTarget) * 100) : 0;
    return { totalSaved, totalTarget, completedCount, remaining, pct };
  }, [savingsGoals]);

  const filteredGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savingsGoals
      .filter((g) => {
        const st = getGoalCategoryStatus(g);
        const statusOk =
          filter === 'all' ||
          (filter === 'inprogress' && st !== 'completed') ||
          filter === st;
        const nameOk = !q || g.name.toLowerCase().includes(q);
        return statusOk && nameOk;
      })
      .sort((a, b) => {
        const aComp = a.status === 'COMPLETED' ? 1 : 0;
        const bComp = b.status === 'COMPLETED' ? 1 : 0;
        if (aComp !== bComp) return aComp - bComp;
        const aPct = a.targetAmount > 0 ? a.savedAmount / a.targetAmount : 0;
        const bPct = b.targetAmount > 0 ? b.savedAmount / b.targetAmount : 0;
        return bPct - aPct;
      });
  }, [savingsGoals, filter, searchQuery]);

  const openCreateModal = () => {
    setGoalName('');
    setGoalTarget('');
    setGoalInitial('0');
    setGoalDate('2027-06-30');
    setGoalIcon('stars');
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = goalName.trim();
    const targetAmount = Number(goalTarget);
    const savedAmount = Number(goalInitial) || 0;

    if (!name || name.length > FIELD_LIMITS.goalNameMax) {
      setCreateError(`Please enter a goal name (max ${FIELD_LIMITS.goalNameMax} characters).`);
      return;
    }
    if (!Number.isFinite(targetAmount) || targetAmount < 1000 || targetAmount > FIELD_LIMITS.maxAmount) {
      setCreateError(`Please enter a target amount of at least ${getCurrencySymbol(currency)}1,000.`);
      return;
    }
    if (!Number.isFinite(savedAmount) || savedAmount < 0 || savedAmount > targetAmount) {
      setCreateError('Initial deposit must be between 0 and the target amount.');
      return;
    }
    if (!FIELD_LIMITS.isoDateRegex.test(goalDate)) {
      setCreateError('Please choose a valid target date.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      await addSavingsGoal({
        name,
        targetAmount,
        savedAmount,
        targetDate: goalDate,
        icon: goalIcon,
      });
      setCreateOpen(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create savings goal.');
    } finally {
      setCreating(false);
    }
  };

  const openAdjustModal = (goal: SavingsGoalRecord, mode: 'contribute' | 'withdraw') => {
    setAdjustGoal(goal);
    setAdjustMode(mode);
    setAdjustAmount('');
    setAdjustError(null);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustGoal) return;
    const amt = Number(adjustAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setAdjustError('Please enter an amount greater than 0.');
      return;
    }
    if (adjustMode === 'withdraw' && amt > adjustGoal.savedAmount) {
      setAdjustError(
        `Cannot withdraw more than the saved balance (${formatCurrency(adjustGoal.savedAmount, currency)}).`
      );
      return;
    }

    setAdjusting(true);
    setAdjustError(null);
    try {
      if (adjustMode === 'contribute') {
        await contributeToGoal(adjustGoal, amt);
      } else {
        await withdrawFromGoal(adjustGoal, amt);
      }
      setAdjustGoal(null);
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : 'Failed to update savings goal.');
    } finally {
      setAdjusting(false);
    }
  };

  const handleDeleteGoal = async () => {
    if (!deletingGoal) return;
    setDeleting(true);
    try {
      await removeSavingsGoal(deletingGoal.id);
      setDeletingGoal(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title="Savings Goals"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search savings goals..."
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">Financial Milestones</h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Track target dates, add contributions, and celebrate every milestone reached.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-gutter-md py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container hover:text-on-primary-container transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span>Create Goal</span>
        </button>
      </div>

      {/* Savings Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <div className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex items-start justify-between gap-3">
          <div>
            <span className="font-label text-label-md text-on-surface-variant">Total Saved</span>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
              {formatCurrency(summary.totalSaved, currency)}
            </p>
            <span className="font-body text-body-sm text-success tabular-nums mt-1 inline-block">
              Allocated across {savingsGoals.length} {savingsGoals.length === 1 ? 'goal' : 'goals'}
            </span>
          </div>
          <span className="w-10 h-10 rounded-md bg-success-container/60 text-on-success-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              savings
            </span>
          </span>
        </div>

        <div className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex items-start justify-between gap-3">
          <div>
            <span className="font-label text-label-md text-on-surface-variant">
              Combined Target
            </span>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
              {formatCurrency(summary.totalTarget, currency)}
            </p>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums mt-1 inline-block">
              {savingsGoals.length} goals · {summary.completedCount} completed
            </span>
          </div>
          <span className="w-10 h-10 rounded-md bg-primary/15 text-on-primary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              flag
            </span>
          </span>
        </div>

        <div className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex items-start justify-between gap-3">
          <div>
            <span className="font-label text-label-md text-on-surface-variant">
              Overall Completion
            </span>
            <p className="font-headline text-headline-lg text-on-primary-container tabular-nums mt-1">
              {summary.pct.toFixed(1)}%
            </p>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums mt-1 inline-block">
              {formatCurrency(summary.remaining, currency)} remaining
            </span>
          </div>
          <span className="w-10 h-10 rounded-md bg-secondary-container/70 text-on-secondary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              trending_up
            </span>
          </span>
        </div>
      </section>

      {/* Status Filter Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter goals by status">
          {(
            [
              { id: 'all', label: 'All Goals' },
              { id: 'inprogress', label: 'In Progress' },
              { id: 'near', label: 'Near Completion' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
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
          Showing {filteredGoals.length} {filteredGoals.length === 1 ? 'goal' : 'goals'}
        </span>
      </div>

      {/* Goal Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-52 rounded-lg bg-surface-container border border-outline-variant animate-pulse"
            />
          ))}
        </div>
      ) : filteredGoals.length === 0 ? (
        <div className="bg-surface-container border border-outline-variant rounded-lg p-gutter-xl text-center flex flex-col items-center gap-3">
          <span className="w-12 h-12 rounded-md bg-surface-container-high text-on-surface-variant flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">savings</span>
          </span>
          <div>
            <h3 className="font-title text-title-md text-on-surface">No savings goals found</h3>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Create your first savings milestone to start tracking contributions and progress.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-1 inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container hover:text-on-primary-container"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Create Goal</span>
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
          {filteredGoals.map((goal) => {
            const st = getGoalCategoryStatus(goal);
            const isCompleted = st === 'completed';
            const isNear = st === 'near';
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100))
                : 0;
            const left = roundMoney(Math.max(0, goal.targetAmount - goal.savedAmount));

            const borderClass = isCompleted
              ? 'border-success/40'
              : isNear
              ? 'border-primary/35 hover:border-primary/60'
              : 'border-outline-variant hover:border-outline';
            const iconBoxClass = isCompleted
              ? 'bg-success-container/70 text-on-success-container border-success/30'
              : isNear
              ? 'bg-primary/15 text-on-primary-container border-primary/30'
              : 'bg-secondary-container/70 text-on-secondary-container border-secondary/30';
            const barClass = isCompleted
              ? 'bg-success'
              : isNear
              ? 'bg-primary'
              : pct >= 50
              ? 'bg-success'
              : 'bg-secondary';

            return (
              <article
                key={goal.id}
                className={`h-full bg-surface-container border ${borderClass} rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors`}
              >
                <header className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-md border flex items-center justify-center shrink-0 ${iconBoxClass}`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {goal.icon || 'stars'}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-title text-title-lg text-on-surface truncate">
                        {goal.name}
                      </h3>
                      <p
                        className={`font-body text-body-sm tabular-nums ${
                          isCompleted ? 'text-success' : 'text-on-surface-variant'
                        }`}
                      >
                        {isCompleted
                          ? `Achieved · Target ${formatDisplayDate(goal.targetDate)}`
                          : `Target Date: ${formatDisplayDate(goal.targetDate)}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container/70 text-on-success-container border border-success/30 font-label text-label-md tabular-nums">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          check_circle
                        </span>
                        <span>100%</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-primary/15 text-on-primary-container font-label text-label-md tabular-nums">
                        {pct}%
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeletingGoal(goal)}
                      aria-label={`Delete ${goal.name}`}
                      className="w-7 h-7 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-error-container/60 hover:text-on-error-container transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                </header>

                <div className="flex flex-col gap-2">
                  <div className="flex items-baseline justify-between">
                    <span className="font-headline text-headline-md text-on-surface tabular-nums">
                      {formatCurrency(goal.savedAmount, currency)}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      of {formatCurrency(goal.targetAmount, currency)}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barClass} transition-all duration-surface-enter`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <footer className="pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`font-body text-body-sm tabular-nums ${
                      isCompleted ? 'text-success' : 'text-on-surface-variant'
                    }`}
                  >
                    {isCompleted
                      ? 'Goal Completed'
                      : `${formatCurrency(left, currency)} left`}
                  </span>
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-success-container/50 text-on-success-container font-label text-label-md">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        verified
                      </span>
                      <span>Milestone Reached</span>
                    </span>
                  ) : (
                    <div className="flex items-center gap-2">
                      {goal.savedAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => openAdjustModal(goal, 'withdraw')}
                          className="px-2.5 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant font-label text-label-md hover:bg-surface-container-high hover:text-on-surface transition-colors"
                        >
                          Withdraw
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openAdjustModal(goal, 'contribute')}
                        className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-highest transition-colors"
                      >
                        Add Contribution
                      </button>
                    </div>
                  )}
                </footer>
              </article>
            );
          })}
        </section>
      )}

      {/* Create Goal Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="goal-modal-title"
        >
          <div className="w-full max-w-md bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 id="goal-modal-title" className="font-title text-title-lg text-on-surface">
                Create Savings Goal
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </header>
            <form onSubmit={handleCreateSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface-variant">Goal Name</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.goalNameMax}
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="e.g., Bike Upgrade"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Target Amount ({getCurrencySymbol(currency)})
                  </span>
                  <input
                    type="number"
                    min="1000"
                    step="any"
                    required
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value)}
                    placeholder="120000"
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Initial Deposit ({getCurrencySymbol(currency)})
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={goalInitial}
                    onChange={(e) => setGoalInitial(e.target.value)}
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Target Date
                  </span>
                  <input
                    type="date"
                    required
                    value={goalDate}
                    onChange={(e) => setGoalDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">Icon</span>
                  <select
                    value={goalIcon}
                    onChange={(e) => setGoalIcon(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    {GOAL_ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {createError && (
                <p className="font-body text-body-sm text-on-error-container">{createError}</p>
              )}
              <footer className="flex items-center justify-end gap-gutter-sm pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-gutter-md py-2 rounded text-on-surface-variant hover:bg-surface-container-high font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container font-label text-label-lg disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create Goal'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Contribution / Withdrawal Modal */}
      {adjustGoal && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="contrib-modal-title"
        >
          <div className="w-full max-w-sm bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 id="contrib-modal-title" className="font-title text-title-lg text-on-surface">
                {adjustMode === 'contribute' ? 'Add Contribution' : 'Record Withdrawal'}
              </h2>
              <button
                type="button"
                onClick={() => setAdjustGoal(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </header>
            <p className="text-body-sm text-on-surface-variant">
              {adjustMode === 'contribute' ? 'Contributing to: ' : 'Withdrawing from: '}
              <strong className="text-on-surface">{adjustGoal.name}</strong> (Saved:{' '}
              {formatCurrency(adjustGoal.savedAmount, currency)} /{' '}
              {formatCurrency(adjustGoal.targetAmount, currency)})
            </p>
            <form onSubmit={handleAdjustSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface-variant">
                  Amount ({getCurrencySymbol(currency)})
                </span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="5000"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>
              {adjustMode === 'contribute' && (
                <div className="flex items-center gap-2">
                  {[2000, 5000, 10000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAdjustAmount(String(val))}
                      className="px-2.5 py-1 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-sm tabular-nums"
                    >
                      +{formatCurrency(val, currency)}
                    </button>
                  ))}
                </div>
              )}
              {adjustError && (
                <p className="font-body text-body-sm text-on-error-container">{adjustError}</p>
              )}
              <footer className="flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setAdjustGoal(null)}
                  className="px-gutter-md py-2 rounded text-on-surface-variant hover:bg-surface-container-high font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className={`px-gutter-md py-2 rounded font-label text-label-lg disabled:opacity-60 ${
                    adjustMode === 'withdraw'
                      ? 'bg-warning text-on-warning hover:opacity-90'
                      : 'bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container'
                  }`}
                >
                  {adjusting
                    ? 'Updating...'
                    : adjustMode === 'contribute'
                    ? 'Add Funds'
                    : 'Withdraw'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Delete Goal Confirmation Modal */}
      {deletingGoal && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-lg text-on-surface">Delete savings goal?</h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Remove <strong className="text-on-surface">{deletingGoal.name}</strong> from your
              savings goals?
            </p>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setDeletingGoal(null)}
                className="px-gutter-md py-2 rounded text-on-surface-variant hover:bg-surface-container-high font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteGoal}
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

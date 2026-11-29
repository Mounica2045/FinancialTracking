import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import {
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  type ExpenseCategory,
  type ExpenseRecord,
} from '../types/finance';
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  getCurrentMonthKey,
  getRecentMonthKeys,
  getTodayIso,
  roundMoney,
} from '../utils/finance';

export function ExpensesPage() {
  const { expenses, currency, addExpense, editExpense, removeExpense } = useFinance();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>(
    'date_desc'
  );

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Groceries');
  const [date, setDate] = useState(getTodayIso());
  const [paymentMethod, setPaymentMethod] = useState('UPI • HDFC');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      openAddModal();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const currentMonth = getCurrentMonthKey();
  const prevMonth = getRecentMonthKeys(2, currentMonth)[0];
  const monthOptions = useMemo(() => {
    const keys = new Set<string>(getRecentMonthKeys(6, currentMonth));
    expenses.forEach((e) => keys.add(e.date.slice(0, 7)));
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [expenses, currentMonth]);

  const summary = useMemo(() => {
    const curRows = expenses.filter((e) => e.date.startsWith(currentMonth));
    const prevRows = expenses.filter((e) => e.date.startsWith(prevMonth));
    const curTotal = roundMoney(curRows.reduce((a, e) => a + e.amount, 0));
    const prevTotal = roundMoney(prevRows.reduce((a, e) => a + e.amount, 0));
    const momPct =
      prevTotal > 0 ? Math.round(((curTotal - prevTotal) / prevTotal) * 1000) / 10 : 0;

    const byCategory = new Map<string, number>();
    curRows.forEach((e) => {
      byCategory.set(e.category, roundMoney((byCategory.get(e.category) || 0) + e.amount));
    });
    let topCategory = 'None';
    let topAmount = 0;
    byCategory.forEach((val, key) => {
      if (val > topAmount) {
        topAmount = val;
        topCategory = key;
      }
    });
    const topShare = curTotal > 0 ? Math.round((topAmount / curTotal) * 100) : 0;

    const todayDay = Math.max(1, new Date().getDate());
    const dailyAvg = roundMoney(curTotal / todayDay);

    return {
      curTotal,
      momPct,
      topCategory,
      topAmount,
      topShare,
      dailyAvg,
      todayDay,
    };
  }, [expenses, currentMonth, prevMonth]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((row) => {
        const matchCat = categoryFilter === 'all' || row.category === categoryFilter;
        const matchMonth = monthFilter === 'all' || row.date.startsWith(monthFilter);
        const matchQ =
          !q ||
          row.merchant.toLowerCase().includes(q) ||
          row.category.toLowerCase().includes(q) ||
          row.paymentMethod.toLowerCase().includes(q) ||
          row.notes.toLowerCase().includes(q);
        return matchCat && matchMonth && matchQ;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'date_asc':
            return a.date.localeCompare(b.date);
          case 'amount_desc':
            return b.amount - a.amount;
          case 'amount_asc':
            return a.amount - b.amount;
          case 'date_desc':
          default:
            return b.date.localeCompare(a.date);
        }
      });
  }, [expenses, categoryFilter, monthFilter, search, sortBy]);

  function openAddModal() {
    setEditing(null);
    setMerchant('');
    setAmount('');
    setCategory('Groceries');
    setDate(getTodayIso());
    setPaymentMethod('UPI • HDFC');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(row: ExpenseRecord) {
    setEditing(row);
    setMerchant(row.merchant);
    setAmount(String(row.amount));
    setCategory(row.category);
    setDate(row.date);
    setPaymentMethod(row.paymentMethod);
    setNotes(row.notes || '');
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = merchant.trim();
    const numeric = Number(amount);
    if (!trimmed || !Number.isFinite(numeric) || numeric <= 0) {
      setFormError('Please enter a merchant name and valid positive amount.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        merchant: trimmed,
        category,
        amount: numeric,
        date,
        paymentMethod: paymentMethod.trim() || 'UPI • HDFC',
        notes: notes.trim(),
      };
      if (editing) {
        await editExpense(editing.id, payload);
      } else {
        await addExpense(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  }

  const curMonthName = formatMonthLabel(currentMonth).split(' ')[0];
  const prevMonthName = formatMonthLabel(prevMonth).split(' ')[0];

  return (
    <AppLayout
      title="Expense Management"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search merchant or UPI..."
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">Daily Expenses</h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Track UPI, card, and cash spending across categories.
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
          <span>Add Expense</span>
        </button>
      </div>

      {/* 3 Expense Overview Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              {curMonthName} Total Spent
            </span>
            <span
              className="material-symbols-outlined text-[20px] text-on-error-container"
              aria-hidden="true"
            >
              trending_down
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(summary.curTotal, currency)}
          </p>
          <span
            className={`font-body text-body-sm tabular-nums ${
              summary.momPct <= 0 ? 'text-success' : 'text-on-error-container'
            }`}
          >
            {summary.momPct <= 0
              ? `${summary.momPct}% lower than ${prevMonthName}`
              : `+${summary.momPct}% higher than ${prevMonthName}`}
          </span>
        </article>

        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">Top Category</span>
            <span
              className="material-symbols-outlined text-[20px] text-on-primary-container"
              aria-hidden="true"
            >
              home
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(summary.topAmount, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant">
            {summary.topCategory} ({summary.topShare}%)
          </span>
        </article>

        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">Daily Average</span>
            <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
              speed
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(summary.dailyAvg, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant">
            Across {summary.todayDay} days in {curMonthName}
          </span>
        </article>
      </section>

      {/* Filters & Expense Table */}
      <section className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
        <header className="p-gutter-lg border-b border-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Expense category filters">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              All Categories
            </button>
            {(['Groceries', 'Dining', 'Transport', 'Housing', 'Shopping', 'Subscriptions', 'Health'] as ExpenseCategory[]).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                    categoryFilter === cat
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by month"
              className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              <option value="all">All Months</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'
                )
              }
              aria-label="Sort expenses"
              className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              <option value="date_desc">Newest First</option>
              <option value="date_asc">Oldest First</option>
              <option value="amount_desc">Highest Amount</option>
              <option value="amount_asc">Lowest Amount</option>
            </select>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Showing {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        </header>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low/60">
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Merchant
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Category
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Date
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Payment Method
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant text-right">
                  Amount
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-gutter-md text-center font-body text-body-md text-on-surface-variant"
                  >
                    No expenses match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-container-high/50 transition-colors">
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface">
                      <div>{row.merchant}</div>
                      {row.notes && (
                        <div className="font-body text-body-sm text-on-surface-variant">
                          {row.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface-variant">
                      {row.category}
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface-variant tabular-nums">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface-variant">
                      {row.paymentMethod}
                    </td>
                    <td className="py-3.5 px-gutter-md font-title text-title-md text-on-error-container text-right tabular-nums">
                      -{formatCurrency(row.amount, currency)}
                    </td>
                    <td className="py-3.5 px-gutter-md text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        aria-label={`Edit ${row.merchant}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          edit
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeExpense(row.id)}
                        aria-label={`Delete ${row.merchant}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-error-container/60 hover:text-on-error-container transition-colors ml-1"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
        >
          <div className="w-full max-w-md bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 id="expense-modal-title" className="font-title text-title-lg text-on-surface">
                {editing ? 'Edit Expense' : 'Add Expense'}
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
                  Merchant / Description
                </span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.merchantMax}
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder="e.g., Zomato Dinner"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Amount ({currency})
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="650"
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">Date</span>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Payment Method
                  </span>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.paymentMethodMax}
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    placeholder="UPI • HDFC"
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface-variant">
                  Notes (Optional)
                </span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notesMax}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional receipt details"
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
                  {saving ? 'Saving...' : editing ? 'Update Expense' : 'Save Expense'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

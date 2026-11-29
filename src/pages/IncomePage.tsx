import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import {
  FIELD_LIMITS,
  INCOME_CATEGORIES,
  type IncomeCategory,
  type IncomeRecord,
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

export function IncomePage() {
  const { incomes, currency, addIncome, editIncome, removeIncome } = useFinance();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | IncomeCategory>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>(
    'date_desc'
  );

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IncomeRecord | null>(null);
  const [source, setSource] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<IncomeCategory>('Salary');
  const [date, setDate] = useState(getTodayIso());
  const [account, setAccount] = useState('HDFC Bank •• 9104');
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
    incomes.forEach((i) => keys.add(i.date.slice(0, 7)));
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [incomes, currentMonth]);

  const summary = useMemo(() => {
    const curRows = incomes.filter((i) => i.date.startsWith(currentMonth));
    const prevRows = incomes.filter((i) => i.date.startsWith(prevMonth));
    const curTotal = roundMoney(curRows.reduce((a, i) => a + i.amount, 0));
    const prevTotal = roundMoney(prevRows.reduce((a, i) => a + i.amount, 0));
    const salaryTotal = roundMoney(
      curRows.filter((i) => i.category === 'Salary').reduce((a, i) => a + i.amount, 0)
    );
    const otherRows = curRows.filter((i) => i.category !== 'Salary');
    const otherTotal = roundMoney(otherRows.reduce((a, i) => a + i.amount, 0));
    const momPct =
      prevTotal > 0 ? Math.round(((curTotal - prevTotal) / prevTotal) * 1000) / 10 : 0;
    const salaryShare = curTotal > 0 ? Math.round((salaryTotal / curTotal) * 1000) / 10 : 0;

    return {
      curTotal,
      prevTotal,
      momPct,
      salaryTotal,
      salaryShare,
      otherTotal,
      otherCount: otherRows.length,
    };
  }, [incomes, currentMonth, prevMonth]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incomes
      .filter((row) => {
        const matchCat = categoryFilter === 'all' || row.category === categoryFilter;
        const matchMonth = monthFilter === 'all' || row.date.startsWith(monthFilter);
        const matchQ =
          !q ||
          row.source.toLowerCase().includes(q) ||
          row.category.toLowerCase().includes(q) ||
          row.account.toLowerCase().includes(q) ||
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
  }, [incomes, categoryFilter, monthFilter, search, sortBy]);

  function openAddModal() {
    setEditing(null);
    setSource('');
    setAmount('');
    setCategory('Salary');
    setDate(getTodayIso());
    setAccount('HDFC Bank •• 9104');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(row: IncomeRecord) {
    setEditing(row);
    setSource(row.source);
    setAmount(String(row.amount));
    setCategory(row.category);
    setDate(row.date);
    setAccount(row.account);
    setNotes(row.notes || '');
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = source.trim();
    const numeric = Number(amount);
    if (!trimmed || !Number.isFinite(numeric) || numeric <= 0) {
      setFormError('Please enter a valid income source and positive amount.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        source: trimmed,
        category,
        amount: numeric,
        date,
        account: account.trim() || 'HDFC Bank •• 9104',
        notes: notes.trim(),
      };
      if (editing) {
        await editIncome(editing.id, payload);
      } else {
        await addIncome(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save income entry.');
    } finally {
      setSaving(false);
    }
  }

  function categoryBadgeClass(cat: IncomeCategory) {
    if (cat === 'Salary') return 'bg-success-container/70 text-on-success-container';
    if (cat === 'Freelance') return 'bg-secondary-container/70 text-on-secondary-container';
    if (cat === 'Dividends') return 'bg-primary-container/60 text-on-primary-container';
    return 'bg-surface-container-high text-on-surface-variant';
  }

  const curMonthName = formatMonthLabel(currentMonth).split(' ')[0];
  const prevMonthName = formatMonthLabel(prevMonth).split(' ')[0];

  return (
    <AppLayout
      title="Income Management"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search income sources..."
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">Income Streams</h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Monitor salary deposits, freelance payouts, and investment dividends.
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
          <span>Add Income</span>
        </button>
      </div>

      {/* 3 Income Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              {curMonthName} Total Income
            </span>
            <span className="material-symbols-outlined text-[20px] text-success" aria-hidden="true">
              trending_up
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(summary.curTotal, currency)}
          </p>
          <span className="font-body text-body-sm text-success tabular-nums">
            {summary.momPct >= 0 ? `+${summary.momPct}%` : `${summary.momPct}%`} vs {prevMonthName}{' '}
            ({formatCurrency(summary.prevTotal, currency)})
          </span>
        </article>

        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">Primary Salary</span>
            <span
              className="material-symbols-outlined text-[20px] text-on-primary-container"
              aria-hidden="true"
            >
              work
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(summary.salaryTotal, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {summary.salaryShare}% of monthly income
          </span>
        </article>

        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              Freelance &amp; Dividends
            </span>
            <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
              auto_awesome
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(summary.otherTotal, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant">
            {summary.otherCount} {summary.otherCount === 1 ? 'payout' : 'payouts'} received this
            month
          </span>
        </article>
      </section>

      {/* Filters & Table */}
      <section className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
        <header className="p-gutter-lg border-b border-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Income category filters">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              All Sources
            </button>
            {(['Salary', 'Freelance', 'Dividends', 'Bonus', 'Business', 'Other'] as IncomeCategory[]).map(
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
              aria-label="Sort income entries"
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
                  Source
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Category
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Date
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Account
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
                    No income entries match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-container-high/50 transition-colors">
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface">
                      <div>{row.source}</div>
                      {row.notes && (
                        <div className="font-body text-body-sm text-on-surface-variant">
                          {row.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-gutter-md">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${categoryBadgeClass(
                          row.category
                        )}`}
                      >
                        {row.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface-variant tabular-nums">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface-variant">
                      {row.account}
                    </td>
                    <td className="py-3.5 px-gutter-md font-title text-title-md text-success text-right tabular-nums">
                      +{formatCurrency(row.amount, currency)}
                    </td>
                    <td className="py-3.5 px-gutter-md text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        aria-label={`Edit ${row.source}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          edit
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeIncome(row.id)}
                        aria-label={`Delete ${row.source}`}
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

      {/* Add / Edit Income Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="income-modal-title"
        >
          <div className="w-full max-w-md bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 id="income-modal-title" className="font-title text-title-lg text-on-surface">
                {editing ? 'Edit Income Entry' : 'Add Income Entry'}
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
                  Income Source
                </span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.sourceMax}
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="e.g., Freelance UX Sprint"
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
                    placeholder="15000"
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-variant">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as IncomeCategory)}
                    className="w-full px-3 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    {INCOME_CATEGORIES.map((c) => (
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
                  <span className="font-label text-label-md text-on-surface-variant">Account</span>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.accountMax}
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                    placeholder="HDFC Bank •• 9104"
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
                  placeholder="Optional reference or invoice note"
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
                  {saving ? 'Saving...' : editing ? 'Update Income' : 'Save Income'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

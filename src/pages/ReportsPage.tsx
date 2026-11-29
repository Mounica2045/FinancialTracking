import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import {
  downloadCsv,
  formatCurrency,
  formatMonthLabel,
  formatShortMonth,
  getCurrentMonthKey,
  getRecentMonthKeys,
  getSubscriptionAnnualCost,
  getSubscriptionMonthlyCost,
  roundMoney,
} from '../utils/finance';

type ReportPeriod = '6m' | 'q4' | '12m';

const SUB_BAR_COLORS = ['bg-primary', 'bg-secondary', 'bg-warning', 'bg-success', 'bg-error'];

export function ReportsPage() {
  const { incomes, expenses, subscriptions, currency } = useFinance();
  const [period, setPeriod] = useState<ReportPeriod>('6m');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const monthKeys = useMemo(() => {
    const count = period === 'q4' ? 3 : period === '12m' ? 12 : 6;
    return getRecentMonthKeys(count, getCurrentMonthKey());
  }, [period]);

  const periodRangeLabel = useMemo(() => {
    if (monthKeys.length === 0) return '';
    const first = formatShortMonth(monthKeys[0]);
    const last = formatShortMonth(monthKeys[monthKeys.length - 1]);
    const year = monthKeys[monthKeys.length - 1].slice(0, 4);
    return `${first} – ${last} ${year}`;
  }, [monthKeys]);

  const monthlySeries = useMemo(() => {
    return monthKeys.map((ym) => {
      const inc = roundMoney(
        incomes.filter((i) => i.date.startsWith(ym)).reduce((acc, i) => acc + i.amount, 0)
      );
      const exp = roundMoney(
        expenses.filter((e) => e.date.startsWith(ym)).reduce((acc, e) => acc + e.amount, 0)
      );
      const savings = roundMoney(inc - exp);
      return {
        monthKey: ym,
        label: formatShortMonth(ym),
        fullLabel: formatMonthLabel(ym),
        income: inc,
        expenses: exp,
        savings,
      };
    });
  }, [monthKeys, incomes, expenses]);

  const kpis = useMemo(() => {
    const totalIncome = roundMoney(monthlySeries.reduce((acc, m) => acc + m.income, 0));
    const totalExpenses = roundMoney(monthlySeries.reduce((acc, m) => acc + m.expenses, 0));
    const netSavings = roundMoney(totalIncome - totalExpenses);
    const monthsCount = Math.max(1, monthlySeries.length);
    const avgIncome = roundMoney(totalIncome / monthsCount);
    const avgExpense = roundMoney(totalExpenses / monthsCount);
    const savingsRate = totalIncome > 0 ? roundMoney((netSavings / totalIncome) * 100) : 0;

    // Active subscriptions monthly recurring cost (cancelled excluded)
    const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE');
    const monthlySubCost = roundMoney(
      activeSubs.reduce((acc, s) => acc + getSubscriptionMonthlyCost(s), 0)
    );
    const annualSubCost = roundMoney(
      activeSubs.reduce((acc, s) => acc + getSubscriptionAnnualCost(s), 0)
    );
    const periodSubSpend = roundMoney(monthlySubCost * monthsCount);
    const subShareOfExpenses =
      totalExpenses > 0 ? roundMoney((periodSubSpend / totalExpenses) * 100) : 0;

    // Peak savings month
    const peakMonth = monthlySeries.reduce(
      (best, cur) => (cur.savings > best.savings ? cur : best),
      monthlySeries[0] || { label: '-', savings: 0 }
    );

    // Trend comparisons (first half vs second half or latest vs first)
    const firstMonth = monthlySeries[0];
    const lastMonth = monthlySeries[monthlySeries.length - 1];
    const incomeTrend =
      firstMonth && firstMonth.income > 0 && lastMonth
        ? roundMoney(((lastMonth.income - firstMonth.income) / firstMonth.income) * 100)
        : 0;
    const expenseTrend =
      firstMonth && firstMonth.expenses > 0 && lastMonth
        ? roundMoney(((lastMonth.expenses - firstMonth.expenses) / firstMonth.expenses) * 100)
        : 0;

    return {
      totalIncome,
      totalExpenses,
      netSavings,
      avgIncome,
      avgExpense,
      savingsRate,
      monthlySubCost,
      annualSubCost,
      periodSubSpend,
      subShareOfExpenses,
      peakMonth,
      incomeTrend,
      expenseTrend,
    };
  }, [monthlySeries, subscriptions]);

  // Category-Wise Expense Breakdown (Current Month vs Previous Month)
  const categoryBreakdown = useMemo(() => {
    const recentTwo = getRecentMonthKeys(2, getCurrentMonthKey());
    const prevKey = recentTwo[0];
    const currKey = recentTwo[1];

    const currMap = new Map<string, number>();
    const prevMap = new Map<string, number>();
    let currTotal = 0;

    expenses.forEach((e) => {
      if (e.date.startsWith(currKey)) {
        currMap.set(e.category, roundMoney((currMap.get(e.category) || 0) + e.amount));
        currTotal = roundMoney(currTotal + e.amount);
      } else if (e.date.startsWith(prevKey)) {
        prevMap.set(e.category, roundMoney((prevMap.get(e.category) || 0) + e.amount));
      }
    });

    const cats = new Set<string>([...currMap.keys(), ...prevMap.keys()]);
    const rows = Array.from(cats)
      .map((category) => {
        const currentAmt = currMap.get(category) || 0;
        const prevAmt = prevMap.get(category) || 0;
        const share = currTotal > 0 ? roundMoney((currentAmt / currTotal) * 100) : 0;
        const momChange =
          prevAmt > 0
            ? roundMoney(((currentAmt - prevAmt) / prevAmt) * 100)
            : currentAmt > 0
            ? 100
            : 0;
        return { category, share, currentAmt, prevAmt, momChange };
      })
      .sort((a, b) => b.currentAmt - a.currentAmt);

    return {
      currLabel: formatMonthLabel(currKey),
      currShort: formatShortMonth(currKey),
      prevLabel: formatMonthLabel(prevKey),
      currTotal,
      rows,
    };
  }, [expenses]);

  // Subscription Spending Analytics by category (ACTIVE only)
  const subBreakdown = useMemo(() => {
    const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE');
    const grouped = new Map<string, { total: number; names: string[] }>();

    activeSubs.forEach((s) => {
      const mCost = getSubscriptionMonthlyCost(s);
      const existing = grouped.get(s.category) || { total: 0, names: [] };
      existing.total = roundMoney(existing.total + mCost);
      existing.names.push(s.name);
      grouped.set(s.category, existing);
    });

    const total = kpis.monthlySubCost;
    return Array.from(grouped.entries())
      .map(([category, info]) => ({
        category,
        names: info.names.slice(0, 2).join(' & '),
        monthly: info.total,
        pct: total > 0 ? roundMoney((info.total / total) * 100) : 0,
      }))
      .sort((a, b) => b.monthly - a.monthly);
  }, [subscriptions, kpis.monthlySubCost]);

  const handleExportCsv = () => {
    const headers = ['Month', 'Income', 'Expenses', 'Net Savings', 'Savings Rate (%)'];
    const rows = monthlySeries.map((m) => [
      m.fullLabel,
      m.income,
      m.expenses,
      m.savings,
      m.income > 0 ? roundMoney((m.savings / m.income) * 100) : 0,
    ]);
    rows.push([
      'TOTAL',
      kpis.totalIncome,
      kpis.totalExpenses,
      kpis.netSavings,
      kpis.savingsRate,
    ]);

    downloadCsv(`FinTrack_Financial_Report_${period}_${getCurrentMonthKey()}.csv`, headers, rows);
    setExportMessage(
      `Exported ${periodRangeLabel} Financial Report (${monthlySeries.length} months) as CSV.`
    );
  };

  return (
    <AppLayout title="Financial Reports">
      {/* Header, Date Filter & Export Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            Financial Analytics — {periodRangeLabel}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Compare monthly cashflow, spending trends, category distribution, and recurring costs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="relative inline-flex items-center">
            <span
              className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 pointer-events-none"
              aria-hidden="true"
            >
              date_range
            </span>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
              aria-label="Select report period"
              className="pl-9 pr-8 py-2 rounded bg-surface-container border border-outline-variant text-on-surface font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              <option value="6m">Last 6 Months ({period === '6m' ? periodRangeLabel : '6M'})</option>
              <option value="q4">Last Quarter (3 Months)</option>
              <option value="12m">Last 12 Months (Annual)</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container hover:text-on-primary-container transition-colors whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              ios_share
            </span>
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {/* Export Feedback Banner */}
      {exportMessage && (
        <div className="p-gutter-md rounded-lg bg-success-container/50 border border-success/40 text-on-success-container flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-success" aria-hidden="true">
              check_circle
            </span>
            <span className="font-body text-body-md">{exportMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportMessage(null)}
            className="font-label text-label-md underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Summary Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Total Income</span>
            <span className="px-2 py-0.5 rounded-full bg-success-container/70 text-on-success-container font-label text-label-sm tabular-nums">
              {kpis.incomeTrend >= 0 ? `+${kpis.incomeTrend}%` : `${kpis.incomeTrend}%`}
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(kpis.totalIncome, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Avg. {formatCurrency(kpis.avgIncome, currency)} / month
          </span>
        </article>

        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Total Expenses</span>
            <span
              className={`px-2 py-0.5 rounded-full font-label text-label-sm tabular-nums ${
                kpis.expenseTrend <= 0
                  ? 'bg-success-container/70 text-on-success-container'
                  : 'bg-error-container/70 text-on-error-container'
              }`}
            >
              {kpis.expenseTrend >= 0 ? `+${kpis.expenseTrend}%` : `${kpis.expenseTrend}%`}
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(kpis.totalExpenses, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Avg. {formatCurrency(kpis.avgExpense, currency)} / month
          </span>
        </article>

        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Net Savings</span>
            <span className="px-2 py-0.5 rounded-full bg-primary/15 text-on-primary-container font-label text-label-sm tabular-nums">
              {kpis.savingsRate.toFixed(1)}% rate
            </span>
          </div>
          <p
            className={`font-headline text-headline-lg tabular-nums ${
              kpis.netSavings >= 0 ? 'text-success' : 'text-error'
            }`}
          >
            {formatCurrency(kpis.netSavings, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Retained across {monthlySeries.length} months
          </span>
        </article>

        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Subscription Spend
            </span>
            <span className="px-2 py-0.5 rounded-full bg-warning-container/70 text-on-warning-container font-label text-label-sm tabular-nums">
              {kpis.subShareOfExpenses.toFixed(1)}% share
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatCurrency(kpis.periodSubSpend, currency)}
          </p>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {formatCurrency(kpis.monthlySubCost, currency)}/mo · {kpis.subShareOfExpenses.toFixed(1)}
            % of spend
          </span>
        </article>
      </section>

      {/* Charts Row: Income vs Expenses + Savings Trend */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-md items-stretch">
        {/* Income vs Expenses Monthly Bar Chart */}
        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">Income vs Expenses</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Monthly cashflow comparison ({periodRangeLabel})
              </p>
            </div>
            <div className="flex items-center gap-4 font-label text-label-sm text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary" aria-hidden="true" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-warning" aria-hidden="true" />
                Expenses
              </span>
            </div>
          </header>

          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="#24324E" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                  axisLine={{ stroke: '#24324E' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCurrency(Number(v), currency, { compact: true })}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(30, 44, 71, 0.45)' }}
                  contentStyle={{
                    backgroundColor: '#11182A',
                    borderColor: '#24324E',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: string) => [
                    formatCurrency(Number(value), currency),
                    name === 'income' ? 'Income' : 'Expenses',
                  ]}
                />
                <Bar dataKey="income" fill="#8B5CF6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="expenses" fill="#F59E0B" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* Savings Trend Line Chart */}
        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">Savings Trend</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Net monthly surplus retained after expenses
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-success-container/70 text-on-success-container font-label text-label-md tabular-nums">
              Peak: {formatCurrency(kpis.peakMonth.savings, currency)} ({kpis.peakMonth.label})
            </span>
          </header>

          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="reportSavingsArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#24324E" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                  axisLine={{ stroke: '#24324E' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCurrency(Number(v), currency, { compact: true })}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11182A',
                    borderColor: '#24324E',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [
                    formatCurrency(Number(value), currency),
                    'Net Savings',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="savings"
                  stroke="#10B981"
                  strokeWidth={3}
                  fill="url(#reportSavingsArea)"
                  dot={{ r: 4, fill: '#10B981', strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: '#10B981' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      {/* Category Breakdown & Subscription Analytics */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-md items-stretch">
        {/* Category-Wise Monthly Breakdown Table */}
        <article className="xl:col-span-2 bg-surface-container border border-outline-variant rounded-lg overflow-hidden flex flex-col">
          <header className="p-gutter-lg border-b border-outline-variant flex items-center justify-between gap-2">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">
                Category-Wise Expense Breakdown
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Month-over-month comparison across top spending categories
              </p>
            </div>
            <span className="font-label text-label-md text-on-surface-variant tabular-nums">
              {categoryBreakdown.currShort} Total:{' '}
              {formatCurrency(categoryBreakdown.currTotal, currency)}
            </span>
          </header>
          <div className="w-full overflow-x-auto flex-1">
            {categoryBreakdown.rows.length === 0 ? (
              <div className="p-gutter-xl text-center text-body-sm text-on-surface-variant">
                No expenses recorded for {categoryBreakdown.currLabel} or{' '}
                {categoryBreakdown.prevLabel} yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low/60">
                    <th className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                      Category
                    </th>
                    <th className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                      Share
                    </th>
                    <th className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant text-right">
                      {categoryBreakdown.currLabel}
                    </th>
                    <th className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant text-right">
                      {categoryBreakdown.prevLabel}
                    </th>
                    <th className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant text-right">
                      MoM Change
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {categoryBreakdown.rows.map((row) => (
                    <tr key={row.category}>
                      <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface">
                        {row.category}
                      </td>
                      <td className="py-3.5 px-gutter-md font-body text-body-sm text-on-surface-variant tabular-nums">
                        {row.share.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface text-right tabular-nums">
                        {formatCurrency(row.currentAmt, currency)}
                      </td>
                      <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface-variant text-right tabular-nums">
                        {formatCurrency(row.prevAmt, currency)}
                      </td>
                      <td
                        className={`py-3.5 px-gutter-md font-label text-label-md text-right tabular-nums ${
                          row.momChange === 0
                            ? 'text-on-surface-variant'
                            : row.momChange < 0
                            ? 'text-success'
                            : row.momChange > 10
                            ? 'text-on-error-container'
                            : 'text-warning'
                        }`}
                      >
                        {row.momChange > 0
                          ? `+${row.momChange.toFixed(1)}%`
                          : `${row.momChange.toFixed(1)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </article>

        {/* Subscription Spending Analytics */}
        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">Subscription Analytics</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Recurring spend by category
              </p>
            </div>
            <Link
              to="/subscriptions"
              className="font-label text-label-md text-on-primary-container hover:underline shrink-0"
            >
              Manage
            </Link>
          </header>

          <div className="bg-surface-container-low/70 border border-outline-variant rounded-md p-gutter-md flex items-baseline justify-between">
            <div>
              <span className="font-label text-label-sm text-on-surface-variant">
                Monthly Recurring
              </span>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
                {formatCurrency(kpis.monthlySubCost, currency)}
              </p>
            </div>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {formatCurrency(kpis.annualSubCost, currency)} / yr
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {subBreakdown.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                No active subscriptions to analyze.
              </p>
            ) : (
              subBreakdown.map((item, idx) => (
                <div key={item.category} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-body-sm gap-2">
                    <span className="text-on-surface truncate">
                      {item.category} ({item.names})
                    </span>
                    <span className="text-on-surface-variant tabular-nums shrink-0">
                      {formatCurrency(item.monthly, currency)} ({item.pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                    <div
                      className={`h-full rounded-full ${SUB_BAR_COLORS[idx % SUB_BAR_COLORS.length]}`}
                      style={{ width: `${Math.min(100, item.pct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </AppLayout>
  );
}

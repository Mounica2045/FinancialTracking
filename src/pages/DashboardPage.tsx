import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import {
  computeBudgetProgress,
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  formatShortMonth,
  getCurrentMonthKey,
  getDaysUntil,
  getRecentMonthKeys,
  getSubscriptionMonthlyCost,
  roundMoney,
} from '../utils/finance';

const DONUT_COLORS = ['#8B5CF6', '#6366F1', '#F59E0B', '#10B981', '#F43F5E', '#38BDF8'];

export function DashboardPage() {
  const {
    incomes,
    expenses,
    subscriptions,
    budgets,
    savingsGoals,
    currency,
  } = useFinance();

  const [search, setSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [chartRange, setChartRange] = useState<'6M' | 'YTD'>('6M');
  const [hoveredCategory, setHoveredCategory] = useState<{ name: string; value: number } | null>(
    null
  );

  const currentMonth = getCurrentMonthKey();
  const prevMonth = getRecentMonthKeys(2, currentMonth)[0];

  // Live financial KPI calculations (strictly separating income, actual expenses, and savings)
  const metrics = useMemo(() => {
    const allIncome = roundMoney(incomes.reduce((acc, i) => acc + i.amount, 0));
    const allExpenses = roundMoney(expenses.reduce((acc, e) => acc + e.amount, 0));
    const totalBalance = roundMoney(allIncome - allExpenses);

    const curIncomeRows = incomes.filter((i) => i.date.startsWith(currentMonth));
    const prevIncomeRows = incomes.filter((i) => i.date.startsWith(prevMonth));
    const monthlyIncome = roundMoney(curIncomeRows.reduce((acc, i) => acc + i.amount, 0));
    const prevIncome = roundMoney(prevIncomeRows.reduce((acc, i) => acc + i.amount, 0));

    const curExpenseRows = expenses.filter((e) => e.date.startsWith(currentMonth));
    const prevExpenseRows = expenses.filter((e) => e.date.startsWith(prevMonth));
    const monthlyExpenses = roundMoney(curExpenseRows.reduce((acc, e) => acc + e.amount, 0));
    const prevExpenses = roundMoney(prevExpenseRows.reduce((acc, e) => acc + e.amount, 0));

    const monthlySavings = roundMoney(monthlyIncome - monthlyExpenses);
    const prevSavings = roundMoney(prevIncome - prevExpenses);
    const savingsRate = monthlyIncome > 0 ? Math.round((monthlySavings / monthlyIncome) * 1000) / 10 : 0;

    const pctChange = (cur: number, prev: number) => {
      if (prev <= 0) return cur > 0 ? 100 : 0;
      return Math.round(((cur - prev) / prev) * 1000) / 10;
    };

    const prevBalance = roundMoney(totalBalance - monthlySavings);
    const monthBudgetLimit = roundMoney(
      budgets
        .filter((b) => b.month === currentMonth)
        .reduce((acc, b) => acc + b.limitAmount, 0)
    );
    const budgetRemaining = roundMoney(monthBudgetLimit - monthlyExpenses);

    const uniqueAccounts = new Set(incomes.map((i) => i.account)).size;

    return {
      totalBalance,
      balanceChange: pctChange(totalBalance, Math.max(1, prevBalance)),
      uniqueAccounts: Math.max(1, uniqueAccounts),
      monthlyIncome,
      incomeChange: pctChange(monthlyIncome, prevIncome),
      incomeCount: curIncomeRows.length,
      monthlyExpenses,
      expenseChange: pctChange(monthlyExpenses, prevExpenses),
      budgetRemaining,
      monthBudgetLimit,
      monthlySavings,
      savingsChange: pctChange(monthlySavings, Math.max(1, prevSavings)),
      savingsRate,
    };
  }, [incomes, expenses, budgets, currentMonth, prevMonth]);

  // Monthly Cashflow data for 6M or YTD
  const cashflowData = useMemo(() => {
    const monthCount = chartRange === '6M' ? 6 : Math.max(6, Number(currentMonth.split('-')[1]));
    const keys = getRecentMonthKeys(monthCount, currentMonth);
    return keys.map((ym) => {
      const inc = roundMoney(
        incomes.filter((i) => i.date.startsWith(ym)).reduce((acc, i) => acc + i.amount, 0)
      );
      const exp = roundMoney(
        expenses.filter((e) => e.date.startsWith(ym)).reduce((acc, e) => acc + e.amount, 0)
      );
      return {
        monthKey: ym,
        month: formatShortMonth(ym),
        fullLabel: formatMonthLabel(ym),
        income: inc,
        expenses: exp,
        net: roundMoney(inc - exp),
      };
    });
  }, [incomes, expenses, chartRange, currentMonth]);

  const cashflowAverages = useMemo(() => {
    const len = Math.max(1, cashflowData.length);
    const avgInc = roundMoney(cashflowData.reduce((a, d) => a + d.income, 0) / len);
    const avgExp = roundMoney(cashflowData.reduce((a, d) => a + d.expenses, 0) / len);
    return {
      avgInc,
      avgExp,
      avgNet: roundMoney(avgInc - avgExp),
    };
  }, [cashflowData]);

  // Spending Breakdown Donut data (current month actual expenses)
  const spendingBreakdown = useMemo(() => {
    const curExp = expenses.filter((e) => e.date.startsWith(currentMonth));
    const grouped = new Map<string, number>();
    curExp.forEach((e) => {
      const groupName =
        e.category === 'Housing' || e.category === 'Utilities'
          ? 'Housing & Rent'
          : e.category === 'Groceries' || e.category === 'Dining'
            ? 'Food & Dining'
            : e.category === 'Subscriptions' || e.category === 'Shopping'
              ? 'Bills & Shopping'
              : e.category === 'Transport'
                ? 'Transport & Fuel'
                : e.category;
      grouped.set(groupName, roundMoney((grouped.get(groupName) || 0) + e.amount));
    });
    const total = roundMoney(curExp.reduce((a, e) => a + e.amount, 0));
    const list = Array.from(grouped.entries())
      .map(([name, value], idx) => ({
        name,
        value,
        pct: total > 0 ? Math.round((value / total) * 100) : 0,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value);
    return { total, list };
  }, [expenses, currentMonth]);

  // Computed current month budgets
  const currentBudgets = useMemo(() => {
    return budgets
      .filter((b) => b.month === currentMonth)
      .map((b) => computeBudgetProgress(b, expenses))
      .sort((a, b) => b.percentage - a.percentage)
      .slice(0, 4);
  }, [budgets, expenses, currentMonth]);

  // Active savings goals preview
  const activeGoals = useMemo(() => {
    return savingsGoals
      .filter((g) => g.status !== 'COMPLETED')
      .sort((a, b) => b.savedAmount / b.targetAmount - a.savedAmount / a.targetAmount)
      .slice(0, 2);
  }, [savingsGoals]);

  // Upcoming active subscription renewals (cancelled excluded)
  const activeSubs = useMemo(() => {
    const active = subscriptions
      .filter((s) => s.status === 'ACTIVE')
      .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
    const monthlyTotal = roundMoney(
      active.reduce((acc, s) => acc + getSubscriptionMonthlyCost(s), 0)
    );
    return { list: active.slice(0, 3), count: active.length, monthlyTotal };
  }, [subscriptions]);

  // Unified recent transactions feed
  const recentTransactions = useMemo(() => {
    const incItems = incomes.map((i) => ({
      id: `inc_${i.id}`,
      title: i.source,
      category: i.category,
      date: i.date,
      method: i.account,
      amount: i.amount,
      type: 'income' as const,
      icon: i.category === 'Salary' ? 'work' : 'arrow_downward',
    }));
    const expItems = expenses.map((e) => ({
      id: `exp_${e.id}`,
      title: e.merchant,
      category: e.category,
      date: e.date,
      method: e.paymentMethod,
      amount: e.amount,
      type: 'expense' as const,
      icon:
        e.category === 'Groceries'
          ? 'shopping_bag'
          : e.category === 'Subscriptions'
            ? 'autorenew'
            : e.category === 'Transport'
              ? 'directions_subway'
              : e.category === 'Housing'
                ? 'home'
                : 'receipt_long',
    }));

    const q = search.trim().toLowerCase();
    return [...incItems, ...expItems]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((tx) => {
        const matchType = txTypeFilter === 'all' || tx.type === txTypeFilter;
        const matchQuery =
          !q ||
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.method.toLowerCase().includes(q);
        return matchType && matchQuery;
      })
      .slice(0, 8);
  }, [incomes, expenses, search, txTypeFilter]);

  const monthLabel = formatMonthLabel(currentMonth);

  return (
    <AppLayout
      title="Dashboard"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search transactions..."
    >
      {/* Welcome & Quick Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">Financial Overview</h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Track cashflow, monthly budgets, and savings progress for {monthLabel}.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <Link
            to="/expenses?add=1"
            className="inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container-highest transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              remove
            </span>
            <span>Log Expense</span>
          </Link>
          <Link
            to="/income?add=1"
            className="inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container hover:text-on-primary-container transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Add Income</span>
          </Link>
        </div>
      </div>

      {/* 4 Financial Summary KPI Cards */}
      <section
        aria-label="Key Financial Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        {/* Total Balance */}
        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-primary/40 transition-colors duration-state-change">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <p className="font-label text-label-md text-on-surface-variant">Total Balance</p>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                {formatCurrency(metrics.totalBalance, currency)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                Across {metrics.uniqueAccounts} linked{' '}
                {metrics.uniqueAccounts === 1 ? 'account' : 'accounts'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-md bg-primary/15 border border-primary/30 flex items-center justify-center text-on-primary-container shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                account_balance_wallet
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success-container/70 text-on-success-container font-label text-label-md tabular-nums">
                {metrics.balanceChange >= 0 ? `+${metrics.balanceChange}%` : `${metrics.balanceChange}%`}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                vs {formatShortMonth(prevMonth)}
              </span>
            </div>
            <svg viewBox="0 0 64 20" className="w-16 h-5 text-primary shrink-0" aria-hidden="true">
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points="2,16 14,14 26,15 38,10 50,7 62,3"
              />
            </svg>
          </div>
        </article>

        {/* Monthly Income */}
        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-primary/40 transition-colors duration-state-change">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <p className="font-label text-label-md text-on-surface-variant">Monthly Income</p>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                {formatCurrency(metrics.monthlyIncome, currency)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {metrics.incomeCount} {metrics.incomeCount === 1 ? 'deposit' : 'deposits'} this month
              </p>
            </div>
            <div className="w-10 h-10 rounded-md bg-success/15 border border-success/30 flex items-center justify-center text-success shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                trending_up
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success-container/70 text-on-success-container font-label text-label-md tabular-nums">
                {metrics.incomeChange >= 0 ? `+${metrics.incomeChange}%` : `${metrics.incomeChange}%`}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                vs {formatShortMonth(prevMonth)}
              </span>
            </div>
            <svg viewBox="0 0 64 20" className="w-16 h-5 text-success shrink-0" aria-hidden="true">
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points="2,14 14,12 26,11 38,13 50,9 62,3"
              />
            </svg>
          </div>
        </article>

        {/* Monthly Expenses */}
        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-primary/40 transition-colors duration-state-change">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <p className="font-label text-label-md text-on-surface-variant">Monthly Expenses</p>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                {formatCurrency(metrics.monthlyExpenses, currency)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5 tabular-nums">
                {metrics.monthBudgetLimit > 0
                  ? metrics.budgetRemaining >= 0
                    ? `${formatCurrency(metrics.budgetRemaining, currency)} budget left`
                    : `${formatCurrency(Math.abs(metrics.budgetRemaining), currency)} over budget`
                  : 'No monthly budget set'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-md bg-error/15 border border-error/30 flex items-center justify-center text-on-error-container shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                trending_down
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-md tabular-nums ${
                  metrics.expenseChange <= 0
                    ? 'bg-success-container/70 text-on-success-container'
                    : 'bg-error-container/70 text-on-error-container'
                }`}
              >
                {metrics.expenseChange > 0
                  ? `+${metrics.expenseChange}%`
                  : `${metrics.expenseChange}%`}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                vs {formatShortMonth(prevMonth)}
              </span>
            </div>
            <svg viewBox="0 0 64 20" className="w-16 h-5 text-secondary shrink-0" aria-hidden="true">
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points="2,6 14,10 26,5 38,14 50,11 62,13"
              />
            </svg>
          </div>
        </article>

        {/* Total Savings */}
        <article className="h-full bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-primary/40 transition-colors duration-state-change">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <p className="font-label text-label-md text-on-surface-variant">Total Savings</p>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                {formatCurrency(metrics.monthlySavings, currency)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5 tabular-nums">
                {metrics.savingsRate}% savings rate
              </p>
            </div>
            <div className="w-10 h-10 rounded-md bg-secondary/15 border border-secondary/30 flex items-center justify-center text-on-secondary-container shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                savings
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success-container/70 text-on-success-container font-label text-label-md tabular-nums">
                {metrics.savingsChange >= 0
                  ? `+${metrics.savingsChange}%`
                  : `${metrics.savingsChange}%`}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                vs {formatShortMonth(prevMonth)}
              </span>
            </div>
            <svg
              viewBox="0 0 64 20"
              className="w-16 h-5 text-on-primary-container shrink-0"
              aria-hidden="true"
            >
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points="2,16 14,13 26,14 38,9 50,8 62,2"
              />
            </svg>
          </div>
        </article>
      </section>

      {/* Analytics Section: Monthly Cashflow + Spending Breakdown */}
      <section
        aria-label="Financial Analytics"
        className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-md items-stretch"
      >
        {/* Income vs Expenses Monthly Bar Chart (2 cols) */}
        <article className="xl:col-span-2 bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">Monthly Cashflow</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Income vs Expenses comparison ({cashflowData[0]?.month} –{' '}
                {cashflowData[cashflowData.length - 1]?.fullLabel})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-md">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
                  <span className="font-label text-label-md text-on-surface-variant">Income</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-secondary" />
                  <span className="font-label text-label-md text-on-surface-variant">Expenses</span>
                </div>
              </div>
              <div
                className="inline-flex items-center p-0.5 rounded bg-surface-container-low border border-outline-variant"
                role="group"
                aria-label="Chart range"
              >
                <button
                  type="button"
                  onClick={() => setChartRange('6M')}
                  className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors ${
                    chartRange === '6M'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  6M
                </button>
                <button
                  type="button"
                  onClick={() => setChartRange('YTD')}
                  className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors ${
                    chartRange === 'YTD'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  YTD
                </button>
              </div>
            </div>
          </header>

          {/* Quick Summary Strip */}
          <div className="grid grid-cols-3 gap-gutter-sm p-3 rounded-md bg-surface-container-low border border-outline-variant/70">
            <div>
              <span className="font-body text-body-sm text-on-surface-variant">Avg. Income</span>
              <p className="font-title text-title-md text-on-surface tabular-nums">
                {formatCurrency(cashflowAverages.avgInc, currency)}
              </p>
            </div>
            <div>
              <span className="font-body text-body-sm text-on-surface-variant">Avg. Expense</span>
              <p className="font-title text-title-md text-on-surface tabular-nums">
                {formatCurrency(cashflowAverages.avgExp, currency)}
              </p>
            </div>
            <div>
              <span className="font-body text-body-sm text-on-surface-variant">
                Avg. Net Surplus
              </span>
              <p className="font-title text-title-md text-success tabular-nums">
                {formatCurrency(cashflowAverages.avgNet, currency, { signed: true })}
              </p>
            </div>
          </div>

          <div className="w-full h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflowData} barGap={6} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#24324E" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="month"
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
                  cursor={{ fill: '#1E2C47', opacity: 0.45 }}
                  contentStyle={{
                    backgroundColor: '#263656',
                    borderColor: '#24324E',
                    borderRadius: '12px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    formatCurrency(Number(value), currency),
                    name === 'income' ? 'Income' : 'Expenses',
                  ]}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                />
                <Bar dataKey="income" fill="#8B5CF6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="expenses" fill="#6366F1" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* Spending Breakdown Donut Chart */}
        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-start justify-between">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">Spending Breakdown</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                {monthLabel} categories
              </p>
            </div>
            <Link
              to="/reports"
              className="font-label text-label-md text-on-primary-container hover:underline"
            >
              Details
            </Link>
          </header>

          {spendingBreakdown.list.length === 0 ? (
            <div className="py-12 text-center font-body text-body-md text-on-surface-variant">
              No expenses logged for {monthLabel} yet.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center py-1">
                <div className="relative w-44 h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={spendingBreakdown.list}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={76}
                        strokeWidth={0}
                        onMouseEnter={(_, idx) => {
                          const item = spendingBreakdown.list[idx];
                          if (item) setHoveredCategory({ name: item.name, value: item.value });
                        }}
                        onMouseLeave={() => setHoveredCategory(null)}
                      >
                        {spendingBreakdown.list.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} className="cursor-pointer" />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                    <span className="font-label text-label-sm text-on-surface-variant truncate max-w-full">
                      {hoveredCategory ? hoveredCategory.name : 'Total Spent'}
                    </span>
                    <span className="font-title text-title-lg text-on-surface tabular-nums">
                      {formatCurrency(
                        hoveredCategory ? hoveredCategory.value : spendingBreakdown.total,
                        currency
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <ul className="flex flex-col gap-2">
                {spendingBreakdown.list.slice(0, 4).map((item) => (
                  <li
                    key={item.name}
                    onMouseEnter={() => setHoveredCategory({ name: item.name, value: item.value })}
                    onMouseLeave={() => setHoveredCategory(null)}
                    className="flex items-center justify-between text-body-sm p-1.5 rounded hover:bg-surface-container-high/50 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-on-surface truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-label text-on-surface tabular-nums shrink-0">
                      {formatCurrency(item.value, currency)}{' '}
                      <span className="text-on-surface-variant">({item.pct}%)</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </article>
      </section>

      {/* Budgets + Savings Goals + Upcoming Subscription Renewals */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md items-stretch">
        {/* Budget Overview */}
        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">Budget Overview</h3>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {formatCurrency(Math.max(0, metrics.budgetRemaining), currency)} left of{' '}
                {formatCurrency(metrics.monthBudgetLimit, currency)}
              </p>
            </div>
            <Link
              to="/budgets"
              className="font-label text-label-md text-on-primary-container hover:underline"
            >
              Manage
            </Link>
          </header>

          {currentBudgets.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant py-6 text-center">
              No monthly budgets created yet.
            </p>
          ) : (
            <div className="flex flex-col gap-3.5">
              {currentBudgets.map((b) => {
                const barColor =
                  b.status === 'exceeded'
                    ? 'bg-error'
                    : b.status === 'warning'
                      ? 'bg-warning'
                      : b.percentage >= 80
                        ? 'bg-primary'
                        : 'bg-success';
                const textColor =
                  b.status === 'exceeded'
                    ? 'text-on-error-container'
                    : b.status === 'warning'
                      ? 'text-warning'
                      : b.percentage >= 80
                        ? 'text-on-surface-variant'
                        : 'text-success';
                return (
                  <div key={b.id}>
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <span className="font-label text-label-md text-on-surface truncate">
                        {b.category}
                      </span>
                      <span className={`font-body text-body-sm tabular-nums shrink-0 ${textColor}`}>
                        {formatCurrency(b.spent, currency)} / {formatCurrency(b.limitAmount, currency)}{' '}
                        ({b.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.min(100, b.percentage)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        {/* Savings Goals */}
        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">Savings Goals</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                {savingsGoals.filter((g) => g.status !== 'COMPLETED').length} active milestones
              </p>
            </div>
            <Link
              to="/savings-goals"
              className="font-label text-label-md text-on-primary-container hover:underline"
            >
              View all
            </Link>
          </header>

          {activeGoals.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant py-6 text-center">
              All savings goals completed or none created yet.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {activeGoals.map((goal, idx) => {
                const pct =
                  goal.targetAmount > 0
                    ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100))
                    : 0;
                const isPrimary = idx === 0;
                return (
                  <div
                    key={goal.id}
                    className="p-3 rounded-md bg-surface-container-low border border-outline-variant flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-title-md text-on-surface truncate">
                        {goal.name}
                      </span>
                      <span
                        className={`font-label text-label-md tabular-nums ${
                          isPrimary ? 'text-on-primary-container' : 'text-success'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isPrimary ? 'bg-primary' : 'bg-success'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-body-sm text-on-surface-variant tabular-nums">
                      <span>
                        {formatCurrency(goal.savedAmount, currency)} /{' '}
                        {formatCurrency(goal.targetAmount, currency)}
                      </span>
                      <span>{formatDisplayDate(goal.targetDate)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        {/* Upcoming Subscription Renewals */}
        <article className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">Upcoming Renewals</h3>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {formatCurrency(activeSubs.monthlyTotal, currency)}/mo across {activeSubs.count}{' '}
                {activeSubs.count === 1 ? 'service' : 'services'}
              </p>
            </div>
            <Link
              to="/subscriptions"
              className="font-label text-label-md text-on-primary-container hover:underline"
            >
              Manage
            </Link>
          </header>

          {activeSubs.list.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant py-6 text-center">
              No active subscriptions scheduled.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {activeSubs.list.map((sub, idx) => {
                const days = getDaysUntil(sub.nextRenewalDate);
                const urgent = days <= 7;
                const badgeStyles = [
                  'bg-success/15 border-success/30 text-success',
                  'bg-error/15 border-error/30 text-on-error-container',
                  'bg-primary/15 border-primary/30 text-on-primary-container',
                ][idx % 3];
                return (
                  <li
                    key={sub.id}
                    className="p-3 rounded-md bg-surface-container-low border border-outline-variant flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-md border flex items-center justify-center font-title text-title-md shrink-0 ${badgeStyles}`}
                      >
                        {sub.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-title text-title-md text-on-surface truncate">
                          {sub.name}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant tabular-nums truncate">
                          {formatDisplayDate(sub.nextRenewalDate).slice(0, 6)} • {sub.paymentMethod}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-title text-title-md text-on-surface tabular-nums">
                        {formatCurrency(sub.amount, currency)}
                      </p>
                      <span
                        className={`font-label text-label-sm ${
                          urgent ? 'text-warning' : 'text-on-surface-variant'
                        }`}
                      >
                        {days <= 0 ? 'Due today' : days === 1 ? 'In 1 day' : `In ${days} days`}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>

      {/* Recent Transactions Table */}
      <section className="bg-surface-container border border-outline-variant rounded-lg overflow-hidden">
        <header className="p-gutter-lg border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h3 className="font-title text-title-lg text-on-surface">Recent Transactions</h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Latest income and expense activity across accounts
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value as 'all' | 'income' | 'expense')}
              aria-label="Filter by type"
              className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              <option value="all">All Types</option>
              <option value="income">Income Only</option>
              <option value="expense">Expenses Only</option>
            </select>
            <Link
              to="/expenses"
              className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-highest transition-colors"
            >
              View All
            </Link>
          </div>
        </header>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low/60">
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Transaction
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Category
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Date
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant">
                  Method
                </th>
                <th scope="col" className="py-3 px-gutter-md font-label text-label-md text-on-surface-variant text-right">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {recentTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 px-gutter-md text-center font-body text-body-md text-on-surface-variant"
                  >
                    No transactions match your current filter.
                  </td>
                </tr>
              ) : (
                recentTransactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="hover:bg-surface-container-high/50 transition-colors duration-state-change"
                  >
                    <td className="py-3.5 px-gutter-md">
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-8 h-8 rounded border flex items-center justify-center shrink-0 ${
                            tx.type === 'income'
                              ? 'bg-success/15 border-success/30 text-success'
                              : 'bg-surface-container-high border-outline-variant text-on-surface-variant'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            {tx.icon}
                          </span>
                        </span>
                        <span className="font-body text-body-md text-on-surface">{tx.title}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-gutter-md">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          tx.type === 'income'
                            ? 'bg-success-container/70 text-on-success-container'
                            : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {tx.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface-variant tabular-nums">
                      {formatDisplayDate(tx.date)}
                    </td>
                    <td className="py-3.5 px-gutter-md font-body text-body-md text-on-surface-variant">
                      {tx.method}
                    </td>
                    <td
                      className={`py-3.5 px-gutter-md font-title text-title-md text-right tabular-nums ${
                        tx.type === 'income' ? 'text-success' : 'text-on-error-container'
                      }`}
                    >
                      {tx.type === 'income'
                        ? `+${formatCurrency(tx.amount, currency)}`
                        : `-${formatCurrency(tx.amount, currency)}`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AppLayout>
  );
}

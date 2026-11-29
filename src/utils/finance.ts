import type {
  BillingCycle,
  BudgetRecord,
  CurrencyCode,
  ExpenseCategory,
  ExpenseRecord,
  SubscriptionRecord,
} from '../types/finance';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getCurrencySymbol(currency: CurrencyCode = 'INR'): string {
  switch (currency) {
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    case 'INR':
    default:
      return '₹';
  }
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'INR',
  options?: { signed?: boolean; compact?: boolean }
): string {
  const safeAmount = Number.isFinite(amount) ? roundMoney(amount) : 0;
  const abs = Math.abs(safeAmount);
  const symbol = getCurrencySymbol(currency);
  const locale = currency === 'INR' ? 'en-IN' : currency === 'EUR' ? 'de-DE' : 'en-US';

  let formatted: string;
  if (options?.compact && currency === 'INR') {
    if (abs >= 100000) {
      formatted = `${(abs / 100000).toFixed(1).replace(/\.0$/, '')}L`;
    } else if (abs >= 1000) {
      formatted = `${(abs / 1000).toFixed(0)}K`;
    } else {
      formatted = abs.toLocaleString(locale, { maximumFractionDigits: 0 });
    }
  } else {
    formatted = abs.toLocaleString(locale, {
      minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }

  if (options?.signed) {
    if (safeAmount > 0) return `+${symbol}${formatted}`;
    if (safeAmount < 0) return `-${symbol}${formatted}`;
    return `${symbol}${formatted}`;
  }
  return safeAmount < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const day = String(d).padStart(2, '0');
  return `${day} ${MONTH_SHORT[(m || 1) - 1]} ${y}`;
}

export function formatMonthLabel(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  return `${MONTH_LONG[(m || 1) - 1]} ${y}`;
}

export function formatShortMonth(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [, m] = ym.split('-').map(Number);
  return MONTH_SHORT[(m || 1) - 1];
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getRecentMonthKeys(count: number, endMonthKey = getCurrentMonthKey()): string[] {
  const [y, m] = endMonthKey.split('-').map(Number);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(y, m - 1 - i, 1);
    const ky = dt.getFullYear();
    const km = String(dt.getMonth() + 1).padStart(2, '0');
    keys.push(`${ky}-${km}`);
  }
  return keys;
}

export function getDaysUntil(isoDate: string, fromIso = getTodayIso()): number {
  const target = new Date(`${isoDate}T00:00:00`);
  const base = new Date(`${fromIso}T00:00:00`);
  const diffMs = target.getTime() - base.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function calculateNextRenewalDate(fromIso: string, cycle: BillingCycle): string {
  const dt = new Date(`${fromIso}T00:00:00`);
  switch (cycle) {
    case 'WEEKLY':
      dt.setDate(dt.getDate() + 7);
      break;
    case 'MONTHLY':
      dt.setMonth(dt.getMonth() + 1);
      break;
    case 'QUARTERLY':
      dt.setMonth(dt.getMonth() + 3);
      break;
    case 'HALF_YEARLY':
      dt.setMonth(dt.getMonth() + 6);
      break;
    case 'YEARLY':
      dt.setFullYear(dt.getFullYear() + 1);
      break;
  }
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Normalizes a subscription's recurring charge into monthly cost.
 * Cancelled subscriptions contribute 0 (critical financial rule).
 */
export function getSubscriptionMonthlyCost(sub: Pick<SubscriptionRecord, 'amount' | 'billingCycle' | 'status'>): number {
  if (sub.status !== 'ACTIVE') return 0;
  switch (sub.billingCycle) {
    case 'WEEKLY':
      return roundMoney((sub.amount * 52) / 12);
    case 'MONTHLY':
      return roundMoney(sub.amount);
    case 'QUARTERLY':
      return roundMoney(sub.amount / 3);
    case 'HALF_YEARLY':
      return roundMoney(sub.amount / 6);
    case 'YEARLY':
      return roundMoney(sub.amount / 12);
  }
}

export function getSubscriptionAnnualCost(sub: Pick<SubscriptionRecord, 'amount' | 'billingCycle' | 'status'>): number {
  if (sub.status !== 'ACTIVE') return 0;
  switch (sub.billingCycle) {
    case 'WEEKLY':
      return roundMoney(sub.amount * 52);
    case 'MONTHLY':
      return roundMoney(sub.amount * 12);
    case 'QUARTERLY':
      return roundMoney(sub.amount * 4);
    case 'HALF_YEARLY':
      return roundMoney(sub.amount * 2);
    case 'YEARLY':
      return roundMoney(sub.amount);
  }
}

export function getBillingCycleLabel(cycle: BillingCycle): string {
  switch (cycle) {
    case 'WEEKLY':
      return 'Weekly';
    case 'MONTHLY':
      return 'Monthly';
    case 'QUARTERLY':
      return 'Quarterly';
    case 'HALF_YEARLY':
      return 'Half-Yearly';
    case 'YEARLY':
      return 'Yearly';
  }
}

/**
 * Maps a budget category name to the expense categories that belong to it.
 * Budget calculations strictly use actual expenses (never income or savings).
 */
export function matchExpenseToBudgetCategory(
  expenseCategory: ExpenseCategory,
  budgetCategory: string
): boolean {
  const b = budgetCategory.toLowerCase();
  const e = expenseCategory.toLowerCase();
  if (b === e) return true;
  if (b.includes('food') || b.includes('dining')) {
    return e === 'dining' || e === 'groceries';
  }
  if (b.includes('housing') || b.includes('rent')) {
    return e === 'housing' || e === 'utilities';
  }
  if (b.includes('shopping')) {
    return e === 'shopping';
  }
  if (b.includes('subscription') || b.includes('media')) {
    return e === 'subscriptions';
  }
  if (b.includes('transport') || b.includes('fuel')) {
    return e === 'transport';
  }
  if (b.includes('health') || b.includes('wellness')) {
    return e === 'health';
  }
  return b.includes(e);
}

export interface ComputedBudget extends BudgetRecord {
  spent: number;
  remaining: number;
  percentage: number;
  status: 'exceeded' | 'warning' | 'ontrack';
}

export function computeBudgetProgress(
  budget: BudgetRecord,
  expenses: ExpenseRecord[]
): ComputedBudget {
  const spent = roundMoney(
    expenses
      .filter(
        (exp) =>
          exp.date.startsWith(budget.month) &&
          matchExpenseToBudgetCategory(exp.category, budget.category)
      )
      .reduce((acc, exp) => acc + exp.amount, 0)
  );
  const remaining = roundMoney(budget.limitAmount - spent);
  const percentage = budget.limitAmount > 0 ? Math.round((spent / budget.limitAmount) * 100) : 0;
  let status: 'exceeded' | 'warning' | 'ontrack' = 'ontrack';
  if (spent > budget.limitAmount) {
    status = 'exceeded';
  } else if (percentage >= budget.alertThreshold) {
    status = 'warning';
  }
  return { ...budget, spent, remaining, percentage, status };
}

export function formatRelativeTime(ts: unknown): string {
  if (!ts) return 'Just now';
  let date: Date | null = null;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (ts instanceof Date) {
    date = ts;
  } else if (typeof ts === 'string' || typeof ts === 'number') {
    date = new Date(ts);
  }
  if (!date || Number.isNaN(date.getTime())) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hours ago`;
  const days = Math.floor(diffSec / 86400);
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

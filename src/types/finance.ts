export type CurrencyCode = 'INR' | 'USD' | 'EUR';
export type ThemePreference = 'dark' | 'system';

export type IncomeCategory =
  | 'Salary'
  | 'Freelance'
  | 'Dividends'
  | 'Business'
  | 'Bonus'
  | 'Other';

export type ExpenseCategory =
  | 'Groceries'
  | 'Dining'
  | 'Transport'
  | 'Housing'
  | 'Shopping'
  | 'Subscriptions'
  | 'Health'
  | 'Utilities'
  | 'Other';

export type SubscriptionCategory =
  | 'Entertainment'
  | 'Productivity'
  | 'Cloud'
  | 'Fitness'
  | 'Utilities'
  | 'Other';

export type BillingCycle =
  | 'WEEKLY'
  | 'MONTHLY'
  | 'QUARTERLY'
  | 'HALF_YEARLY'
  | 'YEARLY';

export type SubscriptionStatus = 'ACTIVE' | 'CANCELLED';
export type SavingsGoalStatus = 'IN_PROGRESS' | 'COMPLETED';
export type NotificationCategory = 'budget' | 'renewal' | 'goal';
export type NotificationSeverity = 'error' | 'warning' | 'success' | 'info';

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salary',
  'Freelance',
  'Dividends',
  'Business',
  'Bonus',
  'Other',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Groceries',
  'Dining',
  'Transport',
  'Housing',
  'Shopping',
  'Subscriptions',
  'Health',
  'Utilities',
  'Other',
];

export const SUBSCRIPTION_CATEGORIES: SubscriptionCategory[] = [
  'Entertainment',
  'Productivity',
  'Cloud',
  'Fitness',
  'Utilities',
  'Other',
];

export const BILLING_CYCLES: { value: BillingCycle; label: string }[] = [
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'HALF_YEARLY', label: 'Half-Yearly' },
  { value: 'YEARLY', label: 'Yearly' },
];

// Validation boundaries synced verbatim with firebase-blueprint.json
export const FIELD_LIMITS = {
  displayNameMax: 100,
  emailMax: 150,
  roleTitleMax: 120,
  photoUrlMax: 1000,
  sourceMax: 120,
  merchantMax: 120,
  accountMax: 80,
  paymentMethodMax: 80,
  notesMax: 300,
  subscriptionNameMax: 100,
  budgetCategoryMax: 80,
  goalNameMax: 100,
  iconMax: 40,
  notifTitleMax: 140,
  notifMessageMax: 400,
  maxAmount: 1_000_000_000,
  isoDateRegex: /^\d{4}-\d{2}-\d{2}$/,
  monthRegex: /^\d{4}-\d{2}$/,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  roleTitle: string;
  photoUrl: string;
  currency: CurrencyCode;
  theme: ThemePreference;
  notifyBudgetWarnings: boolean;
  notifyRenewals: boolean;
  notifyGoals: boolean;
  seeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IncomeRecord {
  id: string;
  userId: string;
  source: string;
  category: IncomeCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  account: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseRecord {
  id: string;
  userId: string;
  merchant: string;
  category: ExpenseCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  paymentMethod: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  name: string;
  category: SubscriptionCategory;
  amount: number;
  billingCycle: BillingCycle;
  nextRenewalDate: string; // YYYY-MM-DD
  paymentMethod: string;
  status: SubscriptionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BudgetRecord {
  id: string;
  userId: string;
  category: string;
  month: string; // YYYY-MM
  limitAmount: number;
  alertThreshold: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavingsGoalRecord {
  id: string;
  userId: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string; // YYYY-MM-DD
  icon: string;
  status: SavingsGoalStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  read: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

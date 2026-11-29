import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  adjustSavingsGoalAmount,
  createBudget,
  createExpense,
  createIncome,
  createNotification,
  createSavingsGoal,
  createSubscription,
  deleteBudget,
  deleteExpense,
  deleteIncome,
  deleteNotification,
  deleteSavingsGoal,
  deleteSubscription,
  markAllNotificationsRead,
  markNotificationRead,
  resetWorkspaceData,
  subscribeUserCollection,
  toggleSubscriptionStatus,
  updateBudget,
  updateExpense,
  updateIncome,
  updateSubscription,
} from '../services/financeService';
import type {
  BillingCycle,
  BudgetRecord,
  CurrencyCode,
  ExpenseCategory,
  ExpenseRecord,
  IncomeCategory,
  IncomeRecord,
  NotificationRecord,
  SavingsGoalRecord,
  SubscriptionCategory,
  SubscriptionRecord,
  SubscriptionStatus,
} from '../types/finance';
import {
  computeBudgetProgress,
  formatCurrency,
  getCurrentMonthKey,
  matchExpenseToBudgetCategory,
  roundMoney,
} from '../utils/finance';

interface FinanceContextValue {
  loading: boolean;
  error: string | null;
  currency: CurrencyCode;
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  subscriptions: SubscriptionRecord[];
  budgets: BudgetRecord[];
  savingsGoals: SavingsGoalRecord[];
  notifications: NotificationRecord[];
  unreadCount: number;
  currentMonthBudgetSummary: {
    monthKey: string;
    totalLimit: number;
    totalSpent: number;
    pct: number;
  };
  addIncome: (input: {
    source: string;
    category: IncomeCategory;
    amount: number;
    date: string;
    account: string;
    notes?: string;
  }) => Promise<void>;
  editIncome: (
    id: string,
    input: {
      source: string;
      category: IncomeCategory;
      amount: number;
      date: string;
      account: string;
      notes?: string;
    }
  ) => Promise<void>;
  removeIncome: (id: string) => Promise<void>;
  addExpense: (input: {
    merchant: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
    paymentMethod: string;
    notes?: string;
  }) => Promise<void>;
  editExpense: (
    id: string,
    input: {
      merchant: string;
      category: ExpenseCategory;
      amount: number;
      date: string;
      paymentMethod: string;
      notes?: string;
    }
  ) => Promise<void>;
  removeExpense: (id: string) => Promise<void>;
  addSubscription: (input: {
    name: string;
    category: SubscriptionCategory;
    amount: number;
    billingCycle: BillingCycle;
    nextRenewalDate: string;
    paymentMethod: string;
  }) => Promise<void>;
  editSubscription: (
    id: string,
    input: {
      name: string;
      category: SubscriptionCategory;
      amount: number;
      billingCycle: BillingCycle;
      nextRenewalDate: string;
      paymentMethod: string;
    }
  ) => Promise<void>;
  changeSubscriptionStatus: (
    id: string,
    nextStatus: SubscriptionStatus,
    nextRenewalDate: string
  ) => Promise<void>;
  removeSubscription: (id: string) => Promise<void>;
  addBudget: (input: {
    category: string;
    month: string;
    limitAmount: number;
    alertThreshold: number;
  }) => Promise<void>;
  editBudget: (
    id: string,
    input: {
      category: string;
      month: string;
      limitAmount: number;
      alertThreshold: number;
    }
  ) => Promise<void>;
  removeBudget: (id: string) => Promise<void>;
  addSavingsGoal: (input: {
    name: string;
    targetAmount: number;
    savedAmount: number;
    targetDate: string;
    icon?: string;
  }) => Promise<void>;
  contributeToGoal: (goal: SavingsGoalRecord, amount: number) => Promise<void>;
  withdrawFromGoal: (goal: SavingsGoalRecord, amount: number) => Promise<void>;
  removeSavingsGoal: (id: string) => Promise<void>;
  readNotification: (id: string) => Promise<void>;
  readAllNotifications: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
  resetWorkspace: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | undefined>(undefined);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, authReady } = useAuth();
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [budgets, setBudgets] = useState<BudgetRecord[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoalRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const currency: CurrencyCode = profile?.currency || 'INR';

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setIncomes([]);
      setExpenses([]);
      setSubscriptions([]);
      setBudgets([]);
      setSavingsGoals([]);
      setNotifications([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 6) {
        setLoading(false);
      }
    };

    const handleErr = (err: Error) => {
      setError(err.message);
      setLoading(false);
    };

    const unsubs = [
      subscribeUserCollection<IncomeRecord>(
        user.uid,
        'incomes',
        (rows) => {
          setIncomes([...rows].sort((a, b) => b.date.localeCompare(a.date)));
          markLoaded();
        },
        handleErr
      ),
      subscribeUserCollection<ExpenseRecord>(
        user.uid,
        'expenses',
        (rows) => {
          setExpenses([...rows].sort((a, b) => b.date.localeCompare(a.date)));
          markLoaded();
        },
        handleErr
      ),
      subscribeUserCollection<SubscriptionRecord>(
        user.uid,
        'subscriptions',
        (rows) => {
          setSubscriptions(
            [...rows].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate))
          );
          markLoaded();
        },
        handleErr
      ),
      subscribeUserCollection<BudgetRecord>(
        user.uid,
        'budgets',
        (rows) => {
          setBudgets(rows);
          markLoaded();
        },
        handleErr
      ),
      subscribeUserCollection<SavingsGoalRecord>(
        user.uid,
        'savingsGoals',
        (rows) => {
          setSavingsGoals(rows);
          markLoaded();
        },
        handleErr
      ),
      subscribeUserCollection<NotificationRecord>(
        user.uid,
        'notifications',
        (rows) => {
          const sorted = [...rows].sort((a, b) => {
            if (a.read !== b.read) return a.read ? 1 : -1;
            return b.id.localeCompare(a.id);
          });
          setNotifications(sorted);
          markLoaded();
        },
        handleErr
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const currentMonthBudgetSummary = useMemo(() => {
    const monthKey = getCurrentMonthKey();
    const monthBudgets = budgets.filter((b) => b.month === monthKey);
    const totalLimit = roundMoney(monthBudgets.reduce((acc, b) => acc + b.limitAmount, 0));
    const totalSpent = roundMoney(
      expenses
        .filter((e) => e.date.startsWith(monthKey))
        .reduce((acc, e) => acc + e.amount, 0)
    );
    const pct = totalLimit > 0 ? Math.min(999, Math.round((totalSpent / totalLimit) * 100)) : 0;
    return { monthKey, totalLimit, totalSpent, pct };
  }, [budgets, expenses]);

  const addIncome: FinanceContextValue['addIncome'] = async (input) => {
    if (!user) throw new Error('Not signed in');
    await createIncome(user.uid, input);
  };

  const editIncome: FinanceContextValue['editIncome'] = async (id, input) => {
    if (!user) throw new Error('Not signed in');
    await updateIncome(user.uid, id, input);
  };

  const removeIncome = async (id: string) => {
    if (!user) throw new Error('Not signed in');
    await deleteIncome(user.uid, id);
  };

  const addExpense: FinanceContextValue['addExpense'] = async (input) => {
    if (!user) throw new Error('Not signed in');
    await createExpense(user.uid, input);

    // Trigger budget warning notification if enabled and threshold crossed
    if (profile?.notifyBudgetWarnings !== false) {
      const month = input.date.slice(0, 7);
      const matchingBudget = budgets.find(
        (b) => b.month === month && matchExpenseToBudgetCategory(input.category, b.category)
      );
      if (matchingBudget) {
        const before = computeBudgetProgress(matchingBudget, expenses);
        const newSpent = roundMoney(before.spent + input.amount);
        const newPct = Math.round((newSpent / matchingBudget.limitAmount) * 100);
        if (newSpent > matchingBudget.limitAmount && before.spent <= matchingBudget.limitAmount) {
          await createNotification(user.uid, {
            title: `${matchingBudget.category} budget exceeded`,
            message: `Spent ${formatCurrency(newSpent, currency)} against your ${formatCurrency(matchingBudget.limitAmount, currency)} monthly limit (${newPct}%).`,
            category: 'budget',
            severity: 'error',
          });
        } else if (newPct >= matchingBudget.alertThreshold && before.percentage < matchingBudget.alertThreshold) {
          await createNotification(user.uid, {
            title: `${matchingBudget.category} reached ${newPct}% of budget`,
            message: `${formatCurrency(Math.max(0, matchingBudget.limitAmount - newSpent), currency)} remaining for this month.`,
            category: 'budget',
            severity: 'warning',
          });
        }
      }
    }
  };

  const editExpense: FinanceContextValue['editExpense'] = async (id, input) => {
    if (!user) throw new Error('Not signed in');
    await updateExpense(user.uid, id, input);
  };

  const removeExpense = async (id: string) => {
    if (!user) throw new Error('Not signed in');
    await deleteExpense(user.uid, id);
  };

  const addSubscription: FinanceContextValue['addSubscription'] = async (input) => {
    if (!user) throw new Error('Not signed in');
    await createSubscription(user.uid, input);
  };

  const editSubscription: FinanceContextValue['editSubscription'] = async (id, input) => {
    if (!user) throw new Error('Not signed in');
    await updateSubscription(user.uid, id, input);
  };

  const changeSubscriptionStatus: FinanceContextValue['changeSubscriptionStatus'] = async (
    id,
    nextStatus,
    nextRenewalDate
  ) => {
    if (!user) throw new Error('Not signed in');
    await toggleSubscriptionStatus(user.uid, id, nextStatus, nextRenewalDate);
  };

  const removeSubscription = async (id: string) => {
    if (!user) throw new Error('Not signed in');
    await deleteSubscription(user.uid, id);
  };

  const addBudget: FinanceContextValue['addBudget'] = async (input) => {
    if (!user) throw new Error('Not signed in');
    await createBudget(user.uid, input);
  };

  const editBudget: FinanceContextValue['editBudget'] = async (id, input) => {
    if (!user) throw new Error('Not signed in');
    await updateBudget(user.uid, id, input);
  };

  const removeBudget = async (id: string) => {
    if (!user) throw new Error('Not signed in');
    await deleteBudget(user.uid, id);
  };

  const addSavingsGoal: FinanceContextValue['addSavingsGoal'] = async (input) => {
    if (!user) throw new Error('Not signed in');
    await createSavingsGoal(user.uid, input);
  };

  const contributeToGoal = async (goal: SavingsGoalRecord, amount: number) => {
    if (!user) throw new Error('Not signed in');
    const prevPct = Math.round((goal.savedAmount / goal.targetAmount) * 100);
    const { nextSaved, reachedGoal } = await adjustSavingsGoalAmount(user.uid, goal, Math.abs(amount));
    const nextPct = Math.round((nextSaved / goal.targetAmount) * 100);

    if (profile?.notifyGoals !== false) {
      if (reachedGoal) {
        await createNotification(user.uid, {
          title: `${goal.name} goal completed!`,
          message: `You reached your target of ${formatCurrency(goal.targetAmount, currency)}.`,
          category: 'goal',
          severity: 'success',
        });
      } else if ((prevPct < 80 && nextPct >= 80) || (prevPct < 50 && nextPct >= 50)) {
        await createNotification(user.uid, {
          title: `${goal.name} reached ${nextPct}%`,
          message: `${formatCurrency(goal.targetAmount - nextSaved, currency)} remaining to reach your target.`,
          category: 'goal',
          severity: 'success',
        });
      }
    }
  };

  const withdrawFromGoal = async (goal: SavingsGoalRecord, amount: number) => {
    if (!user) throw new Error('Not signed in');
    await adjustSavingsGoalAmount(user.uid, goal, -Math.abs(amount));
  };

  const removeSavingsGoal = async (id: string) => {
    if (!user) throw new Error('Not signed in');
    await deleteSavingsGoal(user.uid, id);
  };

  const readNotification = async (id: string) => {
    if (!user) throw new Error('Not signed in');
    await markNotificationRead(user.uid, id);
  };

  const readAllNotifications = async () => {
    if (!user) throw new Error('Not signed in');
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    await markAllNotificationsRead(user.uid, unreadIds);
  };

  const removeNotification = async (id: string) => {
    if (!user) throw new Error('Not signed in');
    await deleteNotification(user.uid, id);
  };

  const resetWorkspace = async () => {
    if (!user) throw new Error('Not signed in');
    await resetWorkspaceData(user.uid);
  };

  return (
    <FinanceContext.Provider
      value={{
        loading,
        error,
        currency,
        incomes,
        expenses,
        subscriptions,
        budgets,
        savingsGoals,
        notifications,
        unreadCount,
        currentMonthBudgetSummary,
        addIncome,
        editIncome,
        removeIncome,
        addExpense,
        editExpense,
        removeExpense,
        addSubscription,
        editSubscription,
        changeSubscriptionStatus,
        removeSubscription,
        addBudget,
        editBudget,
        removeBudget,
        addSavingsGoal,
        contributeToGoal,
        withdrawFromGoal,
        removeSavingsGoal,
        readNotification,
        readAllNotifications,
        removeNotification,
        resetWorkspace,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}

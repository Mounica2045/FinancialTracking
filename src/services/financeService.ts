import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  FIELD_LIMITS,
  type BillingCycle,
  type BudgetRecord,
  type CurrencyCode,
  type ExpenseCategory,
  type ExpenseRecord,
  type IncomeCategory,
  type IncomeRecord,
  type NotificationCategory,
  type NotificationRecord,
  type NotificationSeverity,
  type SavingsGoalRecord,
  type SubscriptionCategory,
  type SubscriptionRecord,
  type SubscriptionStatus,
  type ThemePreference,
  type UserProfile,
} from '../types/finance';
import { getCurrentMonthKey, getRecentMonthKeys, roundMoney } from '../utils/finance';

function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function validateAmount(value: number, allowZero = false): number {
  const rounded = roundMoney(Number(value));
  if (!Number.isFinite(rounded)) {
    throw new Error('Please provide a valid numeric amount.');
  }
  if (allowZero ? rounded < 0 : rounded <= 0) {
    throw new Error(allowZero ? 'Amount cannot be negative.' : 'Amount must be greater than zero.');
  }
  if (rounded > FIELD_LIMITS.maxAmount) {
    throw new Error('Amount exceeds maximum supported limit.');
  }
  return rounded;
}

function addDaysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeDateInMonth(ym: string, day: number): string {
  const [y, m] = ym.split('-').map(Number);
  const maxDay = new Date(y, m, 0).getDate();
  const safeDay = Math.min(day, maxDay);
  return `${ym}-${String(safeDay).padStart(2, '0')}`;
}

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      if (!data.seeded) {
        await seedInitialWorkspaceData(user.uid);
        await updateDoc(userRef, {
          seeded: true,
          updatedAt: serverTimestamp(),
        });
      }
      return data;
    }

    const profilePayload = {
      uid: user.uid,
      displayName: clampString(user.displayName || 'Aarav Mehta', FIELD_LIMITS.displayNameMax),
      email: clampString(user.email || 'user@fintrack.in', FIELD_LIMITS.emailMax),
      roleTitle: 'Personal Finance Workspace • India',
      photoUrl: clampString(user.photoURL || '', FIELD_LIMITS.photoUrlMax),
      currency: 'INR' as CurrencyCode,
      theme: 'dark' as ThemePreference,
      notifyBudgetWarnings: true,
      notifyRenewals: true,
      notifyGoals: true,
      seeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    // Must create parent user document FIRST to satisfy Master Gate exists() rule on subcollections
    await setDoc(userRef, profilePayload);
    await seedInitialWorkspaceData(user.uid);
    await updateDoc(userRef, {
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    return { ...profilePayload, seeded: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    email: string;
    roleTitle: string;
    currency: CurrencyCode;
    theme: ThemePreference;
    notifyBudgetWarnings: boolean;
    notifyRenewals: boolean;
    notifyGoals: boolean;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampString(updates.displayName || 'FinTrack User', FIELD_LIMITS.displayNameMax),
      email: clampString(updates.email || 'user@fintrack.in', FIELD_LIMITS.emailMax),
      roleTitle: clampString(updates.roleTitle || '', FIELD_LIMITS.roleTitleMax),
      currency: updates.currency,
      theme: updates.theme,
      notifyBudgetWarnings: Boolean(updates.notifyBudgetWarnings),
      notifyRenewals: Boolean(updates.notifyRenewals),
      notifyGoals: Boolean(updates.notifyGoals),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedInitialWorkspaceData(uid: string): Promise<void> {
  const months = getRecentMonthKeys(6, getCurrentMonthKey());
  const [m0, m1, m2, m3, m4, m5] = months; // m5 = current month, m4 = previous month
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const incomesSeed: Omit<IncomeRecord, 'id'>[] = [
    { userId: uid, source: 'Monthly Salary — Atlassian India', category: 'Salary', amount: 125000, date: makeDateInMonth(m5, 1), account: 'HDFC Bank •• 9104', notes: 'Direct salary deposit', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Nifty 50 Index Mutual Fund', category: 'Dividends', amount: 5000, date: makeDateInMonth(m5, 14), account: 'HDFC Bank •• 9104', notes: 'Quarterly dividend payout', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Stripe Payout — UI Consulting', category: 'Freelance', amount: 18500, date: makeDateInMonth(m5, 26), account: 'ICICI Bank •• 4821', notes: 'Product design sprint', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Monthly Salary — Atlassian India', category: 'Salary', amount: 125000, date: makeDateInMonth(m4, 1), account: 'HDFC Bank •• 9104', notes: 'Direct salary deposit', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Design System Audit — FinPay', category: 'Freelance', amount: 12200, date: makeDateInMonth(m4, 18), account: 'ICICI Bank •• 4821', notes: 'Advisory invoice', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Monthly Salary — Atlassian India', category: 'Salary', amount: 125000, date: makeDateInMonth(m3, 1), account: 'HDFC Bank •• 9104', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Quarterly Equity Dividend', category: 'Dividends', amount: 5000, date: makeDateInMonth(m3, 15), account: 'HDFC Bank •• 9104', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Monthly Salary — Atlassian India', category: 'Salary', amount: 125000, date: makeDateInMonth(m2, 1), account: 'HDFC Bank •• 9104', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Frontend Architecture Review', category: 'Freelance', amount: 10500, date: makeDateInMonth(m2, 20), account: 'ICICI Bank •• 4821', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Monthly Salary — Atlassian India', category: 'Salary', amount: 125000, date: makeDateInMonth(m1, 1), account: 'HDFC Bank •• 9104', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Design Workshop — Bengaluru', category: 'Bonus', amount: 7000, date: makeDateInMonth(m1, 19), account: 'HDFC Bank •• 9104', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Monthly Salary — Atlassian India', category: 'Salary', amount: 125000, date: makeDateInMonth(m0, 1), account: 'HDFC Bank •• 9104', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, source: 'Index Fund Distribution', category: 'Dividends', amount: 3000, date: makeDateInMonth(m0, 12), account: 'HDFC Bank •• 9104', notes: '', createdAt: now, updatedAt: now },
  ];

  const expensesSeed: Omit<ExpenseRecord, 'id'>[] = [
    // Current month (m5) — totals ₹64,320 across categories matching Stitch
    { userId: uid, merchant: 'Swiggy Instamart', category: 'Groceries', amount: 1420, date: makeDateInMonth(m5, 28), paymentMethod: 'UPI • HDFC', notes: 'Weekly essentials', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Third Wave Coffee', category: 'Dining', amount: 485, date: makeDateInMonth(m5, 27), paymentMethod: 'UPI • GPay', notes: 'Coffee & snack', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Adobe Creative Cloud', category: 'Subscriptions', amount: 1916, date: makeDateInMonth(m5, 24), paymentMethod: 'Credit Card • Axis', notes: 'Monthly billing', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Bengaluru Metro & Uber', category: 'Transport', amount: 680, date: makeDateInMonth(m5, 22), paymentMethod: 'UPI • GPay', notes: 'Office commute', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Amazon Electronics & Desk Gear', category: 'Shopping', amount: 2850, date: makeDateInMonth(m5, 21), paymentMethod: 'Credit Card • Axis', notes: 'USB-C hub & cables', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Toit Brewpub Indiranagar', category: 'Dining', amount: 2840, date: makeDateInMonth(m5, 19), paymentMethod: 'Credit Card • Axis', notes: 'Team dinner', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Myntra Apparel & Footwear', category: 'Shopping', amount: 6450, date: makeDateInMonth(m5, 16), paymentMethod: 'Credit Card • Axis', notes: 'Winter jacket & shoes', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'BigBasket Weekly', category: 'Groceries', amount: 3190, date: makeDateInMonth(m5, 15), paymentMethod: 'UPI • HDFC', notes: 'Pantry & produce', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Indiranagar Cafes & Dining', category: 'Dining', amount: 3200, date: makeDateInMonth(m5, 12), paymentMethod: 'UPI • HDFC', notes: 'Weekend brunch', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Shell Fuel & Highway Toll', category: 'Transport', amount: 4420, date: makeDateInMonth(m5, 11), paymentMethod: 'Credit Card • Axis', notes: 'Petrol & FASTag', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'FreshMart Organic Groceries', category: 'Groceries', amount: 4285, date: makeDateInMonth(m5, 10), paymentMethod: 'UPI • HDFC', notes: 'Monthly organic stock', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Apollo Pharmacy & Lab Checkup', category: 'Health', amount: 5153, date: makeDateInMonth(m5, 9), paymentMethod: 'UPI • HDFC', notes: 'Annual preventive checkup', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Streaming & Fitness Subscriptions', category: 'Subscriptions', amount: 2931, date: makeDateInMonth(m5, 8), paymentMethod: 'Credit Card • Axis', notes: 'Monthly digital services', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Apartment Rent — Koramangala', category: 'Housing', amount: 24500, date: makeDateInMonth(m5, 3), paymentMethod: 'NEFT • HDFC', notes: 'Monthly apartment rent', createdAt: now, updatedAt: now },

    // Previous month (m4) — totals ₹67,140
    { userId: uid, merchant: 'Apartment Rent — Koramangala', category: 'Housing', amount: 24500, date: makeDateInMonth(m4, 3), paymentMethod: 'NEFT • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Groceries & Dining Out', category: 'Dining', amount: 16890, date: makeDateInMonth(m4, 16), paymentMethod: 'UPI • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Festival Shopping & Home', category: 'Shopping', amount: 7950, date: makeDateInMonth(m4, 21), paymentMethod: 'Credit Card • Axis', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Commute, Fuel & Flights', category: 'Transport', amount: 11800, date: makeDateInMonth(m4, 14), paymentMethod: 'Credit Card • Axis', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Digital Subscriptions', category: 'Subscriptions', amount: 4780, date: makeDateInMonth(m4, 10), paymentMethod: 'Credit Card • Axis', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Pharmacy & Wellness', category: 'Health', amount: 1220, date: makeDateInMonth(m4, 18), paymentMethod: 'UPI • GPay', notes: '', createdAt: now, updatedAt: now },

    // m3 — totals ₹61,200
    { userId: uid, merchant: 'Apartment Rent — Koramangala', category: 'Housing', amount: 24500, date: makeDateInMonth(m3, 3), paymentMethod: 'NEFT • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Groceries & Restaurants', category: 'Groceries', amount: 15800, date: makeDateInMonth(m3, 15), paymentMethod: 'UPI • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Shopping & Subscriptions', category: 'Shopping', amount: 11400, date: makeDateInMonth(m3, 20), paymentMethod: 'Credit Card • Axis', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Transport & Utilities', category: 'Transport', amount: 9500, date: makeDateInMonth(m3, 12), paymentMethod: 'UPI • GPay', notes: '', createdAt: now, updatedAt: now },

    // m2 — totals ₹74,800
    { userId: uid, merchant: 'Apartment Rent — Koramangala', category: 'Housing', amount: 24500, date: makeDateInMonth(m2, 3), paymentMethod: 'NEFT • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Travel & Commute', category: 'Transport', amount: 19300, date: makeDateInMonth(m2, 18), paymentMethod: 'Credit Card • Axis', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Food & Groceries', category: 'Dining', amount: 17500, date: makeDateInMonth(m2, 14), paymentMethod: 'UPI • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Lifestyle & Tech', category: 'Shopping', amount: 13500, date: makeDateInMonth(m2, 22), paymentMethod: 'Credit Card • Axis', notes: '', createdAt: now, updatedAt: now },

    // m1 — totals ₹68,150
    { userId: uid, merchant: 'Apartment Rent — Koramangala', category: 'Housing', amount: 24500, date: makeDateInMonth(m1, 3), paymentMethod: 'NEFT • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Groceries & Dining', category: 'Groceries', amount: 16650, date: makeDateInMonth(m1, 15), paymentMethod: 'UPI • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Shopping & Bills', category: 'Shopping', amount: 15200, date: makeDateInMonth(m1, 20), paymentMethod: 'Credit Card • Axis', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Transport & Subscriptions', category: 'Transport', amount: 11800, date: makeDateInMonth(m1, 11), paymentMethod: 'UPI • GPay', notes: '', createdAt: now, updatedAt: now },

    // m0 — totals ₹72,400
    { userId: uid, merchant: 'Apartment Rent — Koramangala', category: 'Housing', amount: 24500, date: makeDateInMonth(m0, 3), paymentMethod: 'NEFT • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Food & Dining', category: 'Dining', amount: 18400, date: makeDateInMonth(m0, 14), paymentMethod: 'UPI • HDFC', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Shopping & Utilities', category: 'Shopping', amount: 17100, date: makeDateInMonth(m0, 19), paymentMethod: 'Credit Card • Axis', notes: '', createdAt: now, updatedAt: now },
    { userId: uid, merchant: 'Transport & Health', category: 'Transport', amount: 12400, date: makeDateInMonth(m0, 23), paymentMethod: 'UPI • GPay', notes: '', createdAt: now, updatedAt: now },
  ];

  const subscriptionsSeed: Omit<SubscriptionRecord, 'id'>[] = [
    { userId: uid, name: 'Spotify Duo', category: 'Entertainment', amount: 149, billingCycle: 'MONTHLY', nextRenewalDate: addDaysFromToday(2), paymentMethod: 'HDFC UPI', status: 'ACTIVE', createdAt: now, updatedAt: now },
    { userId: uid, name: 'Netflix', category: 'Entertainment', amount: 649, billingCycle: 'MONTHLY', nextRenewalDate: addDaysFromToday(5), paymentMethod: 'Axis Card', status: 'ACTIVE', createdAt: now, updatedAt: now },
    { userId: uid, name: 'iCloud+ 2TB', category: 'Cloud', amount: 599, billingCycle: 'MONTHLY', nextRenewalDate: addDaysFromToday(19), paymentMethod: 'Axis Card', status: 'ACTIVE', createdAt: now, updatedAt: now },
    { userId: uid, name: 'Adobe CC', category: 'Productivity', amount: 1916, billingCycle: 'MONTHLY', nextRenewalDate: addDaysFromToday(25), paymentMethod: 'Axis Card', status: 'ACTIVE', createdAt: now, updatedAt: now },
    { userId: uid, name: 'Cult.fit Elite', category: 'Fitness', amount: 4602, billingCycle: 'QUARTERLY', nextRenewalDate: addDaysFromToday(44), paymentMethod: 'HDFC UPI', status: 'ACTIVE', createdAt: now, updatedAt: now },
  ];

  const budgetsSeed: Omit<BudgetRecord, 'id'>[] = [
    // Current month (m5) — total limit ₹75,000
    { userId: uid, category: 'Shopping & Lifestyle', month: m5, limitAmount: 8000, alertThreshold: 85, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Food & Dining', month: m5, limitAmount: 17500, alertThreshold: 85, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Housing & Utilities', month: m5, limitAmount: 28000, alertThreshold: 90, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Subscriptions & Media', month: m5, limitAmount: 6000, alertThreshold: 85, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Transport & Fuel', month: m5, limitAmount: 9000, alertThreshold: 85, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Health & Wellness', month: m5, limitAmount: 6500, alertThreshold: 85, createdAt: now, updatedAt: now },

    // Previous month (m4)
    { userId: uid, category: 'Shopping & Lifestyle', month: m4, limitAmount: 8500, alertThreshold: 85, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Food & Dining', month: m4, limitAmount: 17500, alertThreshold: 85, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Housing & Utilities', month: m4, limitAmount: 28000, alertThreshold: 90, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Transport & Fuel', month: m4, limitAmount: 12000, alertThreshold: 85, createdAt: now, updatedAt: now },
    { userId: uid, category: 'Subscriptions & Media', month: m4, limitAmount: 6000, alertThreshold: 85, createdAt: now, updatedAt: now },
  ];

  const goalsSeed: Omit<SavingsGoalRecord, 'id'>[] = [
    { userId: uid, name: 'MacBook Pro M5', targetAmount: 180000, savedAmount: 145000, targetDate: '2027-01-15', icon: 'laptop_mac', status: 'IN_PROGRESS', createdAt: now, updatedAt: now },
    { userId: uid, name: 'Emergency Fund', targetAmount: 300000, savedAmount: 216000, targetDate: '2027-03-31', icon: 'shield', status: 'IN_PROGRESS', createdAt: now, updatedAt: now },
    { userId: uid, name: 'Europe Trip 2027', targetAmount: 250000, savedAmount: 95000, targetDate: '2027-09-15', icon: 'flight_takeoff', status: 'IN_PROGRESS', createdAt: now, updatedAt: now },
    { userId: uid, name: 'Home Downpayment', targetAmount: 1500000, savedAmount: 420000, targetDate: '2028-12-31', icon: 'home', status: 'IN_PROGRESS', createdAt: now, updatedAt: now },
    { userId: uid, name: 'Kindle Scribe', targetAmount: 36000, savedAmount: 36000, targetDate: makeDateInMonth(m5, 18), icon: 'menu_book', status: 'COMPLETED', createdAt: now, updatedAt: now },
  ];

  const notificationsSeed: Omit<NotificationRecord, 'id'>[] = [
    { userId: uid, title: 'Shopping & Lifestyle budget exceeded', message: 'You have spent ₹9,300 against your ₹8,000 monthly limit (116%).', category: 'budget', severity: 'error', read: false, createdAt: now, updatedAt: now },
    { userId: uid, title: 'Spotify Duo renews in 2 days', message: '₹149 renewal reminder via HDFC UPI. Review before billing date.', category: 'renewal', severity: 'warning', read: false, createdAt: now, updatedAt: now },
    { userId: uid, title: 'MacBook Pro M5 goal reached 81%', message: 'Only ₹35,000 remaining to hit your ₹1,80,000 target.', category: 'goal', severity: 'success', read: false, createdAt: now, updatedAt: now },
    { userId: uid, title: 'Food & Dining at 88% of budget', message: '₹2,080 remaining for the rest of the month.', category: 'budget', severity: 'warning', read: false, createdAt: now, updatedAt: now },
  ];

  incomesSeed.forEach((item, idx) => {
    batch.set(doc(db, 'users', uid, 'incomes', `seed_inc_${idx + 1}`), item);
  });
  expensesSeed.forEach((item, idx) => {
    batch.set(doc(db, 'users', uid, 'expenses', `seed_exp_${idx + 1}`), item);
  });
  subscriptionsSeed.forEach((item, idx) => {
    batch.set(doc(db, 'users', uid, 'subscriptions', `seed_sub_${idx + 1}`), item);
  });
  budgetsSeed.forEach((item, idx) => {
    batch.set(doc(db, 'users', uid, 'budgets', `seed_bud_${idx + 1}`), item);
  });
  goalsSeed.forEach((item, idx) => {
    batch.set(doc(db, 'users', uid, 'savingsGoals', `seed_goal_${idx + 1}`), item);
  });
  notificationsSeed.forEach((item, idx) => {
    batch.set(doc(db, 'users', uid, 'notifications', `seed_notif_${idx + 1}`), item);
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/seed`);
  }
}

export async function resetWorkspaceData(uid: string): Promise<void> {
  const subcollections = [
    'incomes',
    'expenses',
    'subscriptions',
    'budgets',
    'savingsGoals',
    'notifications',
  ] as const;

  try {
    for (const sub of subcollections) {
      const colRef = collection(db, 'users', uid, sub);
      const q = query(colRef, where('userId', '==', uid));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await seedInitialWorkspaceData(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/reset`);
  }
}

// Generic user-scoped subcollection listener
export function subscribeUserCollection<T extends { id: string }>(
  uid: string,
  subcollection: 'incomes' | 'expenses' | 'subscriptions' | 'budgets' | 'savingsGoals' | 'notifications',
  onData: (items: T[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/${subcollection}`;
  const q = query(collection(db, 'users', uid, subcollection), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      })) as T[];
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

// INCOME CRUD
export async function createIncome(
  uid: string,
  input: {
    source: string;
    category: IncomeCategory;
    amount: number;
    date: string;
    account: string;
    notes?: string;
  }
): Promise<string> {
  const source = clampString(input.source, FIELD_LIMITS.sourceMax);
  const account = clampString(input.account || 'HDFC Bank •• 9104', FIELD_LIMITS.accountMax);
  const notes = clampString(input.notes || '', FIELD_LIMITS.notesMax);
  const amount = validateAmount(input.amount);
  if (!source) throw new Error('Income source is required.');
  if (!FIELD_LIMITS.isoDateRegex.test(input.date)) throw new Error('Date must be in YYYY-MM-DD format.');

  const id = `inc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/incomes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'incomes', id), {
      userId: uid,
      source,
      category: input.category,
      amount,
      date: input.date,
      account,
      notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateIncome(
  uid: string,
  id: string,
  input: {
    source: string;
    category: IncomeCategory;
    amount: number;
    date: string;
    account: string;
    notes?: string;
  }
): Promise<void> {
  const source = clampString(input.source, FIELD_LIMITS.sourceMax);
  const account = clampString(input.account || 'HDFC Bank •• 9104', FIELD_LIMITS.accountMax);
  const notes = clampString(input.notes || '', FIELD_LIMITS.notesMax);
  const amount = validateAmount(input.amount);
  if (!source) throw new Error('Income source is required.');
  if (!FIELD_LIMITS.isoDateRegex.test(input.date)) throw new Error('Date must be in YYYY-MM-DD format.');

  const path = `users/${uid}/incomes/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'incomes', id), {
      source,
      category: input.category,
      amount,
      date: input.date,
      account,
      notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteIncome(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/incomes/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'incomes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// EXPENSE CRUD
export async function createExpense(
  uid: string,
  input: {
    merchant: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
    paymentMethod: string;
    notes?: string;
  }
): Promise<string> {
  const merchant = clampString(input.merchant, FIELD_LIMITS.merchantMax);
  const paymentMethod = clampString(input.paymentMethod || 'UPI • HDFC', FIELD_LIMITS.paymentMethodMax);
  const notes = clampString(input.notes || '', FIELD_LIMITS.notesMax);
  const amount = validateAmount(input.amount);
  if (!merchant) throw new Error('Merchant or description is required.');
  if (!FIELD_LIMITS.isoDateRegex.test(input.date)) throw new Error('Date must be in YYYY-MM-DD format.');

  const id = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/expenses/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'expenses', id), {
      userId: uid,
      merchant,
      category: input.category,
      amount,
      date: input.date,
      paymentMethod,
      notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpense(
  uid: string,
  id: string,
  input: {
    merchant: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
    paymentMethod: string;
    notes?: string;
  }
): Promise<void> {
  const merchant = clampString(input.merchant, FIELD_LIMITS.merchantMax);
  const paymentMethod = clampString(input.paymentMethod || 'UPI • HDFC', FIELD_LIMITS.paymentMethodMax);
  const notes = clampString(input.notes || '', FIELD_LIMITS.notesMax);
  const amount = validateAmount(input.amount);
  if (!merchant) throw new Error('Merchant or description is required.');
  if (!FIELD_LIMITS.isoDateRegex.test(input.date)) throw new Error('Date must be in YYYY-MM-DD format.');

  const path = `users/${uid}/expenses/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'expenses', id), {
      merchant,
      category: input.category,
      amount,
      date: input.date,
      paymentMethod,
      notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpense(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/expenses/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// SUBSCRIPTION CRUD (No auto-deduction or duplicate expenses)
export async function createSubscription(
  uid: string,
  input: {
    name: string;
    category: SubscriptionCategory;
    amount: number;
    billingCycle: BillingCycle;
    nextRenewalDate: string;
    paymentMethod: string;
  }
): Promise<string> {
  const name = clampString(input.name, FIELD_LIMITS.subscriptionNameMax);
  const paymentMethod = clampString(input.paymentMethod || 'HDFC UPI', FIELD_LIMITS.paymentMethodMax);
  const amount = validateAmount(input.amount);
  if (!name) throw new Error('Service name is required.');
  if (!FIELD_LIMITS.isoDateRegex.test(input.nextRenewalDate)) {
    throw new Error('Renewal date must be in YYYY-MM-DD format.');
  }

  const id = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/subscriptions/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'subscriptions', id), {
      userId: uid,
      name,
      category: input.category,
      amount,
      billingCycle: input.billingCycle,
      nextRenewalDate: input.nextRenewalDate,
      paymentMethod,
      status: 'ACTIVE' as SubscriptionStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubscription(
  uid: string,
  id: string,
  input: {
    name: string;
    category: SubscriptionCategory;
    amount: number;
    billingCycle: BillingCycle;
    nextRenewalDate: string;
    paymentMethod: string;
  }
): Promise<void> {
  const name = clampString(input.name, FIELD_LIMITS.subscriptionNameMax);
  const paymentMethod = clampString(input.paymentMethod || 'HDFC UPI', FIELD_LIMITS.paymentMethodMax);
  const amount = validateAmount(input.amount);
  if (!name) throw new Error('Service name is required.');
  if (!FIELD_LIMITS.isoDateRegex.test(input.nextRenewalDate)) {
    throw new Error('Renewal date must be in YYYY-MM-DD format.');
  }

  const path = `users/${uid}/subscriptions/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'subscriptions', id), {
      name,
      category: input.category,
      amount,
      billingCycle: input.billingCycle,
      nextRenewalDate: input.nextRenewalDate,
      paymentMethod,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSubscriptionStatus(
  uid: string,
  id: string,
  nextStatus: SubscriptionStatus,
  nextRenewalDate: string
): Promise<void> {
  const path = `users/${uid}/subscriptions/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'subscriptions', id), {
      status: nextStatus,
      nextRenewalDate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubscription(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/subscriptions/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'subscriptions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// BUDGET CRUD
export async function createBudget(
  uid: string,
  input: {
    category: string;
    month: string;
    limitAmount: number;
    alertThreshold: number;
  }
): Promise<string> {
  const category = clampString(input.category, FIELD_LIMITS.budgetCategoryMax);
  const limitAmount = validateAmount(input.limitAmount);
  const alertThreshold = Math.min(100, Math.max(50, Math.round(Number(input.alertThreshold) || 85)));
  if (!category) throw new Error('Category name is required.');
  if (!FIELD_LIMITS.monthRegex.test(input.month)) throw new Error('Month must be in YYYY-MM format.');

  const id = `bud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/budgets/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'budgets', id), {
      userId: uid,
      category,
      month: input.month,
      limitAmount,
      alertThreshold,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBudget(
  uid: string,
  id: string,
  input: {
    category: string;
    month: string;
    limitAmount: number;
    alertThreshold: number;
  }
): Promise<void> {
  const category = clampString(input.category, FIELD_LIMITS.budgetCategoryMax);
  const limitAmount = validateAmount(input.limitAmount);
  const alertThreshold = Math.min(100, Math.max(50, Math.round(Number(input.alertThreshold) || 85)));
  if (!category) throw new Error('Category name is required.');
  if (!FIELD_LIMITS.monthRegex.test(input.month)) throw new Error('Month must be in YYYY-MM format.');

  const path = `users/${uid}/budgets/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'budgets', id), {
      category,
      month: input.month,
      limitAmount,
      alertThreshold,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBudget(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/budgets/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'budgets', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// SAVINGS GOALS CRUD (Never double-counted as expenses)
export async function createSavingsGoal(
  uid: string,
  input: {
    name: string;
    targetAmount: number;
    savedAmount: number;
    targetDate: string;
    icon?: string;
  }
): Promise<string> {
  const name = clampString(input.name, FIELD_LIMITS.goalNameMax);
  const targetAmount = validateAmount(input.targetAmount);
  const rawSaved = validateAmount(input.savedAmount || 0, true);
  const savedAmount = Math.min(targetAmount, rawSaved);
  const icon = clampString(input.icon || 'savings', FIELD_LIMITS.iconMax);
  if (!name) throw new Error('Goal name is required.');
  if (!FIELD_LIMITS.isoDateRegex.test(input.targetDate)) {
    throw new Error('Target date must be in YYYY-MM-DD format.');
  }

  const status = savedAmount >= targetAmount ? 'COMPLETED' : 'IN_PROGRESS';
  const id = `goal_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/savingsGoals/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savingsGoals', id), {
      userId: uid,
      name,
      targetAmount,
      savedAmount,
      targetDate: input.targetDate,
      icon,
      status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adjustSavingsGoalAmount(
  uid: string,
  goal: SavingsGoalRecord,
  deltaAmount: number
): Promise<{ nextSaved: number; reachedGoal: boolean }> {
  if (goal.status === 'COMPLETED') {
    throw new Error('This savings goal has already been completed.');
  }
  const nextSaved = roundMoney(Math.max(0, Math.min(goal.targetAmount, goal.savedAmount + deltaAmount)));
  const reachedGoal = nextSaved >= goal.targetAmount;
  const path = `users/${uid}/savingsGoals/${goal.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'savingsGoals', goal.id), {
      savedAmount: nextSaved,
      status: reachedGoal ? 'COMPLETED' : 'IN_PROGRESS',
      updatedAt: serverTimestamp(),
    });
    return { nextSaved, reachedGoal };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavingsGoal(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/savingsGoals/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savingsGoals', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// NOTIFICATIONS CRUD
export async function createNotification(
  uid: string,
  input: {
    title: string;
    message: string;
    category: NotificationCategory;
    severity: NotificationSeverity;
  }
): Promise<string> {
  const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/notifications/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notifications', id), {
      userId: uid,
      title: clampString(input.title, FIELD_LIMITS.notifTitleMax),
      message: clampString(input.message, FIELD_LIMITS.notifMessageMax),
      category: input.category,
      severity: input.severity,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/notifications/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', id), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(uid: string, unreadIds: string[]): Promise<void> {
  if (unreadIds.length === 0) return;
  const path = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    unreadIds.forEach((id) => {
      batch.update(doc(db, 'users', uid, 'notifications', id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/notifications/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notifications', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

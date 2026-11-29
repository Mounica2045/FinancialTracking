import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { AppLayout } from '../layouts/AppLayout';
import { FIELD_LIMITS, type CurrencyCode, type ThemePreference } from '../types/finance';

export function SettingsPage() {
  const { user, profile, saveProfile } = useAuth();
  const { resetWorkspace } = useFinance();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [theme, setTheme] = useState<ThemePreference>('dark');
  const [notifyBudgetWarnings, setNotifyBudgetWarnings] = useState(true);
  const [notifyRenewals, setNotifyRenewals] = useState(true);
  const [notifyGoals, setNotifyGoals] = useState(true);

  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || user?.displayName || '');
      setEmail(profile.email || user?.email || '');
      setRoleTitle(profile.roleTitle || 'Personal Finance Member • India');
      setCurrency(profile.currency || 'INR');
      setTheme(profile.theme || 'dark');
      setNotifyBudgetWarnings(profile.notifyBudgetWarnings ?? true);
      setNotifyRenewals(profile.notifyRenewals ?? true);
      setNotifyGoals(profile.notifyGoals ?? true);
    }
  }, [profile, user]);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = displayName.trim();
    const cleanEmail = email.trim();
    const cleanRole = roleTitle.trim();

    if (!cleanName || cleanName.length > FIELD_LIMITS.displayNameMax) {
      setErrorMsg(`Full Name is required (max ${FIELD_LIMITS.displayNameMax} characters).`);
      return;
    }
    if (!cleanEmail || cleanEmail.length > FIELD_LIMITS.emailMax) {
      setErrorMsg(`Email Address is required (max ${FIELD_LIMITS.emailMax} characters).`);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await saveProfile({
        displayName: cleanName,
        email: cleanEmail,
        roleTitle: cleanRole,
        currency,
        theme,
        notifyBudgetWarnings,
        notifyRenewals,
        notifyGoals,
      });
      setToastMessage('Preferences saved successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    setErrorMsg(null);
    try {
      await resetWorkspace();
      setResetDialogOpen(false);
      setToastMessage('Workspace restored to default FinTrack sample data.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset workspace data.');
    } finally {
      setResetting(false);
    }
  };

  const avatarInitials = (displayName || 'FT')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <AppLayout title="Settings" maxWidthClass="max-w-[960px]">
      {/* Save Toast */}
      {toastMessage && (
        <div className="p-gutter-md rounded-lg bg-success-container/50 border border-success/40 text-on-success-container flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-success" aria-hidden="true">
              check_circle
            </span>
            <span className="font-body text-body-md">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-label-md underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-gutter-md rounded-lg bg-error-container/50 border border-error/40 text-on-error-container flex items-center justify-between gap-3">
          <span className="font-body text-body-md">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-label-md underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="flex flex-col gap-section">
        {/* Profile Section */}
        <section className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
            <div className="flex items-center gap-gutter-md">
              {profile?.photoUrl || user?.photoURL ? (
                <img
                  src={profile?.photoUrl || user?.photoURL || ''}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover border border-outline-variant shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-primary/20 border border-primary/40 text-on-primary-container font-title text-title-lg flex items-center justify-center shrink-0">
                  {avatarInitials}
                </div>
              )}
              <div>
                <h2 className="font-title text-title-lg text-on-surface">
                  {displayName || 'FinTrack Member'}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {roleTitle || 'Personal Finance Member'}
                </p>
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container font-label text-label-lg transition-colors disabled:opacity-60 self-start sm:self-auto"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </header>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-variant">Full Name</span>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-variant">
                Email Address
              </span>
              <input
                type="email"
                required
                maxLength={FIELD_LIMITS.emailMax}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="font-label text-label-md text-on-surface-variant">
                Role &amp; Location
              </span>
              <input
                type="text"
                maxLength={FIELD_LIMITS.roleTitleMax}
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g., Product Designer • Bengaluru, India"
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>
          </div>
        </section>

        {/* Currency & Theme Preferences */}
        <section className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg text-on-surface">Currency &amp; Display</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-variant">
                Default Currency
              </span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                <option value="INR">INR (₹) — Indian Rupee</option>
                <option value="USD">USD ($) — US Dollar</option>
                <option value="EUR">EUR (€) — Euro</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-variant">Theme Mode</span>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemePreference)}
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                <option value="dark">Premium Dark Navy</option>
                <option value="system">System Default</option>
              </select>
            </label>
          </div>
        </section>

        {/* Notification Preferences */}
        <section className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-lg text-on-surface">Notification Preferences</h2>
          <div className="flex flex-col divide-y divide-outline-variant">
            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="font-title text-title-md text-on-surface">Budget Limit Warnings</p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Alert when any category crosses its configured monthly threshold.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifyBudgetWarnings}
                onChange={(e) => setNotifyBudgetWarnings(e.target.checked)}
                className="w-5 h-5 rounded bg-surface-container-low border-outline-variant accent-primary focus:ring-primary"
              />
            </label>
            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="font-title text-title-md text-on-surface">
                  Subscription Renewal Reminders
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Notify 3 days before any recurring payment is due.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifyRenewals}
                onChange={(e) => setNotifyRenewals(e.target.checked)}
                className="w-5 h-5 rounded bg-surface-container-low border-outline-variant accent-primary focus:ring-primary"
              />
            </label>
            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="font-title text-title-md text-on-surface">Savings Goal Milestones</p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Celebrate when a goal reaches 50%, 80%, or 100%.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifyGoals}
                onChange={(e) => setNotifyGoals(e.target.checked)}
                className="w-5 h-5 rounded bg-surface-container-low border-outline-variant accent-primary focus:ring-primary"
              />
            </label>
          </div>
        </section>
      </form>

      {/* Data Management (Isolated Destructive Section) */}
      <section className="bg-surface-container border border-error/30 rounded-lg p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-title text-title-md text-on-error-container">Reset Sample Data</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Clear custom records and restore the default Indian Rupee FinTrack workspace state.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setResetDialogOpen(true)}
          className="px-gutter-md py-2 rounded bg-error-container text-on-error-container border border-error/30 hover:bg-error hover:text-on-error font-label text-label-lg shrink-0 transition-colors"
        >
          Reset Data
        </button>
      </section>

      {/* Confirmation Dialog */}
      {resetDialogOpen && (
        <div
          className="fixed inset-0 z-50 bg-surface-dim/80 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-sm bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 id="reset-dialog-title" className="font-title text-title-lg text-on-surface">
              Reset workspace data?
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              This will replace your current transactions, subscriptions, budgets, and goals with
              the default FinTrack dataset.
            </p>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setResetDialogOpen(false)}
                className="px-gutter-md py-2 rounded text-on-surface-variant hover:bg-surface-container-high font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="px-gutter-md py-2 rounded bg-error text-on-error font-label text-label-lg disabled:opacity-60"
              >
                {resetting ? 'Resetting...' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

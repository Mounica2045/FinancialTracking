import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { user, authReady, signingIn, authError, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');

  if (authReady && user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col lg:flex-row">
      {/* Left Brand Showcase Panel */}
      <div className="lg:w-1/2 bg-surface-container-low border-b lg:border-b-0 lg:border-r border-outline-variant p-gutter-xl flex flex-col justify-between gap-gutter-xl">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-10 h-10 rounded-md bg-primary flex items-center justify-center text-on-primary shrink-0">
            <svg
              className="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 17l6-6 4 4 8-8" />
              <path d="M17 7h4v4" />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="font-title text-title-lg text-on-surface tracking-tight">FinTrack</span>
            <span className="font-label text-label-sm text-on-surface-variant">
              Smart Personal Finance
            </span>
          </div>
        </div>

        <div className="max-w-lg flex flex-col gap-gutter-lg my-auto">
          <h1 className="font-display text-display-lg text-on-surface">
            Master your cashflow, budgets, and savings goals in one place.
          </h1>
          <p className="font-body text-body-lg text-on-surface-variant">
            Track Indian Rupee income streams, daily UPI &amp; card expenses, recurring
            subscriptions, monthly category budgets, and long-term financial milestones with
            real-time analytics.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md pt-2">
            <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
              <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
                account_balance_wallet
              </span>
              <span className="font-title text-title-md text-on-surface mt-1">Cashflow</span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Income vs expense clarity
              </span>
            </div>
            <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
              <span className="material-symbols-outlined text-[20px] text-warning" aria-hidden="true">
                autorenew
              </span>
              <span className="font-title text-title-md text-on-surface mt-1">Subscriptions</span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Renewal reminders &amp; cycles
              </span>
            </div>
            <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
              <span className="material-symbols-outlined text-[20px] text-success" aria-hidden="true">
                savings
              </span>
              <span className="font-title text-title-md text-on-surface mt-1">Goals</span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Track every milestone
              </span>
            </div>
          </div>
        </div>

        <p className="font-body text-body-sm text-on-surface-variant">
          Private per-user financial workspace with isolated data access.
        </p>
      </div>

      {/* Right Authentication Card */}
      <div className="lg:w-1/2 flex items-center justify-center p-gutter-xl">
        <div className="w-full max-w-md bg-surface-container border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
          {/* Login / Register Switcher */}
          <div
            className="grid grid-cols-2 p-1 rounded bg-surface-container-low border border-outline-variant"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => setMode('login')}
              className={`py-2 rounded-sm font-label text-label-lg transition-colors duration-state-change ${
                mode === 'login'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => setMode('register')}
              className={`py-2 rounded-sm font-label text-label-lg transition-colors duration-state-change ${
                mode === 'register'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Create Account
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-headline text-headline-md text-on-surface">
              {mode === 'login' ? 'Welcome back to FinTrack' : 'Create your FinTrack workspace'}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              {mode === 'login'
                ? 'Sign in with your Google account to access your personal financial dashboard.'
                : 'Continue with Google to initialize your private workspace with starter Indian Rupee data.'}
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-3 rounded-md bg-error-container/50 border border-error/40 text-on-error-container font-body text-body-sm flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] text-error shrink-0" aria-hidden="true">
                error
              </span>
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={signingIn || !authReady}
            onClick={() => void signInWithGoogle()}
            className="w-full inline-flex items-center justify-center gap-3 px-gutter-md py-3 rounded bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container font-label text-label-lg transition-colors duration-state-change disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.71 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.15 14.68 3.25 12.17 3.25 7.21 3.25 3.2 7.28 3.2 12.25s4.01 9 8.97 9c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.38z"
              />
            </svg>
            <span>
              {signingIn
                ? 'Connecting...'
                : mode === 'login'
                  ? 'Continue with Google'
                  : 'Sign up with Google'}
            </span>
          </button>

          <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-body-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-success" aria-hidden="true">
                verified_user
              </span>
              <span>Strict per-user financial record isolation</span>
            </div>
            <div className="flex items-center gap-2 text-body-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                cloud_done
              </span>
              <span>Real-time cloud persistence across sessions</span>
            </div>
            <div className="flex items-center gap-2 text-body-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-secondary" aria-hidden="true">
                currency_rupee
              </span>
              <span>Pre-configured for Indian Rupee (₹) with USD &amp; EUR support</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { createContext, useContext, useEffect, useState } from 'react';
import { FirebaseError } from 'firebase/app';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  ensureUserProfile,
  subscribeUserProfile,
  updateUserProfile,
} from '../services/financeService';
import type { CurrencyCode, ThemePreference, UserProfile } from '../types/finance';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  saveProfile: (updates: {
    displayName: string;
    email: string;
    roleTitle: string;
    currency: CurrencyCode;
    theme: ThemePreference;
    notifyBudgetWarnings: boolean;
    notifyRenewals: boolean;
    notifyGoals: boolean;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let profileUnsub: (() => void) | null = null;

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }

      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        await ensureUserProfile({
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName,
          email: firebaseUser.email,
          photoURL: firebaseUser.photoURL,
        });
        profileUnsub = subscribeUserProfile(
          firebaseUser.uid,
          (data) => {
            setProfile(data);
            setAuthReady(true);
          },
          (err) => {
            setAuthError(err.message);
            setAuthReady(true);
          }
        );
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize user profile.');
        setAuthReady(true);
      }
    });

    return () => {
      unsub();
      if (profileUnsub) profileUnsub();
    };
  }, []);

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (err instanceof FirebaseError) {
        if (err.code === 'auth/popup-closed-by-user') return;
        if (err.code === 'auth/unauthorized-domain') {
          setAuthError(
            `Google sign-in is not enabled for ${window.location.hostname}. Ask the site administrator to add this domain to Firebase Authentication's authorized domains.`
          );
          return;
        }
      }
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const saveProfile = async (updates: {
    displayName: string;
    email: string;
    roleTitle: string;
    currency: CurrencyCode;
    theme: ThemePreference;
    notifyBudgetWarnings: boolean;
    notifyRenewals: boolean;
    notifyGoals: boolean;
  }) => {
    if (!user) throw new Error('Not authenticated.');
    await updateUserProfile(user.uid, updates);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        signingIn,
        authError,
        signInWithGoogle,
        logout,
        saveProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

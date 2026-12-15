import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase/config';
import { isPlatformAdminUser } from '../lib/firebase/auth';
import { testConnection } from '../lib/firebase/connection';
import { ensureUserProfile, getUserProfile, getUserRestaurants } from '../services/restaurantService';
import type { Restaurant, UserProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  restaurants: Restaurant[];
  isPlatformAdmin: boolean;
  authReady: boolean;
  loadingData: boolean;
  refreshAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  const loadAccountData = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser || firebaseUser.isAnonymous) {
      setProfile(null);
      setRestaurants([]);
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    try {
      let userProfile = await getUserProfile(firebaseUser.uid);
      if (!userProfile) {
        userProfile = await ensureUserProfile({
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName: firebaseUser.displayName || '',
        });
      }
      setProfile(userProfile);
      const adminFlag = isPlatformAdminUser(firebaseUser);
      const list = await getUserRestaurants(
        firebaseUser.uid,
        userProfile.restaurantIds || [],
        adminFlag,
      );
      setRestaurants(list);
    } catch (err) {
      console.error('Failed loading user profile:', err);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await loadAccountData(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, [loadAccountData]);

  const refreshAccount = useCallback(async () => {
    await loadAccountData(auth.currentUser);
  }, [loadAccountData]);

  const isPlatformAdmin = isPlatformAdminUser(user);

  return (
    <AuthContext.Provider
      value={{ user, profile, restaurants, isPlatformAdmin, authReady, loadingData, refreshAccount }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

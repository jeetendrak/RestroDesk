import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getMemberRole } from '../services/staffService';
import { switchDefaultRestaurant } from '../services/restaurantService';
import type { Restaurant, RestaurantMember, StaffRole } from '../types';
import { useAuth } from './AuthContext';

export interface RolePermissions {
  canViewOverview: boolean;
  canManageOrders: boolean;
  canManageMenu: boolean;
  canManageTables: boolean;
  canAccessKitchen: boolean;
  canAccessWaiter: boolean;
  canAccessBilling: boolean;
  canVerifyPayments: boolean;
  canAccessFinance: boolean;
  canAccessReports: boolean;
  canManageStaff: boolean;
  canManageSettings: boolean;
}

export function getPermissionsForRole(role: StaffRole | null): RolePermissions {
  switch (role) {
    case 'owner':
    case 'admin':
      return {
        canViewOverview: true,
        canManageOrders: true,
        canManageMenu: true,
        canManageTables: true,
        canAccessKitchen: true,
        canAccessWaiter: true,
        canAccessBilling: true,
        canVerifyPayments: true,
        canAccessFinance: true,
        canAccessReports: true,
        canManageStaff: true,
        canManageSettings: true,
      };
    case 'manager':
      return {
        canViewOverview: true,
        canManageOrders: true,
        canManageMenu: true,
        canManageTables: true,
        canAccessKitchen: true,
        canAccessWaiter: true,
        canAccessBilling: true,
        canVerifyPayments: true,
        canAccessFinance: true,
        canAccessReports: true,
        canManageStaff: false,
        canManageSettings: false,
      };
    case 'kitchen':
      return {
        canViewOverview: false,
        canManageOrders: true,
        canManageMenu: false,
        canManageTables: false,
        canAccessKitchen: true,
        canAccessWaiter: false,
        canAccessBilling: false,
        canVerifyPayments: false,
        canAccessFinance: false,
        canAccessReports: false,
        canManageStaff: false,
        canManageSettings: false,
      };
    case 'waiter':
      return {
        canViewOverview: false,
        canManageOrders: true,
        canManageMenu: false,
        canManageTables: true,
        canAccessKitchen: false,
        canAccessWaiter: true,
        canAccessBilling: false,
        canVerifyPayments: false,
        canAccessFinance: false,
        canAccessReports: false,
        canManageStaff: false,
        canManageSettings: false,
      };
    case 'cashier':
      return {
        canViewOverview: true,
        canManageOrders: true,
        canManageMenu: false,
        canManageTables: false,
        canAccessKitchen: false,
        canAccessWaiter: false,
        canAccessBilling: true,
        canVerifyPayments: true,
        canAccessFinance: true,
        canAccessReports: true,
        canManageStaff: false,
        canManageSettings: false,
      };
    default:
      return {
        canViewOverview: false,
        canManageOrders: false,
        canManageMenu: false,
        canManageTables: false,
        canAccessKitchen: false,
        canAccessWaiter: false,
        canAccessBilling: false,
        canVerifyPayments: false,
        canAccessFinance: false,
        canAccessReports: false,
        canManageStaff: false,
        canManageSettings: false,
      };
  }
}

interface RestaurantContextValue {
  activeRestaurant: Restaurant | null;
  membership: RestaurantMember | null;
  role: StaffRole | null;
  permissions: RolePermissions;
  loadingMembership: boolean;
  selectRestaurant: (restaurantId: string) => Promise<void>;
}

const RestaurantContext = createContext<RestaurantContextValue | undefined>(undefined);

export function RestaurantProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, restaurants, isPlatformAdmin } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [membership, setMembership] = useState<RestaurantMember | null>(null);
  const [loadingMembership, setLoadingMembership] = useState(false);

  const activeRestaurant = useMemo(() => {
    if (restaurants.length === 0) return null;
    if (selectedId) {
      const found = restaurants.find((r) => r.id === selectedId);
      if (found) return found;
    }
    if (profile?.defaultRestaurantId) {
      const def = restaurants.find((r) => r.id === profile.defaultRestaurantId);
      if (def) return def;
    }
    return restaurants[0];
  }, [restaurants, selectedId, profile?.defaultRestaurantId]);

  useEffect(() => {
    let cancelled = false;
    async function fetchRole() {
      if (!activeRestaurant || !user || user.isAnonymous) {
        setMembership(null);
        return;
      }
      setLoadingMembership(true);
      try {
        const m = await getMemberRole(activeRestaurant.id, user.uid);
        if (!cancelled) {
          if (isPlatformAdmin) {
            setMembership({
              uid: user.uid,
              email: user.email || '',
              name: m?.name || user.displayName || 'Admin',
              role: 'admin',
              isActive: true,
              createdAt: m?.createdAt || activeRestaurant.createdAt,
            });
          } else if (m) {
            setMembership(m);
          } else if (activeRestaurant.ownerId === user.uid) {
            setMembership({
              uid: user.uid,
              email: user.email || '',
              name: user.displayName || 'Owner',
              role: 'owner',
              isActive: true,
              createdAt: activeRestaurant.createdAt,
            });
          } else {
            setMembership(null);
          }
        }
      } catch {
        if (!cancelled) {
          if (isPlatformAdmin) {
            setMembership({
              uid: user.uid,
              email: user.email || '',
              name: user.displayName || 'Admin',
              role: 'admin',
              isActive: true,
              createdAt: activeRestaurant.createdAt,
            });
          } else {
            setMembership(null);
          }
        }
      } finally {
        if (!cancelled) setLoadingMembership(false);
      }
    }
    void fetchRole();
    return () => {
      cancelled = true;
    };
  }, [activeRestaurant, user, isPlatformAdmin]);

  const selectRestaurant = useCallback(
    async (restaurantId: string) => {
      setSelectedId(restaurantId);
      if (user && !user.isAnonymous) {
        await switchDefaultRestaurant(user.uid, restaurantId);
      }
    },
    [user],
  );

  const role: StaffRole | null = membership?.isActive ? membership.role : null;
  const permissions = useMemo(() => getPermissionsForRole(role), [role]);

  return (
    <RestaurantContext.Provider
      value={{
        activeRestaurant,
        membership,
        role,
        permissions,
        loadingMembership,
        selectRestaurant,
      }}
    >
      {children}
    </RestaurantContext.Provider>
  );
}

export function useRestaurant() {
  const ctx = useContext(RestaurantContext);
  if (!ctx) throw new Error('useRestaurant must be used within RestaurantProvider');
  return ctx;
}

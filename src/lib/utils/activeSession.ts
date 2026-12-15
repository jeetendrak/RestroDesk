export interface ActiveTableSession {
  url: string;
  restaurantId: string;
  restaurantName: string;
  restaurantLogoUrl?: string;
  tableId: string;
  tableNumber: string;
  tableName: string;
  openOrderCount: number;
  openWaiterCount: number;
  updatedAt: string;
}

const ACTIVE_SESSION_KEY = 'restrodesk_active_table_session';
const SKIP_AUTO_RESUME_KEY = 'restrodesk_skip_auto_resume';

export function getGuestOrdersStorageKey(restaurantId: string, tableId: string): string {
  return `restoflow_guest_orders_${restaurantId}_${tableId}`;
}

export function getGuestRequestsStorageKey(restaurantId: string, tableId: string): string {
  return `restoflow_guest_reqs_${restaurantId}_${tableId}`;
}

export function loadActiveTableSession(): ActiveTableSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveTableSession;
    if (!parsed?.url || !parsed?.restaurantId || !parsed?.tableId) return null;
    if (parsed.openOrderCount <= 0 && parsed.openWaiterCount <= 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveTableSession(session: ActiveTableSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage write errors
  }
}

export function clearActiveTableSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function clearCompletedTableHistory(restaurantId: string, tableId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getGuestOrdersStorageKey(restaurantId, tableId));
    window.localStorage.removeItem(getGuestRequestsStorageKey(restaurantId, tableId));
    const current = loadActiveTableSession();
    if (!current || (current.restaurantId === restaurantId && current.tableId === tableId)) {
      window.localStorage.removeItem(ACTIVE_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function markSkipAutoResumeForTab(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SKIP_AUTO_RESUME_KEY, '1');
  } catch {
    // Ignore sessionStorage errors
  }
}

export function shouldSkipAutoResumeForTab(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SKIP_AUTO_RESUME_KEY) === '1';
  } catch {
    return false;
  }
}

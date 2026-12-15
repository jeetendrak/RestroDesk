import { useEffect, useRef } from 'react';
import { formatCurrency } from '../lib/utils/currency';
import type { Order } from '../types';
import type { AlertTone } from './useSoundAlert';

export function useOrderSoundNotifications(params: {
  orders: Order[];
  loading: boolean;
  restaurantId?: string;
  currency?: string;
  enabled?: boolean;
  playBeep: (tone: AlertTone) => void;
  showToast?: (title: string, variant?: 'success' | 'error' | 'info', description?: string) => void;
}) {
  const {
    orders,
    loading,
    restaurantId = '',
    currency = 'INR',
    enabled = true,
    playBeep,
    showToast,
  } = params;

  const initializedRef = useRef(false);
  const prevOrderIdsRef = useRef<Set<string>>(new Set());
  const scopeKeyRef = useRef<string>('');

  const currentScope = `${restaurantId}:${enabled}`;
  if (scopeKeyRef.current !== currentScope) {
    scopeKeyRef.current = currentScope;
    initializedRef.current = false;
    prevOrderIdsRef.current = new Set();
  }

  useEffect(() => {
    if (!enabled || !restaurantId || loading) return;

    const currentIds = new Set(orders.map((o) => o.id));

    if (!initializedRef.current) {
      prevOrderIdsRef.current = currentIds;
      initializedRef.current = true;
      return;
    }

    const prevIds = prevOrderIdsRef.current;
    const newlyReceived = orders.filter((o) => !prevIds.has(o.id) && o.status === 'new');

    if (newlyReceived.length > 0) {
      playBeep('order');
      for (const order of newlyReceived.slice(0, 3)) {
        const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
        showToast?.(
          `New Order #${order.orderNumber} · Table ${order.tableNumber}`,
          'info',
          `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${formatCurrency(order.totalAmount, currency)}`,
        );
      }
    }

    prevOrderIdsRef.current = currentIds;
  }, [orders, loading, restaurantId, currency, enabled, playBeep, showToast]);
}

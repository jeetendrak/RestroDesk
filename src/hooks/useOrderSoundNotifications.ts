import { useEffect, useRef } from 'react';
import { triggerCustomerBackgroundAlert } from '../lib/utils/browserNotifications';
import { formatCurrency } from '../lib/utils/currency';
import type { Order, OrderStatus } from '../types';
import type { AlertTone } from './useSoundAlert';

const CUSTOMER_ORDER_STATUS_LABELS: Partial<Record<OrderStatus, string>> = {
  accepted: 'Order Accepted by Kitchen',
  preparing: 'Your Food is Being Prepared',
  ready: 'Order Ready to Serve!',
  served: 'Order Served to Your Table',
  completed: 'Order Completed',
};

export function useOrderSoundNotifications(params: {
  orders: Order[];
  loading: boolean;
  restaurantId?: string;
  currency?: string;
  enabled?: boolean;
  mode?: 'staff' | 'customer';
  playBeep: (tone: AlertTone) => void;
  showToast?: (title: string, variant?: 'success' | 'error' | 'info', description?: string) => void;
}) {
  const {
    orders,
    loading,
    restaurantId = '',
    currency = 'INR',
    enabled = true,
    mode = 'staff',
    playBeep,
    showToast,
  } = params;

  const initializedRef = useRef(false);
  const prevStatusMapRef = useRef<Map<string, OrderStatus>>(new Map());
  const scopeKeyRef = useRef<string>('');

  const currentScope = `${restaurantId}:${mode}:${enabled}`;
  if (scopeKeyRef.current !== currentScope) {
    scopeKeyRef.current = currentScope;
    initializedRef.current = false;
    prevStatusMapRef.current = new Map();
  }

  useEffect(() => {
    if (!enabled || !restaurantId || loading) return;

    const currentMap = new Map<string, OrderStatus>();
    for (const o of orders) {
      currentMap.set(o.id, o.status);
    }

    if (!initializedRef.current) {
      prevStatusMapRef.current = currentMap;
      initializedRef.current = true;
      return;
    }

    const prevMap = prevStatusMapRef.current;

    if (mode === 'staff') {
      const newlyReceived = orders.filter((o) => !prevMap.has(o.id) && o.status === 'new');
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
    } else {
      for (const order of orders) {
        const prevStatus = prevMap.get(order.id);
        if (prevStatus && prevStatus !== order.status) {
          const headline = CUSTOMER_ORDER_STATUS_LABELS[order.status];
          if (headline) {
            const title = `${headline} · #${order.orderNumber}`;
            const body = `Table ${order.tableNumber} order update.`;
            playBeep(order.status === 'ready' || order.status === 'completed' ? 'completed' : 'accepted');
            showToast?.(title, 'info', body);
            void triggerCustomerBackgroundAlert({
              title,
              body,
              tag: `order-${order.id}-${order.status}`,
            });
          }
        }
      }
    }

    prevStatusMapRef.current = currentMap;
  }, [orders, loading, restaurantId, currency, enabled, mode, playBeep, showToast]);
}

import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import type { Order } from '../types';

export function useRealtimeOrders(params: {
  restaurantId: string | undefined;
  customerUid?: string;
  isFirebaseSignedIn?: boolean;
  guestOrderIds?: string[];
  explicitOrderIds?: string[];
  enabled?: boolean;
  maxLimit?: number;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const {
    restaurantId,
    customerUid,
    isFirebaseSignedIn = true,
    guestOrderIds = [],
    explicitOrderIds,
    enabled = true,
    maxLimit = 100,
  } = params;

  const hasExplicitIds = explicitOrderIds !== undefined;
  const targetIds = hasExplicitIds ? explicitOrderIds : guestOrderIds;
  const targetIdsKey = targetIds.join(',');

  useEffect(() => {
    if (!enabled || !restaurantId) {
      setOrders([]);
      setLoading(false);
      return;
    }

    const path = `restaurants/${restaurantId}/orders`;

    if (hasExplicitIds || (customerUid && !isFirebaseSignedIn)) {
      const ids = targetIds.slice(0, 50);
      if (ids.length === 0) {
        setOrders([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      const map = new Map<string, Order>();
      const unsubs = ids.map((orderId) =>
        onSnapshot(
          doc(db, path, orderId),
          (snap) => {
            if (snap.exists()) {
              map.set(orderId, snap.data() as Order);
            } else {
              map.delete(orderId);
            }
            const sorted = Array.from(map.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            );
            setOrders(sorted);
            setLoading(false);
          },
          (error) => {
            setLoading(false);
            console.warn('Order doc listener warning:', error);
          },
        ),
      );

      return () => {
        unsubs.forEach((u) => u());
      };
    }

    setLoading(true);
    const constraints = customerUid
      ? [
          where('customerUid', '==', customerUid),
          orderBy('createdAt', 'desc'),
          limit(maxLimit),
        ]
      : [
          where('restaurantId', '==', restaurantId),
          orderBy('createdAt', 'desc'),
          limit(maxLimit),
        ];

    const q = query(collection(db, path), ...constraints);

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setOrders(snapshot.docs.map((d) => d.data() as Order));
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [restaurantId, customerUid, isFirebaseSignedIn, hasExplicitIds, targetIdsKey, enabled, maxLimit]);

  return { orders, loading };
}

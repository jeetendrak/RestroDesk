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
import type { ServiceRequest } from '../types';

export function useRealtimeServiceRequests(params: {
  restaurantId: string | undefined;
  customerUid?: string;
  isFirebaseSignedIn?: boolean;
  guestRequestIds?: string[];
  enabled?: boolean;
  maxLimit?: number;
}) {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const {
    restaurantId,
    customerUid,
    isFirebaseSignedIn = true,
    guestRequestIds = [],
    enabled = true,
    maxLimit = 100,
  } = params;

  const guestIdsKey = guestRequestIds.join(',');

  useEffect(() => {
    if (!enabled || !restaurantId) {
      setRequests([]);
      setLoading(false);
      return;
    }

    const path = `restaurants/${restaurantId}/serviceRequests`;

    if (customerUid && !isFirebaseSignedIn) {
      const ids = guestRequestIds.slice(0, 15);
      if (ids.length === 0) {
        setRequests([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      const map = new Map<string, ServiceRequest>();
      const unsubs = ids.map((reqId) =>
        onSnapshot(
          doc(db, path, reqId),
          (snap) => {
            if (snap.exists()) {
              map.set(reqId, snap.data() as ServiceRequest);
            } else {
              map.delete(reqId);
            }
            const sorted = Array.from(map.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            );
            setRequests(sorted);
            setLoading(false);
          },
          (error) => {
            setLoading(false);
            console.warn('Guest service request listener warning:', error);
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
        setRequests(snapshot.docs.map((d) => d.data() as ServiceRequest));
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [restaurantId, customerUid, isFirebaseSignedIn, guestIdsKey, enabled, maxLimit]);

  return { requests, loading };
}

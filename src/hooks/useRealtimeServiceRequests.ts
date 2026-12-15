import { useEffect, useState } from 'react';
import {
  collection,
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
  enabled?: boolean;
  maxLimit?: number;
}) {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const { restaurantId, customerUid, enabled = true, maxLimit = 100 } = params;

  useEffect(() => {
    if (!enabled || !restaurantId) {
      setRequests([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const path = `restaurants/${restaurantId}/serviceRequests`;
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
  }, [restaurantId, customerUid, enabled, maxLimit]);

  return { requests, loading };
}

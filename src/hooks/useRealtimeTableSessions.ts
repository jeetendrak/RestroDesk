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
import type { ConsolidatedBill, TableSession, TableTokenLookup } from '../types';

export function useRealtimeTableSessions(params: {
  restaurantId: string | undefined;
  enabled?: boolean;
  maxLimit?: number;
}) {
  const { restaurantId, enabled = true, maxLimit = 120 } = params;
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!enabled || !restaurantId) {
      setSessions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const path = `restaurants/${restaurantId}/tableSessions`;
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      orderBy('startedAt', 'desc'),
      limit(maxLimit),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setSessions(snapshot.docs.map((d) => d.data() as TableSession));
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [restaurantId, enabled, maxLimit]);

  return { sessions, loading };
}

export function useRealtimeTableToken(params: {
  restaurantId: string | undefined;
  tableToken: string | undefined;
  enabled?: boolean;
}) {
  const { restaurantId, tableToken, enabled = true } = params;
  const [tokenDoc, setTokenDoc] = useState<TableTokenLookup | null>(null);

  useEffect(() => {
    if (!enabled || !restaurantId || !tableToken) {
      setTokenDoc(null);
      return;
    }

    const path = `restaurants/${restaurantId}/tableTokens/${tableToken}`;
    const unsubscribe = onSnapshot(
      doc(db, path),
      (snap) => {
        setTokenDoc(snap.exists() ? (snap.data() as TableTokenLookup) : null);
      },
      (error) => {
        console.warn('Table token listener warning:', error);
      },
    );

    return unsubscribe;
  }, [restaurantId, tableToken, enabled]);

  return tokenDoc;
}

export function useRealtimeSingleSession(params: {
  restaurantId: string | undefined;
  sessionId: string | undefined;
  enabled?: boolean;
}) {
  const { restaurantId, sessionId, enabled = true } = params;
  const [session, setSession] = useState<TableSession | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !restaurantId || !sessionId) {
      setSession(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const path = `restaurants/${restaurantId}/tableSessions/${sessionId}`;
    const unsubscribe = onSnapshot(
      doc(db, path),
      (snap) => {
        setSession(snap.exists() ? (snap.data() as TableSession) : null);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        console.warn('Single session listener warning:', error);
      },
    );

    return unsubscribe;
  }, [restaurantId, sessionId, enabled]);

  return { session, loading };
}

export function useRealtimeSingleBill(params: {
  restaurantId: string | undefined;
  billId: string | undefined;
  enabled?: boolean;
}) {
  const { restaurantId, billId, enabled = true } = params;
  const [bill, setBill] = useState<ConsolidatedBill | null>(null);

  useEffect(() => {
    if (!enabled || !restaurantId || !billId) {
      setBill(null);
      return;
    }

    const path = `restaurants/${restaurantId}/bills/${billId}`;
    const unsubscribe = onSnapshot(
      doc(db, path),
      (snap) => {
        setBill(snap.exists() ? (snap.data() as ConsolidatedBill) : null);
      },
      (error) => {
        console.warn('Single bill listener warning:', error);
      },
    );

    return unsubscribe;
  }, [restaurantId, billId, enabled]);

  return bill;
}

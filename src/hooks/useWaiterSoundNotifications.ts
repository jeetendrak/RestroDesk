import { useEffect, useRef } from 'react';
import { triggerCustomerBackgroundAlert } from '../lib/utils/browserNotifications';
import type { ServiceRequest, ServiceRequestStatus, ServiceRequestType } from '../types';
import type { AlertTone } from './useSoundAlert';

const REQUEST_TYPE_LABELS: Record<ServiceRequestType, string> = {
  call_waiter: 'Call Waiter',
  water: 'Water Request',
  bill: 'Bring the Bill',
  cutlery: 'Extra Cutlery',
  cleaning: 'Table Cleaning',
  other: 'Assistance',
};

export function useWaiterSoundNotifications(params: {
  requests: ServiceRequest[];
  loading: boolean;
  enabled?: boolean;
  mode: 'staff' | 'customer';
  playBeep: (tone: AlertTone) => void;
  showToast?: (title: string, variant?: 'success' | 'error' | 'info', description?: string) => void;
}) {
  const { requests, loading, enabled = true, mode, playBeep, showToast } = params;
  const initializedRef = useRef(false);
  const prevStatusMapRef = useRef<Map<string, ServiceRequestStatus>>(new Map());
  const scopeKeyRef = useRef<string>('');

  // Reset snapshot tracking when mode changes
  useEffect(() => {
    if (scopeKeyRef.current !== mode) {
      scopeKeyRef.current = mode;
      initializedRef.current = false;
      prevStatusMapRef.current = new Map();
    }
  }, [mode]);

  useEffect(() => {
    if (!enabled || loading) return;

    const currentMap = new Map<string, ServiceRequestStatus>();
    for (const r of requests) {
      currentMap.set(r.id, r.status);
    }

    if (!initializedRef.current) {
      prevStatusMapRef.current = currentMap;
      initializedRef.current = true;
      return;
    }

    const prevMap = prevStatusMapRef.current;

    for (const req of requests) {
      const prevStatus = prevMap.get(req.id);
      const label = REQUEST_TYPE_LABELS[req.type] || 'Waiter Request';

      if (mode === 'staff') {
        if (!prevStatus && req.status === 'pending') {
          playBeep('incoming');
          showToast?.(
            `New ${label} · Table ${req.tableNumber}`,
            'info',
            req.message || 'Tap Waiter Requests to accept and respond.',
          );
        } else if (prevStatus && prevStatus !== req.status) {
          if (req.status === 'accepted') {
            playBeep('accepted');
            showToast?.(`Table ${req.tableNumber} request accepted`, 'success');
          } else if (req.status === 'completed') {
            playBeep('completed');
            showToast?.(`Table ${req.tableNumber} request completed`, 'success');
          }
        }
      } else {
        // Customer mode: alert with sound, toast, and OS/background notification on every waiter update
        if (prevStatus && prevStatus !== req.status) {
          if (req.status === 'accepted') {
            const title = `Waiter accepted your ${label.toLowerCase()}`;
            const body = `${req.handledByName || 'A team member'} is on the way to Table ${req.tableNumber}.`;
            playBeep('accepted');
            showToast?.(title, 'success', body);
            void triggerCustomerBackgroundAlert({
              title,
              body,
              tag: `waiter-req-${req.id}-accepted`,
            });
          } else if (req.status === 'in_progress') {
            const title = `${label} in progress · Table ${req.tableNumber}`;
            const body = `${req.handledByName || 'Your waiter'} is attending to your request.`;
            playBeep('accepted');
            showToast?.(title, 'info', body);
            void triggerCustomerBackgroundAlert({
              title,
              body,
              tag: `waiter-req-${req.id}-progress`,
            });
          } else if (req.status === 'completed') {
            const title = `Waiter request completed · Table ${req.tableNumber}`;
            const body = `Your ${label.toLowerCase()} for Table ${req.tableNumber} has been completed.`;
            playBeep('completed');
            showToast?.(title, 'success', body);
            void triggerCustomerBackgroundAlert({
              title,
              body,
              tag: `waiter-req-${req.id}-completed`,
            });
          } else if (req.status === 'cancelled') {
            const title = `${label} update · Table ${req.tableNumber}`;
            const body = `Your ${label.toLowerCase()} request was closed.`;
            showToast?.(title, 'info', body);
            void triggerCustomerBackgroundAlert({
              title,
              body,
              tag: `waiter-req-${req.id}-cancelled`,
            });
          }
        }
      }
    }

    prevStatusMapRef.current = currentMap;
  }, [requests, loading, enabled, mode, playBeep, showToast]);
}

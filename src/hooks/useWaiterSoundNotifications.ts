import { useEffect, useRef } from 'react';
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
        // Customer mode: alert when waiter accepts or completes a request
        if (prevStatus && prevStatus !== req.status) {
          if (req.status === 'accepted') {
            playBeep('accepted');
            showToast?.(
              'Waiter accepted your request',
              'success',
              `${req.handledByName || 'A team member'} is on the way to Table ${req.tableNumber}.`,
            );
          } else if (req.status === 'completed') {
            playBeep('completed');
            showToast?.(
              'Waiter request completed',
              'success',
              `Your ${label.toLowerCase()} for Table ${req.tableNumber} is complete.`,
            );
          }
        }
      }
    }

    prevStatusMapRef.current = currentMap;
  }, [requests, loading, enabled, mode, playBeep, showToast]);
}

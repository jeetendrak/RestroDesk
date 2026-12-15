import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCircle2, Clock, Utensils, Volume2, VolumeX } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { FoodTypeBadge } from '../../components/common/FoodTypeBadge';
import { RestaurantLogo } from '../../components/common/RestaurantLogo';
import { Button, Card, EmptyState, SkeletonRows, StatusText } from '../../components/common/UiPrimitives';
import { useAuth } from '../../contexts/AuthContext';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { useRealtimeServiceRequests } from '../../hooks/useRealtimeServiceRequests';
import { useSoundAlert } from '../../hooks/useSoundAlert';
import { useWaiterSoundNotifications } from '../../hooks/useWaiterSoundNotifications';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { formatTimeOnly, getMinutesElapsed } from '../../lib/utils/timezone';
import { updateOrderStatus } from '../../services/orderService';
import { updateServiceRequestStatus } from '../../services/serviceRequestService';
import type { ServiceRequest, ServiceRequestStatus, ServiceRequestType } from '../../types';

const REQUEST_LABELS: Record<ServiceRequestType, string> = {
  call_waiter: 'Call Waiter',
  water: 'Request Water',
  bill: 'Bring the Bill',
  cutlery: 'Extra Cutlery',
  cleaning: 'Table Cleaning',
  other: 'Assistance',
};

export function WaiterRequestsPage({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();

  const { soundEnabled, toggleSound, unlockAudio, playBeep } = useSoundAlert(true);

  const { requests, loading } = useRealtimeServiceRequests({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 100,
  });

  useWaiterSoundNotifications({
    requests,
    loading,
    enabled: Boolean(activeRestaurant?.id && standalone),
    mode: 'staff',
    playBeep,
    showToast,
  });

  const { orders } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 80,
  });

  const readyToServeOrders = useMemo(
    () => orders.filter((o) => o.status === 'ready'),
    [orders],
  );

  const handleRequestAction = async (req: ServiceRequest, nextStatus: ServiceRequestStatus) => {
    if (!activeRestaurant || !user) return;
    unlockAudio();
    try {
      await updateServiceRequestStatus(
        activeRestaurant.id,
        req.id,
        nextStatus,
        user.uid,
        user.displayName || user.email || 'Staff',
      );
      if (nextStatus !== 'accepted' && nextStatus !== 'completed') {
        showToast(`Table ${req.tableNumber} request -> ${nextStatus}`, 'success');
      }
    } catch (err) {
      showToast('Failed to update request', 'error', formatReadableFirebaseError(err));
    }
  };

  const handleServeOrder = async (orderId: string, orderNum: string, sessionId?: string) => {
    if (!activeRestaurant) return;
    try {
      await updateOrderStatus(activeRestaurant.id, orderId, 'served', sessionId);
      showToast(`Order #${orderNum} marked served`, 'success');
    } catch (err) {
      showToast('Update failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const openRequests = requests.filter(
    (r) => r.status !== 'completed' && r.status !== 'cancelled',
  );
  const recentClosed = requests
    .filter((r) => r.status === 'completed' || r.status === 'cancelled')
    .slice(0, 10);

  const body = (
    <div className="space-y-6">
      {/* Ready Orders Pickup Bar */}
      {readyToServeOrders.length > 0 && (
        <Card className="border-emerald-200 bg-emerald-50/60 p-5">
          <div className="flex items-center gap-2 text-emerald-900">
            <Utensils className="h-4 w-4" />
            <h2 className="font-display text-base font-semibold">
              Dishes Ready at Kitchen Pass ({readyToServeOrders.length})
            </h2>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {readyToServeOrders.map((o) => (
              <div
                key={o.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-white p-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-stone-900">
                      Table {o.tableNumber} · <span className="font-mono">#{o.orderNumber}</span>
                    </p>
                    <Button size="sm" onClick={() => void handleServeOrder(o.id, o.orderNumber, o.sessionId)}>
                      Mark Served
                    </Button>
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {o.items.reduce((s, i) => s + i.quantity, 0)} items ready
                    {o.sessionCode ? ` · ${o.sessionCode}` : ''}
                  </p>
                  <div className="mt-2 space-y-1">
                    {o.items.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 text-xs text-stone-700">
                        <FoodTypeBadge foodType={item.foodType} size="sm" />
                        <span className="truncate">
                          {item.quantity}x {item.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Active Waiter Calls */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-stone-900">
            Active Service Calls ({openRequests.length})
          </h2>
          {!standalone && (
            <Link to="/waiter">
              <Button variant="outline" size="sm">
                Dedicated Waiter View
              </Button>
            </Link>
          )}
        </div>

        {loading ? (
          <SkeletonRows count={4} />
        ) : openRequests.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="No pending waiter requests"
            description="When diners tap Call a Waiter, Water, Cutlery, or Bill on their phone, alerts appear here in real time."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {openRequests.map((req) => (
              <Card key={req.id} className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs text-stone-500">
                        Table {req.tableNumber} · {formatTimeOnly(req.createdAt, activeRestaurant?.timezone)}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-semibold text-stone-900">
                        {REQUEST_LABELS[req.type]}
                      </h3>
                    </div>
                    <StatusText status={req.status} />
                  </div>

                  {req.message && (
                    <p className="mt-2 rounded-xl bg-[#FAF7F0] p-3 text-xs text-stone-700">
                      “{req.message}”
                    </p>
                  )}

                  <p className="mt-3 inline-flex items-center gap-1 font-mono text-xs text-stone-500">
                    <Clock className="h-3.5 w-3.5" />
                    {getMinutesElapsed(req.createdAt)}m elapsed
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-stone-100 flex items-center gap-2">
                  {req.status === 'pending' && (
                    <Button
                      size="sm"
                      variant="primary"
                      className="flex-1"
                      onClick={() => void handleRequestAction(req, 'accepted')}
                    >
                      Accept
                    </Button>
                  )}
                  {req.status === 'accepted' && (
                    <Button
                      size="sm"
                      variant="gold"
                      className="flex-1"
                      onClick={() => void handleRequestAction(req, 'in_progress')}
                    >
                      In Progress
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => void handleRequestAction(req, 'completed')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Complete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Recently Completed */}
      {recentClosed.length > 0 && (
        <Card className="p-5">
          <h3 className="font-display text-sm font-semibold text-stone-800 mb-3">
            Recently Completed Requests
          </h3>
          <div className="divide-y divide-stone-100 text-xs">
            {recentClosed.map((req) => (
              <div key={req.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-semibold text-stone-900">Table {req.tableNumber}</span>
                  <span className="mx-2 text-stone-300">·</span>
                  <span className="text-stone-700">{REQUEST_LABELS[req.type]}</span>
                </div>
                <div className="flex items-center gap-3 text-stone-500">
                  <span>{req.handledByName || 'Staff'}</span>
                  <StatusText status={req.status} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );

  if (standalone) {
    return (
      <div className="min-h-screen bg-[#F8F8F6] p-5 sm:p-7">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <RestaurantLogo
                logoUrl={activeRestaurant?.logoUrl}
                name={activeRestaurant?.name}
                size="md"
              />
              <div>
                <p className="text-xs font-medium text-stone-500">{activeRestaurant?.name}</p>
                <h1 className="font-display text-2xl font-semibold text-stone-900">
                  Waiter Service Console
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant={soundEnabled ? 'gold' : 'outline'} size="sm" onClick={toggleSound}>
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                {soundEnabled ? 'Alerts On' : 'Muted'}
              </Button>
              <Link to="/dashboard">
                <Button variant="outline" size="sm">
                  Back to Admin
                </Button>
              </Link>
            </div>
          </div>
          {body}
        </div>
      </div>
    );
  }

  return <DashboardLayout title="Waiter Requests">{body}</DashboardLayout>;
}

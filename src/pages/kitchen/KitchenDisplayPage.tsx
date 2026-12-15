import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChefHat, Clock, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { RestaurantLogo } from '../../components/common/RestaurantLogo';
import { Button, Card, EmptyState, SkeletonRows } from '../../components/common/UiPrimitives';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { useOrderSoundNotifications } from '../../hooks/useOrderSoundNotifications';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { useSoundAlert } from '../../hooks/useSoundAlert';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { formatTimeOnly, getMinutesElapsed } from '../../lib/utils/timezone';
import { listCategories } from '../../services/menuService';
import { updateOrderStatus } from '../../services/orderService';
import type { MenuCategory, Order, OrderStatus } from '../../types';

export function KitchenDisplayPage({ standalone = false }: { standalone?: boolean }) {
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const { soundEnabled, toggleSound, playBeep } = useSoundAlert(true);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [, setTick] = useState(0);

  const { orders, loading } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 120,
  });

  useEffect(() => {
    if (!activeRestaurant?.id) return;
    void listCategories(activeRestaurant.id).then(setCategories).catch(() => {});
  }, [activeRestaurant?.id]);

  // Refresh elapsed minute counters every 30s without touching Firestore
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const kitchenOrders = useMemo(() => {
    return orders
      .filter((o) => ['new', 'accepted', 'preparing', 'ready'].includes(o.status))
      .filter((o) => {
        if (categoryFilter === 'all') return true;
        return o.items.some((i) => i.categoryId === categoryFilter);
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [orders, categoryFilter]);

  useOrderSoundNotifications({
    orders,
    loading,
    restaurantId: activeRestaurant?.id,
    currency: activeRestaurant?.currency || 'INR',
    enabled: standalone && Boolean(activeRestaurant?.id),
    playBeep,
    showToast,
  });

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen may be restricted in nested iframes
    }
  };

  const advanceOrder = async (order: Order, nextStatus: OrderStatus) => {
    if (!activeRestaurant) return;
    try {
      await updateOrderStatus(activeRestaurant.id, order.id, nextStatus);
      showToast(`#${order.orderNumber} -> ${nextStatus}`, 'success');
    } catch (err) {
      showToast('Update failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const content = (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'border-[#131D18] bg-[#131D18] text-white'
                : 'border-stone-200 bg-white text-stone-700'
            }`}
          >
            All Tickets ({kitchenOrders.length})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                categoryFilter === c.id
                  ? 'border-[#131D18] bg-[#131D18] text-white'
                  : 'border-stone-200 bg-white text-stone-700'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant={soundEnabled ? 'gold' : 'outline'} size="sm" onClick={toggleSound}>
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {soundEnabled ? 'Sound On' : 'Enable Sound'}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleToggleFullscreen()}>
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </Button>
          {!standalone && (
            <Link to="/kitchen">
              <Button type="button" variant="secondary" size="sm">
                Dedicated KDS View
              </Button>
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <SkeletonRows count={4} />
      ) : kitchenOrders.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="h-6 w-6" />}
          title="Kitchen queue is clear"
          description="Incoming table orders appear instantly with prep times, modifiers, and priority age indicators."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {kitchenOrders.map((order) => {
            const elapsed = getMinutesElapsed(order.createdAt);
            const isPriority = elapsed >= order.estimatedPrepMins;
            const statusHeader =
              order.status === 'new'
                ? 'bg-amber-50 border-amber-200'
                : order.status === 'accepted'
                  ? 'bg-sky-50 border-sky-200'
                  : order.status === 'preparing'
                    ? 'bg-orange-50 border-orange-200'
                    : 'bg-emerald-50 border-emerald-200';

            return (
              <Card key={order.id} className="overflow-hidden flex flex-col">
                <div className={`border-b px-4 py-3 flex items-center justify-between ${statusHeader}`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-stone-900">
                        #{order.orderNumber}
                      </span>
                      <span className="text-xs font-semibold text-stone-700">
                        · Table {order.tableNumber}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600">
                      {formatTimeOnly(order.createdAt, activeRestaurant?.timezone)} · Est {order.estimatedPrepMins}m
                    </p>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums ${
                        isPriority ? 'text-red-700' : 'text-stone-700'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {elapsed}m
                    </span>
                    {isPriority && (
                      <p className="text-[10px] font-bold uppercase text-red-700">Priority</p>
                    )}
                  </div>
                </div>

                <div className="flex-1 p-4 space-y-2.5">
                  {order.items
                    .filter((i) => categoryFilter === 'all' || i.categoryId === categoryFilter)
                    .map((item, idx) => (
                      <div key={idx} className="border-b border-stone-100 pb-2 last:border-none last:pb-0">
                        <div className="flex items-start justify-between gap-2 text-sm">
                          <span className="font-semibold text-stone-900">
                            {item.quantity}x {item.name}
                          </span>
                          <span
                            className={`mt-1 h-2.5 w-2.5 rounded-xs border shrink-0 ${
                              item.isVeg ? 'border-emerald-700 bg-emerald-600' : 'border-red-700 bg-red-600'
                            }`}
                          />
                        </div>
                        {item.selectedVariant && (
                          <p className="text-xs text-stone-600">Variant: {item.selectedVariant.name}</p>
                        )}
                        {item.selectedAddons.length > 0 && (
                          <p className="text-xs text-stone-600">
                            Add-ons: {item.selectedAddons.map((a) => a.name).join(', ')}
                          </p>
                        )}
                        {item.specialInstructions && (
                          <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">
                            Note: {item.specialInstructions}
                          </p>
                        )}
                      </div>
                    ))}

                  {order.notes && (
                    <div className="rounded-xl bg-stone-100 p-2.5 text-xs text-stone-800">
                      <strong>Order Request:</strong> {order.notes}
                    </div>
                  )}
                </div>

                <div className="border-t border-stone-100 p-3 bg-stone-50 flex gap-2">
                  {order.status === 'new' && (
                    <Button
                      className="w-full"
                      variant="primary"
                      onClick={() => void advanceOrder(order, 'accepted')}
                    >
                      Accept Ticket
                    </Button>
                  )}
                  {order.status === 'accepted' && (
                    <Button
                      className="w-full"
                      variant="gold"
                      onClick={() => void advanceOrder(order, 'preparing')}
                    >
                      Start Preparing
                    </Button>
                  )}
                  {order.status === 'preparing' && (
                    <Button
                      className="w-full"
                      variant="primary"
                      onClick={() => void advanceOrder(order, 'ready')}
                    >
                      Mark Ready for Pickup
                    </Button>
                  )}
                  {order.status === 'ready' && (
                    <Button
                      className="w-full"
                      variant="outline"
                      onClick={() => void advanceOrder(order, 'served')}
                    >
                      Mark Served
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );

  if (standalone) {
    return (
      <div className="min-h-screen bg-[#F8F8F6] p-5 sm:p-7">
        <div className="mx-auto max-w-[1440px]">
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
                  Kitchen Display System
                </h1>
              </div>
            </div>
            <Link to="/dashboard">
              <Button variant="outline" size="sm">
                Back to Admin
              </Button>
            </Link>
          </div>
          {content}
        </div>
      </div>
    );
  }

  return <DashboardLayout title="Kitchen Display">{content}</DashboardLayout>;
}

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileDown,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { QrCodeDisplay } from '../../components/common/QrCodeDisplay';
import { RestaurantLogo } from '../../components/common/RestaurantLogo';
import { Button, DishImage, Modal, StatusText } from '../../components/common/UiPrimitives';
import { useCart } from '../../contexts/CartContext';
import { useToast } from '../../contexts/ToastContext';
import { useOrderSoundNotifications } from '../../hooks/useOrderSoundNotifications';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { useRealtimeServiceRequests } from '../../hooks/useRealtimeServiceRequests';
import { useSoundAlert } from '../../hooks/useSoundAlert';
import { useWaiterSoundNotifications } from '../../hooks/useWaiterSoundNotifications';
import { ensureAnonymousCustomerSession } from '../../lib/firebase/auth';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import {
  clearCompletedTableHistory,
  getGuestOrdersStorageKey,
  getGuestRequestsStorageKey,
  saveActiveTableSession,
} from '../../lib/utils/activeSession';
import {
  getNotificationPermission,
  registerNotificationServiceWorker,
  requestBrowserNotificationPermission,
  stopTabTitleAlert,
  type NotificationPermissionState,
} from '../../lib/utils/browserNotifications';
import { calculateBillBreakdown, formatCurrency, roundMoney } from '../../lib/utils/currency';
import { downloadOrderInvoicePdf } from '../../lib/utils/pdf';
import { formatTimeOnly } from '../../lib/utils/timezone';
import { buildUpiUri } from '../../lib/utils/upi';
import { submitCustomerUpiReference } from '../../services/billingService';
import { listCategories, listMenuItems } from '../../services/menuService';
import { placeCustomerOrder } from '../../services/orderService';
import { getRestaurantBySlug } from '../../services/restaurantService';
import { createServiceRequest } from '../../services/serviceRequestService';
import { validateTableToken } from '../../services/tableService';
import type {
  MenuAddon,
  MenuCategory,
  MenuItem,
  MenuVariant,
  Order,
  Restaurant,
  ServiceRequestType,
  TableTokenLookup,
} from '../../types';

export function CustomerMenuPage() {
  const { slug, tableCode } = useParams<{ slug: string; tableCode: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const { showToast } = useToast();
  const {
    items: cartItems,
    itemCount,
    subtotal: cartSubtotal,
    initScope,
    addToCart,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [table, setTable] = useState<TableTokenLookup | null>(null);
  const [customerUid, setCustomerUid] = useState<string>('');
  const [isFirebaseSignedIn, setIsFirebaseSignedIn] = useState<boolean>(false);
  const [guestOrderIds, setGuestOrderIds] = useState<string[]>([]);
  const [guestRequestIds, setGuestRequestIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState('');

  // Navigation & filter states
  const [activeTab, setActiveTab] = useState<'menu' | 'orders'>('menu');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [vegOnly, setVegOnly] = useState(false);

  // Dish customization modal
  const [activeDish, setActiveDish] = useState<MenuItem | null>(null);
  const [dishQty, setDishQty] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<MenuVariant | undefined>(undefined);
  const [selectedAddons, setSelectedAddons] = useState<MenuAddon[]>([]);
  const [dishNote, setDishNote] = useState('');

  // Cart drawer & checkout
  const [cartOpen, setCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  // Waiter call modal
  const [waiterOpen, setWaiterOpen] = useState(false);
  const [waiterMessage, setWaiterMessage] = useState('');
  const [sendingWaiter, setSendingWaiter] = useState(false);

  // UPI payment modal
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [tipPercent, setTipPercent] = useState<number>(0);
  const [utrInput, setUtrInput] = useState('');
  const [submittingUpi, setSubmittingUpi] = useState(false);

  // Background browser notification permission
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission(),
  );

  useEffect(() => {
    void registerNotificationServiceWorker();
    const onVisChange = () => {
      if (!document.hidden) {
        stopTabTitleAlert();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      stopTabTitleAlert();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!slug || !tableCode || !token) {
        setAccessError('Missing table QR token. Please scan the QR code on your table.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setAccessError('');
      try {
        const guest = await ensureAnonymousCustomerSession();
        const rest = await getRestaurantBySlug(slug);
        if (!rest || !rest.isActive) {
          throw new Error('Restaurant not found or currently offline.');
        }
        const tbl = await validateTableToken(rest.id, token);
        if (!tbl || tbl.tableCode !== tableCode || !tbl.isActive) {
          throw new Error('This table QR code is invalid or has been deactivated by staff.');
        }

        const [cats, dishes] = await Promise.all([
          listCategories(rest.id),
          listMenuItems(rest.id),
        ]);

        if (!active) return;
        setCustomerUid(guest.uid);
        setIsFirebaseSignedIn(guest.isFirebaseSignedIn);
        if (!guest.isFirebaseSignedIn) {
          try {
            const storedOrders = localStorage.getItem(getGuestOrdersStorageKey(rest.id, tbl.tableId));
            const storedReqs = localStorage.getItem(getGuestRequestsStorageKey(rest.id, tbl.tableId));
            setGuestOrderIds(storedOrders ? (JSON.parse(storedOrders) as string[]) : []);
            setGuestRequestIds(storedReqs ? (JSON.parse(storedReqs) as string[]) : []);
          } catch {
            setGuestOrderIds([]);
            setGuestRequestIds([]);
          }
        }
        setRestaurant(rest);
        setTable(tbl);
        setCategories(cats.filter((c) => c.isActive));
        setMenuItems(dishes);
        initScope(rest.id, tbl.tableId);
      } catch (err) {
        if (active) {
          setAccessError(formatReadableFirebaseError(err));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [slug, tableCode, token, initScope]);

  const { soundEnabled, toggleSound, unlockAudio, playBeep } = useSoundAlert(true);

  const { orders, loading: ordersLoading } = useRealtimeOrders({
    restaurantId: restaurant?.id,
    customerUid,
    isFirebaseSignedIn,
    guestOrderIds,
    enabled: Boolean(restaurant?.id && customerUid),
    maxLimit: 25,
  });

  const { requests: serviceRequests, loading: requestsLoading } = useRealtimeServiceRequests({
    restaurantId: restaurant?.id,
    customerUid,
    isFirebaseSignedIn,
    guestRequestIds,
    enabled: Boolean(restaurant?.id && customerUid),
    maxLimit: 15,
  });

  useOrderSoundNotifications({
    orders,
    loading: ordersLoading,
    restaurantId: restaurant?.id,
    currency: restaurant?.currency || 'INR',
    enabled: Boolean(restaurant?.id && customerUid),
    mode: 'customer',
    playBeep,
    showToast,
  });

  useWaiterSoundNotifications({
    requests: serviceRequests,
    loading: requestsLoading,
    enabled: Boolean(restaurant?.id && customerUid),
    mode: 'customer',
    playBeep,
    showToast,
  });

  const activeCategoryIds = useMemo(
    () => new Set(categories.map((c) => c.id)),
    [categories],
  );

  const openOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          (o.status !== 'completed' && o.status !== 'cancelled') ||
          (o.status !== 'cancelled' && o.paymentStatus !== 'paid'),
      ),
    [orders],
  );

  const openServiceRequests = useMemo(
    () => serviceRequests.filter((r) => r.status !== 'completed' && r.status !== 'cancelled'),
    [serviceRequests],
  );

  // Set page title & persist active table history until all orders & waiter requests finish
  useEffect(() => {
    if (!restaurant || !table) return;
    if (!document.hidden) {
      document.title = `${restaurant.name} · Table ${table.tableNumber}`;
    }
  }, [restaurant, table]);

  useEffect(() => {
    if (loading || ordersLoading || requestsLoading || !restaurant || !table) return;
    if (openOrders.length > 0 || openServiceRequests.length > 0) {
      saveActiveTableSession({
        url: `${window.location.pathname}${window.location.search}`,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        restaurantLogoUrl: restaurant.logoUrl || '',
        tableId: table.tableId,
        tableNumber: table.tableNumber,
        tableName: table.tableName,
        openOrderCount: openOrders.length,
        openWaiterCount: openServiceRequests.length,
        updatedAt: new Date().toISOString(),
      });
    } else {
      clearCompletedTableHistory(restaurant.id, table.tableId);
    }
  }, [loading, ordersLoading, requestsLoading, restaurant, table, openOrders.length, openServiceRequests.length]);

  const SERVICE_TYPE_LABELS: Record<ServiceRequestType, string> = {
    call_waiter: 'Call Waiter',
    water: 'Water, Please',
    bill: 'Bring the Bill',
    cutlery: 'Extra Cutlery',
    cleaning: 'Clean Table',
    other: 'Other Assistance',
  };

  const filteredDishes = useMemo(() => {
    return menuItems.filter((item) => {
      if (!activeCategoryIds.has(item.categoryId)) return false;
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (vegOnly && !item.isVeg) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuItems, activeCategoryIds, selectedCategory, vegOnly, search]);

  const billBreakdown = useMemo(() => {
    if (!restaurant) {
      return { subtotal: 0, discountAmount: 0, gstAmount: 0, serviceChargeAmount: 0, totalAmount: 0 };
    }
    return calculateBillBreakdown({
      subtotal: cartSubtotal,
      gstEnabled: restaurant.gstEnabled,
      gstRate: restaurant.gstRate,
      serviceChargeEnabled: restaurant.serviceChargeEnabled,
      serviceChargeRate: restaurant.serviceChargeRate,
    });
  }, [cartSubtotal, restaurant]);

  const openDishModal = (dish: MenuItem) => {
    setActiveDish(dish);
    setDishQty(1);
    setSelectedVariant(dish.variants?.[0]);
    setSelectedAddons([]);
    setDishNote('');
  };

  const handleConfirmAddDish = () => {
    if (!activeDish) return;
    addToCart({
      menuItem: activeDish,
      quantity: dishQty,
      selectedVariant,
      selectedAddons,
      specialInstructions: dishNote,
    });
    showToast(`Added ${activeDish.name} to cart`, 'success');
    setActiveDish(null);
  };

  const handleEnableBackgroundAlerts = async () => {
    unlockAudio();
    const perm = await requestBrowserNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      showToast(
        'Background alerts enabled',
        'success',
        'You will get a notification whenever your waiter or order status updates.',
      );
    } else if (perm === 'denied') {
      showToast(
        'Notifications blocked by browser',
        'info',
        'Allow notifications in your browser site settings for minimized tab alerts.',
      );
    }
  };

  const handlePlaceOrder = async () => {
    if (!restaurant || !table || !customerUid || cartItems.length === 0) return;
    unlockAudio();
    if (notifPermission === 'default') {
      void requestBrowserNotificationPermission().then(setNotifPermission);
    }
    setPlacingOrder(true);
    try {
      const freshItems = await listMenuItems(restaurant.id);
      setMenuItems(freshItems);
      const placed = await placeCustomerOrder({
        restaurant,
        table,
        tableToken: token,
        customerUid,
        cartItems,
        freshMenuItems: freshItems,
        customerName,
        customerPhone,
        notes: orderNote,
      });
      if (!isFirebaseSignedIn) {
        setGuestOrderIds((prev) => {
          const next = [placed.id, ...prev.filter((id) => id !== placed.id)].slice(0, 25);
          try {
            localStorage.setItem(getGuestOrdersStorageKey(restaurant.id, table.tableId), JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }
      saveActiveTableSession({
        url: `${window.location.pathname}${window.location.search}`,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        restaurantLogoUrl: restaurant.logoUrl || '',
        tableId: table.tableId,
        tableNumber: table.tableNumber,
        tableName: table.tableName,
        openOrderCount: openOrders.length + 1,
        openWaiterCount: openServiceRequests.length,
        updatedAt: new Date().toISOString(),
      });
      clearCart();
      setCartOpen(false);
      setActiveTab('orders');
      showToast(
        `Order #${placed.orderNumber} sent to kitchen`,
        'success',
        `Estimated prep time: ${placed.estimatedPrepMins} mins`,
      );
    } catch (err) {
      showToast('Could not place order', 'error', formatReadableFirebaseError(err));
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleSendWaiterRequest = async (type: ServiceRequestType) => {
    if (!restaurant || !table || !customerUid || sendingWaiter) return;
    if (openServiceRequests.some((r) => r.type === type)) {
      showToast(
        'Request already active',
        'info',
        `${SERVICE_TYPE_LABELS[type]} is already open for Table ${table.tableNumber}.`,
      );
      return;
    }
    unlockAudio();
    if (notifPermission === 'default') {
      void requestBrowserNotificationPermission().then(setNotifPermission);
    }
    setSendingWaiter(true);
    try {
      const created = await createServiceRequest({
        restaurantId: restaurant.id,
        table,
        tableToken: token,
        customerUid,
        type,
        message: waiterMessage,
      });
      if (!isFirebaseSignedIn) {
        setGuestRequestIds((prev) => {
          const next = [created.id, ...prev.filter((id) => id !== created.id)].slice(0, 15);
          try {
            localStorage.setItem(getGuestRequestsStorageKey(restaurant.id, table.tableId), JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }
      saveActiveTableSession({
        url: `${window.location.pathname}${window.location.search}`,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        restaurantLogoUrl: restaurant.logoUrl || '',
        tableId: table.tableId,
        tableNumber: table.tableNumber,
        tableName: table.tableName,
        openOrderCount: openOrders.length,
        openWaiterCount: openServiceRequests.length + 1,
        updatedAt: new Date().toISOString(),
      });
      playBeep('incoming');
      setWaiterMessage('');
      setWaiterOpen(false);
      showToast('Request sent to staff', 'success', `A team member is notified for Table ${table.tableNumber}.`);
    } catch (err) {
      showToast('Request failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setSendingWaiter(false);
    }
  };

  const tipAmount = payingOrder ? roundMoney((payingOrder.totalAmount * tipPercent) / 100) : 0;
  const totalPayableWithTip = payingOrder ? roundMoney(payingOrder.totalAmount + tipAmount) : 0;
  const upiUri =
    payingOrder && restaurant?.upiId
      ? buildUpiUri({
          upiId: restaurant.upiId,
          payeeName: restaurant.upiPayeeName || restaurant.name,
          amount: totalPayableWithTip,
          transactionNote: `Order ${payingOrder.orderNumber} Table ${table?.tableNumber || ''}`,
          currency: restaurant.currency,
        })
      : '';

  const handleSubmitUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingOrder || !customerUid) return;
    setSubmittingUpi(true);
    try {
      await submitCustomerUpiReference({
        order: payingOrder,
        tableToken: token,
        customerUid,
        upiReferenceId: utrInput,
        tipAmount,
      });
      setUtrInput('');
      setPayingOrder(null);
      showToast(
        'UTR submitted for verification',
        'success',
        'Our cashier will confirm receipt shortly.',
      );
    } catch (err) {
      showToast('Submission failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setSubmittingUpi(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F0] flex flex-col items-center justify-center p-6 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#A87C28] border-t-transparent" />
        <p className="mt-4 font-display text-lg font-medium text-[#1C1610]">
          Loading digital menu...
        </p>
      </div>
    );
  }

  if (accessError || !restaurant || !table) {
    return (
      <div className="min-h-screen bg-[#110E0B] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-white/10 bg-[#1B1611] p-8 text-center text-[#FAF7F0]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D4AF5A]/15 text-[#D4AF5A]">
            <QrCode className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-semibold">Table QR Verification Failed</h1>
          <p className="mt-2 text-sm text-[#C7BFA9] leading-relaxed">
            {accessError || 'Unable to verify this table QR code.'}
          </p>
        </div>
      </div>
    );
  }

  const isDarkTheme = restaurant.themeMode === 'midnight-gold';
  const currency = restaurant.currency || 'INR';

  const surfaceBg = isDarkTheme ? 'bg-[#110E0B] text-[#FAF7F0]' : 'bg-[#FAF7F0] text-[#1C1610]';
  const cardBg = isDarkTheme
    ? 'bg-[#1B1611] border-white/10 text-[#FAF7F0]'
    : 'bg-white border-[#E6DEC8] text-[#1C1610]';
  const mutedText = isDarkTheme ? 'text-[#B5AD99]' : 'text-[#6E614B]';

  const dishModalUnitTotal = activeDish
    ? roundMoney(
        activeDish.price +
          (selectedVariant?.priceDelta ?? 0) +
          selectedAddons.reduce((s, a) => s + a.price, 0),
      )
    : 0;

  return (
    <div className={`min-h-screen pb-24 ${surfaceBg}`}>
      {/* Compact Sticky Top Header (well within 15% mobile cap) */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDarkTheme
            ? 'border-white/10 bg-[#110E0B]/92'
            : 'border-[#E6DEC8] bg-[#FAF7F0]/92'
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <RestaurantLogo
              logoUrl={restaurant.logoUrl}
              name={restaurant.name}
              size="md"
              theme={isDarkTheme ? 'dark' : 'light'}
            />
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-semibold">
                {restaurant.name}
              </h1>
              <p className={`text-xs ${mutedText}`}>
                Table {table.tableNumber} · {table.tableName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? 'Mute waiter alert sound' : 'Enable waiter alert sound'}
              className={`inline-flex min-h-[40px] w-[40px] items-center justify-center rounded-xl border transition-colors ${
                soundEnabled
                  ? 'border-[#A87C28]/40 bg-[#A87C28]/10 text-[#A87C28]'
                  : `border-stone-300/40 ${mutedText}`
              }`}
              aria-label={soundEnabled ? 'Mute alert sounds' : 'Unmute alert sounds'}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setWaiterOpen(true);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#A87C28]/40 bg-[#A87C28]/12 px-3 text-xs font-semibold text-[#A87C28] hover:bg-[#A87C28]/20 transition-colors"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>
                {openServiceRequests.length > 0
                  ? `Call Waiter (${openServiceRequests.length})`
                  : 'Call Waiter'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 pt-4">
        {/* Segmented Menu / Live Orders Switch */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className={`inline-flex rounded-xl p-1 border ${cardBg}`}>
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold transition-colors ${
                activeTab === 'menu'
                  ? 'bg-[#131D18] text-white'
                  : `${mutedText} hover:opacity-80`
              }`}
            >
              Digital Menu
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold transition-colors ${
                activeTab === 'orders'
                  ? 'bg-[#131D18] text-white'
                  : `${mutedText} hover:opacity-80`
              }`}
            >
              Orders & Bill ({orders.length})
            </button>
          </div>

          {openServiceRequests.length === 0 && serviceRequests.length > 0 && (
            <span className={`text-xs font-medium ${mutedText}`}>
              Last Waiter Request ({SERVICE_TYPE_LABELS[serviceRequests[0].type]}):{' '}
              <StatusText status={serviceRequests[0].status} />
            </span>
          )}
        </div>

        {/* All Active Waiter Requests Live Tracker */}
        {openServiceRequests.length > 0 && (
          <div className={`mb-4 rounded-2xl border p-3.5 space-y-2.5 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5 text-[#A87C28]" />
                Active Waiter Requests ({openServiceRequests.length})
              </p>
              <div className="flex items-center gap-3">
                {notifPermission === 'default' && (
                  <button
                    type="button"
                    onClick={() => void handleEnableBackgroundAlerts()}
                    className="rounded-lg border border-[#A87C28]/40 bg-[#A87C28]/10 px-2 py-1 text-[11px] font-semibold text-[#A87C28] hover:bg-[#A87C28]/20"
                  >
                    Enable Background Alerts
                  </button>
                )}
                {notifPermission === 'granted' && (
                  <span className="text-[11px] font-medium text-emerald-700">
                    Background Alerts On
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    setWaiterOpen(true);
                  }}
                  className="text-[11px] font-semibold text-[#A87C28] hover:underline"
                >
                  + New Request
                </button>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {openServiceRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-200/40 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">
                      {SERVICE_TYPE_LABELS[req.type]}
                    </p>
                    <p className={`text-[11px] truncate ${mutedText}`}>
                      {formatTimeOnly(req.createdAt, restaurant.timezone)}
                      {req.handledByName ? ` · ${req.handledByName}` : ''}
                      {req.message ? ` · “${req.message}”` : ''}
                    </p>
                  </div>
                  <StatusText status={req.status} />
                </div>
              ))}
            </div>
            <p className={`text-[11px] leading-relaxed ${mutedText}`}>
              Your active table session stays saved in this browser until completed. Keep the tab open or minimized with notifications allowed for instant alerts—tapping any alert returns to this table.
            </p>
          </div>
        )}

        {activeTab === 'menu' ? (
          <>
            {/* Search & Veg Filter */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  placeholder="Search dishes, ingredients..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`w-full min-h-[44px] rounded-xl border pl-10 pr-4 text-sm focus:border-[#A87C28] focus:outline-none ${cardBg}`}
                />
              </div>
              <button
                type="button"
                onClick={() => setVegOnly((v) => !v)}
                className={`min-h-[44px] rounded-xl border px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                  vegOnly
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : cardBg
                }`}
              >
                {vegOnly ? 'Veg Only: On' : 'Veg Only'}
              </button>
            </div>

            {/* Category Navigation */}
            <div className="flex items-center gap-2 overflow-x-auto pb-3 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`min-h-[38px] rounded-xl border px-4 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === 'all'
                    ? 'border-[#A87C28] bg-[#A87C28] text-white'
                    : cardBg
                }`}
              >
                All Items
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`min-h-[38px] rounded-xl border px-4 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategory === cat.id
                      ? 'border-[#A87C28] bg-[#A87C28] text-white'
                      : cardBg
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Menu Grid */}
            {filteredDishes.length === 0 ? (
              <div className={`mt-4 rounded-2xl border p-10 text-center ${cardBg}`}>
                <Utensils className="mx-auto h-7 w-7 opacity-40" />
                <p className="mt-3 font-display text-base font-semibold">No dishes found</p>
                <p className={`mt-1 text-xs ${mutedText}`}>
                  Try clearing your search or category filter.
                </p>
              </div>
            ) : (
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                {filteredDishes.map((dish) => (
                  <div
                    key={dish.id}
                    className={`flex gap-3.5 rounded-2xl border p-3.5 transition-shadow ${cardBg} ${
                      !dish.isAvailable ? 'opacity-60' : ''
                    }`}
                  >
                    <DishImage
                      src={dish.imageUrl}
                      alt={dish.name}
                      className="h-24 w-24 sm:h-28 sm:w-28 rounded-xl shrink-0"
                    />
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 text-[11px]">
                          <span
                            className={`inline-block h-2.5 w-2.5 rounded-xs border ${
                              dish.isVeg
                                ? 'border-emerald-700 bg-emerald-600'
                                : 'border-red-700 bg-red-600'
                            }`}
                          />
                          <span className={mutedText}>{dish.isVeg ? 'Veg' : 'Non-Veg'}</span>
                          {dish.isBestseller && (
                            <>
                              <span className={mutedText}>·</span>
                              <span className="font-semibold text-[#A87C28]">Bestseller</span>
                            </>
                          )}
                          <span className={mutedText}>·</span>
                          <span className={mutedText}>{dish.prepTimeMins}m</span>
                        </div>
                        <h3 className="mt-1 font-display text-base font-semibold leading-snug">
                          {dish.name}
                        </h3>
                        <p className={`mt-0.5 line-clamp-2 text-xs leading-relaxed ${mutedText}`}>
                          {dish.description}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          {formatCurrency(dish.price, currency)}
                        </span>
                        {dish.isAvailable ? (
                          <button
                            type="button"
                            onClick={() => openDishModal(dish)}
                            className="min-h-[38px] rounded-xl bg-[#A87C28] px-4 text-xs font-semibold text-white hover:bg-[#8E671F] transition-colors"
                          >
                            + Add
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-red-500">Unavailable</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          /* Live Orders, Waiter Requests & UPI Checkout Tab */
          <div className="space-y-4">
            {serviceRequests.length > 0 && (
              <div className={`rounded-2xl border p-4 space-y-2.5 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold">
                    Waiter & Service Requests ({serviceRequests.length})
                  </h2>
                  {openServiceRequests.length > 0 && (
                    <span className="text-[11px] font-semibold text-[#A87C28]">
                      {openServiceRequests.length} open
                    </span>
                  )}
                </div>
                <div className="divide-y divide-stone-200/20">
                  {serviceRequests.map((req) => (
                    <div key={req.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {SERVICE_TYPE_LABELS[req.type]}
                        </p>
                        <p className={`text-[11px] ${mutedText}`}>
                          {formatTimeOnly(req.createdAt, restaurant.timezone)}
                          {req.handledByName ? ` · Handled by ${req.handledByName}` : ''}
                          {req.message ? ` · “${req.message}”` : ''}
                        </p>
                      </div>
                      <StatusText status={req.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {orders.length === 0 ? (
              <div className={`rounded-2xl border p-10 text-center ${cardBg}`}>
                <Receipt className="mx-auto h-7 w-7 opacity-40" />
                <p className="mt-3 font-display text-base font-semibold">No orders placed yet</p>
                <p className={`mt-1 text-xs ${mutedText}`}>
                  Browse the digital menu and send your first order directly to our kitchen.
                </p>
                <Button className="mt-4" variant="gold" onClick={() => setActiveTab('menu')}>
                  Browse Menu
                </Button>
              </div>
            ) : (
              orders.map((order) => {
                const steps = ['new', 'accepted', 'preparing', 'ready', 'served'];
                const currentIdx = steps.indexOf(order.status);
                const isCancelled = order.status === 'cancelled';

                return (
                  <div key={order.id} className={`rounded-2xl border p-5 space-y-4 ${cardBg}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200/20 pb-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-sm font-bold">#{order.orderNumber}</span>
                          <StatusText status={order.status} />
                        </div>
                        <p className={`mt-0.5 text-xs ${mutedText}`}>
                          Placed at {formatTimeOnly(order.createdAt, restaurant.timezone)} · Est. {order.estimatedPrepMins} mins
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-base font-bold tabular-nums">
                          {formatCurrency(order.totalAmount, currency)}
                        </p>
                        <StatusText status={order.paymentStatus} />
                      </div>
                    </div>

                    {/* Live Progress Bar */}
                    {!isCancelled && (
                      <div className="grid grid-cols-5 gap-1.5 text-center">
                        {[
                          { key: 'new', label: 'Placed' },
                          { key: 'accepted', label: 'Accepted' },
                          { key: 'preparing', label: 'Preparing' },
                          { key: 'ready', label: 'Ready' },
                          { key: 'served', label: 'Served' },
                        ].map((s, idx) => {
                          const reached = order.status === 'completed' || currentIdx >= idx;
                          return (
                            <div key={s.key} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  reached ? 'bg-[#A87C28]' : 'bg-stone-300/40'
                                }`}
                              />
                              <span
                                className={`block text-[10px] font-medium ${
                                  reached ? 'text-[#A87C28]' : mutedText
                                }`}
                              >
                                {s.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Items */}
                    <div className="space-y-2 text-xs">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between gap-3">
                          <div>
                            <span className="font-medium">
                              {item.quantity}x {item.name}
                              {item.selectedVariant ? ` (${item.selectedVariant.name})` : ''}
                            </span>
                            {item.selectedAddons.length > 0 && (
                              <p className={`text-[11px] ${mutedText}`}>
                                + {item.selectedAddons.map((a) => a.name).join(', ')}
                              </p>
                            )}
                          </div>
                          <span className="font-mono tabular-nums">
                            {formatCurrency(item.lineTotal, currency)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className={`border-t border-stone-200/20 pt-3 text-xs space-y-1 ${mutedText}`}>
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span className="font-mono tabular-nums">{formatCurrency(order.subtotal, currency)}</span>
                      </div>
                      {order.gstAmount > 0 && (
                        <div className="flex justify-between">
                          <span>GST ({order.gstRateSnapshot}%)</span>
                          <span className="font-mono tabular-nums">{formatCurrency(order.gstAmount, currency)}</span>
                        </div>
                      )}
                      {order.serviceChargeAmount > 0 && (
                        <div className="flex justify-between">
                          <span>Service Charge ({order.serviceChargeRateSnapshot}%)</span>
                          <span className="font-mono tabular-nums">
                            {formatCurrency(order.serviceChargeAmount, currency)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Actions: Pay by UPI & PDF Invoice */}
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => downloadOrderInvoicePdf(order, restaurant)}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        Bill PDF
                      </Button>

                      {order.status !== 'cancelled' &&
                        order.paymentStatus !== 'paid' &&
                        restaurant.upiId && (
                          <Button
                            type="button"
                            variant="gold"
                            size="sm"
                            onClick={() => {
                              setPayingOrder(order);
                              setTipPercent(0);
                              setUtrInput('');
                            }}
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            Pay by UPI
                          </Button>
                        )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Compact Sticky Bottom Cart Bar */}
      {itemCount > 0 && !cartOpen && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#D4AF5A]/30 bg-[#131D18] px-4 py-3 text-white shadow-lg">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ShoppingBag className="h-5 w-5 text-[#D4AF5A]" />
              <div>
                <p className="text-xs font-semibold">
                  {itemCount} {itemCount === 1 ? 'item' : 'items'} in cart
                </p>
                <p className="font-mono text-xs text-[#D4AF5A] tabular-nums">
                  {formatCurrency(billBreakdown.totalAmount, currency)} incl. taxes
                </p>
              </div>
            </div>
            <Button variant="gold" size="sm" onClick={() => setCartOpen(true)}>
              View Order
            </Button>
          </div>
        </div>
      )}

      {/* Dish Customization Modal */}
      <Modal
        open={Boolean(activeDish)}
        onClose={() => setActiveDish(null)}
        title={activeDish?.name || 'Customize Dish'}
        subtitle={activeDish?.description}
      >
        {activeDish && (
          <div className="space-y-4">
            <DishImage src={activeDish.imageUrl} alt={activeDish.name} className="h-44 w-full rounded-xl" />

            {activeDish.variants.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-stone-700 mb-2">Choose Portion / Variant</p>
                <div className="space-y-1.5">
                  {activeDish.variants.map((v) => (
                    <label
                      key={v.id}
                      className="flex items-center justify-between rounded-xl border border-stone-200 px-3 py-2.5 text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium text-stone-900">
                        <input
                          type="radio"
                          name="variant"
                          checked={selectedVariant?.id === v.id}
                          onChange={() => setSelectedVariant(v)}
                          className="accent-[#A87C28]"
                        />
                        {v.name}
                      </span>
                      <span className="font-mono text-stone-600 tabular-nums">
                        {v.priceDelta > 0 ? `+${formatCurrency(v.priceDelta, currency)}` : 'Included'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {activeDish.addons.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-stone-700 mb-2">Optional Add-ons</p>
                <div className="space-y-1.5">
                  {activeDish.addons.map((a) => {
                    const checked = selectedAddons.some((x) => x.id === a.id);
                    return (
                      <label
                        key={a.id}
                        className="flex items-center justify-between rounded-xl border border-stone-200 px-3 py-2.5 text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-2 font-medium text-stone-900">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedAddons((prev) =>
                                checked ? prev.filter((x) => x.id !== a.id) : [...prev, a],
                              )
                            }
                            className="accent-[#A87C28]"
                          />
                          {a.name}
                        </span>
                        <span className="font-mono text-stone-600 tabular-nums">
                          +{formatCurrency(a.price, currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Special Kitchen Instructions
              </label>
              <input
                type="text"
                placeholder="e.g. Less spicy, Jain preparation, no onions..."
                value={dishNote}
                onChange={(e) => setDishNote(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-stone-100">
              <div className="flex items-center gap-2 rounded-xl border border-stone-300 p-1">
                <button
                  type="button"
                  onClick={() => setDishQty((q) => Math.max(1, q - 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-stone-100"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">
                  {dishQty}
                </span>
                <button
                  type="button"
                  onClick={() => setDishQty((q) => q + 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-stone-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <Button variant="gold" className="flex-1" onClick={handleConfirmAddDish}>
                Add · {formatCurrency(dishModalUnitTotal * dishQty, currency)}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Shopping Cart Modal */}
      <Modal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title={`Your Table ${table.tableNumber} Order`}
        subtitle={restaurant.name}
      >
        <div className="space-y-4">
          {cartItems.map((item) => (
            <div key={item.cartKey} className="flex items-start justify-between gap-3 border-b border-stone-100 pb-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-stone-900">
                  {item.menuItem.name}
                  {item.selectedVariant ? ` (${item.selectedVariant.name})` : ''}
                </p>
                {item.selectedAddons.length > 0 && (
                  <p className="text-xs text-stone-500">
                    + {item.selectedAddons.map((a) => a.name).join(', ')}
                  </p>
                )}
                {item.specialInstructions && (
                  <p className="text-xs italic text-stone-500">“{item.specialInstructions}”</p>
                )}
                <p className="mt-1 font-mono text-xs text-stone-600 tabular-nums">
                  {formatCurrency(item.unitTotal * item.quantity, currency)}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => updateQuantity(item.cartKey, -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 hover:bg-stone-100"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">
                  {item.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => updateQuantity(item.cartKey, 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 hover:bg-stone-100"
                >
                  <Plus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(item.cartKey)}
                  className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Your Name (optional)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
            />
            <input
              type="tel"
              placeholder="Phone for WhatsApp/Receipt (optional)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
            />
          </div>
          <input
            type="text"
            placeholder="Overall order note for kitchen (optional)"
            value={orderNote}
            onChange={(e) => setOrderNote(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
          />

          <div className="rounded-xl bg-[#FAF7F0] p-4 text-xs space-y-1.5 text-stone-700">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(billBreakdown.subtotal, currency)}</span>
            </div>
            {restaurant.gstEnabled && (
              <div className="flex justify-between">
                <span>GST ({restaurant.gstRate}%)</span>
                <span className="font-mono tabular-nums">{formatCurrency(billBreakdown.gstAmount, currency)}</span>
              </div>
            )}
            {restaurant.serviceChargeEnabled && (
              <div className="flex justify-between">
                <span>Service Charge ({restaurant.serviceChargeRate}%)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(billBreakdown.serviceChargeAmount, currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#E5DEC9] pt-2 text-sm font-semibold text-stone-900">
              <span>Total Payable</span>
              <span className="font-mono tabular-nums">{formatCurrency(billBreakdown.totalAmount, currency)}</span>
            </div>
          </div>

          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => void handlePlaceOrder()}
            disabled={placingOrder}
          >
            {placingOrder ? 'Sending to Kitchen...' : `Place Order · ${formatCurrency(billBreakdown.totalAmount, currency)}`}
          </Button>
        </div>
      </Modal>

      {/* Call a Waiter Modal */}
      <Modal
        open={waiterOpen}
        onClose={() => setWaiterOpen(false)}
        title="How can we help?"
        subtitle={`Staff will be dispatched immediately to Table ${table.tableNumber}.`}
      >
        <div className="space-y-4">
          {openServiceRequests.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-amber-900">
                Currently Open Requests ({openServiceRequests.length})
              </p>
              <div className="space-y-1">
                {openServiceRequests.map((req) => (
                  <div key={req.id} className="flex items-center justify-between text-xs text-stone-800">
                    <span>
                      {SERVICE_TYPE_LABELS[req.type]}
                      {req.message ? ` (${req.message})` : ''}
                    </span>
                    <StatusText status={req.status} />
                  </div>
                ))}
              </div>
            </div>
          )}

          <input
            type="text"
            placeholder="Optional message (e.g. 2 glasses of warm water)"
            value={waiterMessage}
            onChange={(e) => setWaiterMessage(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
          <div className="grid grid-cols-2 gap-2.5">
            {([
              { type: 'call_waiter', label: 'Call Waiter' },
              { type: 'water', label: 'Water, Please' },
              { type: 'bill', label: 'Bring the Bill' },
              { type: 'cutlery', label: 'Extra Cutlery' },
              { type: 'cleaning', label: 'Clean Table' },
              { type: 'other', label: 'Other Assistance' },
            ] as const).map((opt) => {
              const activeMatch = openServiceRequests.find((r) => r.type === opt.type);
              return (
                <button
                  key={opt.type}
                  type="button"
                  disabled={sendingWaiter || Boolean(activeMatch)}
                  onClick={() => void handleSendWaiterRequest(opt.type)}
                  className="min-h-[48px] rounded-xl border border-stone-200 bg-[#FAF7F0] px-3 py-2 text-xs font-semibold text-stone-900 hover:border-[#A87C28] hover:bg-[#F3ECE0] disabled:opacity-55 transition-colors flex flex-col items-center justify-center"
                >
                  <span>{opt.label}</span>
                  {activeMatch && (
                    <span className="mt-0.5 text-[10px] font-medium capitalize text-[#8E671F]">
                      Active ({activeMatch.status.replace('_', ' ')})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {notifPermission === 'default' && (
            <button
              type="button"
              onClick={() => void handleEnableBackgroundAlerts()}
              className="w-full rounded-xl border border-[#A87C28]/40 bg-[#FAF7F0] px-3 py-2 text-xs font-semibold text-[#8E671F] hover:bg-[#F3ECE0]"
            >
              Enable Browser Notifications for Minimized / Background Alerts
            </button>
          )}
          {notifPermission === 'denied' && (
            <p className="text-[11px] text-amber-800">
              Browser notifications are blocked in site settings. Sound alerts still play while this tab is open or minimized.
            </p>
          )}
        </div>
      </Modal>

      {/* UPI Payment Modal */}
      <Modal
        open={Boolean(payingOrder)}
        onClose={() => setPayingOrder(null)}
        title={`Pay Bill · Order #${payingOrder?.orderNumber || ''}`}
        subtitle="Scan the UPI QR or launch your UPI app, then enter your transaction UTR ID."
      >
        {payingOrder && (
          <form onSubmit={handleSubmitUpi} className="space-y-4">
            <div className="flex flex-col items-center rounded-2xl border border-stone-200 bg-[#FAF7F0] p-4">
              {upiUri && <QrCodeDisplay value={upiUri} size={180} />}
              <div className="mt-3 flex items-center gap-2 text-xs text-stone-700">
                <span className="font-mono font-semibold">{restaurant.upiId}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(restaurant.upiId);
                    showToast('UPI ID copied', 'info');
                  }}
                  className="rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium hover:bg-stone-50"
                >
                  <Copy className="inline h-3 w-3 mr-1" />
                  Copy
                </button>
              </div>
              {restaurant.upiInstructions && (
                <p className="mt-2 text-center text-[11px] text-stone-500">
                  {restaurant.upiInstructions}
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-stone-700 mb-1.5">Add optional staff tip</p>
              <div className="grid grid-cols-4 gap-2">
                {[0, 5, 10, 15].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setTipPercent(pct)}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      tipPercent === pct
                        ? 'border-[#A87C28] bg-[#FAF7F0] text-[#8E671F]'
                        : 'border-stone-200 text-stone-600'
                    }`}
                  >
                    {pct === 0 ? 'No tip' : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-stone-100 px-4 py-3 text-sm font-semibold text-stone-900">
              <span>Total Payable</span>
              <span className="font-mono tabular-nums">{formatCurrency(totalPayableWithTip, currency)}</span>
            </div>

            {upiUri && (
              <a
                href={upiUri}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#A87C28] bg-[#FAF7F0] py-2.5 text-xs font-semibold text-[#8E671F] hover:bg-[#F3ECE0]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Open Compatible UPI App
              </a>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                UPI Transaction / UTR Reference ID (Required)
              </label>
              <input
                type="text"
                required
                minLength={4}
                placeholder="e.g. 435018294012"
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono text-sm"
              />
              <p className="mt-1 text-[11px] text-stone-500">
                Your payment remains pending until verified by our cashier.
              </p>
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submittingUpi}>
              <CheckCircle2 className="h-4 w-4" />
              {submittingUpi ? 'Submitting UTR...' : 'I Have Paid · Submit Reference'}
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}

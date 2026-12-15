import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Circle, ClipboardList, QrCode, Sparkles, UtensilsCrossed } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, EmptyState, SkeletonRows } from '../../components/common/UiPrimitives';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { useRealtimeServiceRequests } from '../../hooks/useRealtimeServiceRequests';
import { useRealtimeTableSessions } from '../../hooks/useRealtimeTableSessions';
import { formatCurrency } from '../../lib/utils/currency';
import { getDateKeyInTimezone, isSameDayInTimezone } from '../../lib/utils/timezone';
import { listPayments } from '../../services/billingService';
import { listCategories, listMenuItems } from '../../services/menuService';
import { seedSampleMenuForRestaurant } from '../../services/seedService';
import { listTables } from '../../services/tableService';
import type { MenuCategory, MenuItem, PaymentRecord, RestaurantTable } from '../../types';

type DateRangeFilter = 'today' | '7d' | '30d' | 'all';

const CHART_COLORS = ['#131D18', '#A87C28', '#2E6F5E', '#D4AF5A', '#57534E', '#8C6239'];

export function OverviewPage() {
  const { activeRestaurant, permissions } = useRestaurant();
  const { showToast } = useToast();
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('30d');
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loadingAux, setLoadingAux] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const { orders, loading: loadingOrders } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 250,
  });

  const { requests } = useRealtimeServiceRequests({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id && permissions.canAccessWaiter),
    maxLimit: 100,
  });

  const { sessions } = useRealtimeTableSessions({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 120,
  });

  const loadAuxData = async (rid: string) => {
    setLoadingAux(true);
    try {
      const [cats, items, tbls, pays] = await Promise.all([
        listCategories(rid),
        listMenuItems(rid),
        listTables(rid),
        permissions.canAccessFinance ? listPayments(rid) : Promise.resolve([]),
      ]);
      setCategories(cats);
      setMenuItems(items);
      setTables(tbls);
      setPayments(pays);
    } finally {
      setLoadingAux(false);
    }
  };

  useEffect(() => {
    if (activeRestaurant?.id) {
      void loadAuxData(activeRestaurant.id);
    }
  }, [activeRestaurant?.id, permissions.canAccessFinance]);

  const handleSeedSample = async () => {
    if (!activeRestaurant) return;
    setSeeding(true);
    try {
      await seedSampleMenuForRestaurant(activeRestaurant.id);
      await loadAuxData(activeRestaurant.id);
      showToast('Sample menu added', 'success', '6 categories and 7 dishes are ready to customize.');
    } catch (err) {
      showToast('Could not seed sample menu', 'error', err instanceof Error ? err.message : '');
    } finally {
      setSeeding(false);
    }
  };

  const tz = activeRestaurant?.timezone || 'Asia/Kolkata';
  const currency = activeRestaurant?.currency || 'INR';

  const filteredOrders = useMemo(() => {
    const now = new Date();
    return orders.filter((order) => {
      if (dateFilter === 'all') return true;
      if (dateFilter === 'today') return isSameDayInTimezone(order.createdAt, now, tz);
      const diffDays = (now.getTime() - new Date(order.createdAt).getTime()) / (1000 * 60 * 60 * 24);
      return dateFilter === '7d' ? diffDays <= 7 : diffDays <= 30;
    });
  }, [orders, dateFilter, tz]);

  const metrics = useMemo(() => {
    const now = new Date();
    const todayOrders = orders.filter((o) => isSameDayInTimezone(o.createdAt, now, tz));
    const paidPayments = payments.filter((p) => p.status === 'paid');
    const todayRevenue = paidPayments
      .filter((p) => isSameDayInTimezone(p.createdAt, now, tz))
      .reduce((s, p) => s + p.amount, 0);

    const monthRevenue = paidPayments
      .filter((p) => {
        const d = new Date(p.createdAt);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .reduce((s, p) => s + p.amount, 0);

    const nonCancelledFiltered = filteredOrders.filter((o) => o.status !== 'cancelled');
    const avgOrderValue =
      nonCancelledFiltered.length > 0
        ? nonCancelledFiltered.reduce((s, o) => s + o.totalAmount, 0) / nonCancelledFiltered.length
        : 0;

    const openSessionList = sessions.filter((s) => s.status === 'open' && s.billingStatus !== 'paid');
    const openTableIds = new Set(openSessionList.map((s) => s.tableId));
    const legacyUnpaidCount = orders.filter(
      (o) =>
        !o.sessionId &&
        o.status !== 'cancelled' &&
        (o.paymentStatus === 'pending' || o.paymentStatus === 'unverified'),
    ).length;
    const activeTablesCount = tables.filter(
      (t) => t.isActive && (openTableIds.has(t.id) || t.status === 'occupied'),
    ).length;
    const availableTablesCount = tables.filter(
      (t) => t.isActive && !openTableIds.has(t.id) && t.status === 'available',
    ).length;

    return {
      totalOrders: filteredOrders.length,
      todayOrders: todayOrders.length,
      pendingOrders: filteredOrders.filter((o) => o.status === 'new' || o.status === 'accepted').length,
      preparingOrders: filteredOrders.filter((o) => o.status === 'preparing').length,
      completedOrders: filteredOrders.filter((o) => o.status === 'completed' || o.status === 'served').length,
      cancelledOrders: filteredOrders.filter((o) => o.status === 'cancelled').length,
      todayRevenue,
      monthRevenue,
      avgOrderValue,
      activeTables: activeTablesCount,
      availableTables: availableTablesCount,
      pendingWaiterRequests: requests.filter((r) => r.status === 'pending' || r.status === 'accepted').length,
      pendingPayments: openSessionList.length + legacyUnpaidCount,
    };
  }, [orders, filteredOrders, payments, tables, requests, sessions, tz]);

  const dailyChartData = useMemo(() => {
    const map = new Map<string, { date: string; sales: number; orders: number }>();
    for (const o of filteredOrders) {
      if (o.status === 'cancelled') continue;
      const key = getDateKeyInTimezone(o.createdAt, tz);
      const curr = map.get(key) ?? { date: key, sales: 0, orders: 0 };
      curr.orders += 1;
      if (o.paymentStatus === 'paid') {
        curr.sales += o.totalAmount;
      }
      map.set(key, curr);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  }, [filteredOrders, tz]);

  const popularItemsData = useMemo(() => {
    const counts = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of filteredOrders) {
      if (o.status === 'cancelled') continue;
      for (const item of o.items) {
        const curr = counts.get(item.name) ?? { name: item.name, qty: 0, revenue: 0 };
        curr.qty += item.quantity;
        curr.revenue += item.lineTotal;
        counts.set(item.name, curr);
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.qty - a.qty).slice(0, 6);
  }, [filteredOrders]);

  const categorySalesData = useMemo(() => {
    const catNames = new Map(categories.map((c) => [c.id, c.name]));
    const totals = new Map<string, number>();
    for (const o of filteredOrders) {
      if (o.status === 'cancelled') continue;
      for (const item of o.items) {
        const cname = catNames.get(item.categoryId) || 'Other';
        totals.set(cname, (totals.get(cname) ?? 0) + item.lineTotal);
      }
    }
    return Array.from(totals.entries()).map(([name, value]) => ({ name, value: Math.round(value) }));
  }, [filteredOrders, categories]);

  const setupChecklist = [
    {
      done: menuItems.length > 0,
      label: 'Create menu categories and food items',
      to: '/dashboard/menu',
    },
    {
      done: tables.length > 0,
      label: 'Add dining tables and generate QR codes',
      to: '/dashboard/tables',
    },
    {
      done: Boolean(activeRestaurant?.upiId),
      label: 'Configure merchant UPI ID for digital payments',
      to: '/dashboard/settings',
    },
  ];
  const needsSetup = setupChecklist.some((s) => !s.done);

  return (
    <DashboardLayout
      title="Overview"
      actions={
        <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1">
          {([
            { id: 'today', label: 'Today' },
            { id: '7d', label: '7D' },
            { id: '30d', label: '30D' },
            { id: 'all', label: 'All' },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDateFilter(opt.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                dateFilter === opt.id
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      }
    >
      {/* First-Visit Guided Checklist */}
      {!loadingAux && needsSetup && (
        <Card className="mb-6 p-6 bg-[#FAF7F0] border-[#E5DEC9]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-stone-900">
                Complete your restaurant launch checklist
              </h2>
              <p className="mt-1 text-xs text-stone-600">
                Finish these steps so diners can scan a table QR and place live orders.
              </p>
            </div>
            {menuItems.length === 0 && (
              <Button
                type="button"
                variant="gold"
                size="sm"
                onClick={() => void handleSeedSample()}
                disabled={seeding}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {seeding ? 'Adding Sample Menu...' : 'Load Sample Menu'}
              </Button>
            )}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {setupChecklist.map((step) => (
              <Link
                key={step.label}
                to={step.to}
                className="flex items-center gap-2.5 rounded-xl border border-[#E5DEC9] bg-white p-3.5 text-xs font-medium text-stone-800 hover:border-[#A87C28]"
              >
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-stone-400" />
                )}
                <span>{step.label}</span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-stone-500">Verified Today&apos;s Revenue</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
            {formatCurrency(metrics.todayRevenue, currency)}
          </p>
          <p className="mt-1 text-xs text-stone-500 tabular-nums">
            Month: {formatCurrency(metrics.monthRevenue, currency)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-stone-500">Orders ({dateFilter.toUpperCase()})</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
            {metrics.totalOrders}
          </p>
          <p className="mt-1 text-xs text-stone-500 tabular-nums">
            Today: {metrics.todayOrders} · Avg: {formatCurrency(metrics.avgOrderValue, currency)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-stone-500">Kitchen Queue</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
            {metrics.pendingOrders + metrics.preparingOrders}
          </p>
          <p className="mt-1 text-xs text-stone-500 tabular-nums">
            Pending: {metrics.pendingOrders} · Preparing: {metrics.preparingOrders}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-stone-500">Floor & Settlements</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
            {metrics.activeTables} / {tables.length}
          </p>
          <p className="mt-1 text-xs text-stone-500 tabular-nums">
            Waiter Calls: {metrics.pendingWaiterRequests} · Unpaid: {metrics.pendingPayments}
          </p>
        </Card>
      </div>

      {/* Status Summary Strip */}
      <div className="mt-4 grid gap-3 grid-cols-2 sm:grid-cols-4">
        <Card className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-stone-500">Completed / Served</span>
          <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
            {metrics.completedOrders}
          </span>
        </Card>
        <Card className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-stone-500">Cancelled Orders</span>
          <span className="font-mono text-sm font-semibold text-red-700 tabular-nums">
            {metrics.cancelledOrders}
          </span>
        </Card>
        <Card className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-stone-500">Available Tables</span>
          <span className="font-mono text-sm font-semibold text-stone-900 tabular-nums">
            {metrics.availableTables}
          </span>
        </Card>
        <Card className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-stone-500">Pending Payments</span>
          <span className="font-mono text-sm font-semibold text-amber-700 tabular-nums">
            {metrics.pendingPayments}
          </span>
        </Card>
      </div>

      {/* Analytics Charts */}
      <div className="mt-6">
        {loadingOrders ? (
          <SkeletonRows count={3} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No orders recorded yet"
            description="Once guests scan a table QR code and submit orders, live revenue trends, popular dishes, and category breakdowns will appear here automatically."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Link to="/dashboard/tables">
                  <Button variant="primary" size="sm">
                    <QrCode className="h-4 w-4" />
                    Create Table & QR
                  </Button>
                </Link>
                <Link to="/dashboard/menu">
                  <Button variant="outline" size="sm">
                    <UtensilsCrossed className="h-4 w-4" />
                    Manage Menu
                  </Button>
                </Link>
              </div>
            }
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="p-6 lg:col-span-7">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-stone-900">
                    Daily Verified Sales & Order Volume
                  </h2>
                  <p className="text-xs text-stone-500">Paid collections grouped by date ({tz})</p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6E4DE" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="sales" name="Verified Sales" fill="#131D18" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="orders" name="Orders" fill="#D4AF5A" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-6 lg:col-span-5">
              <h2 className="font-display text-base font-semibold text-stone-900">
                Category Sales Mix
              </h2>
              <p className="text-xs text-stone-500 mb-4">Order subtotal share by menu category</p>
              {categorySalesData.length === 0 ? (
                <p className="py-20 text-center text-xs text-stone-500">No category data in range</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categorySalesData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={88}
                        paddingAngle={3}
                      >
                        {categorySalesData.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0), currency)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-6 lg:col-span-12">
              <h2 className="font-display text-base font-semibold text-stone-900 mb-4">
                Popular Food Items
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {popularItemsData.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between rounded-xl border border-stone-200 p-3.5"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-medium text-stone-900">{item.name}</p>
                      <p className="text-xs text-stone-500 tabular-nums">{item.qty} sold</p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#8E671F] tabular-nums">
                      {formatCurrency(item.revenue, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

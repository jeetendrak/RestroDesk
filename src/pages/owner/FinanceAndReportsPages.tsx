import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, Users, Wallet } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import {
  FoodTypeBadge,
  FoodTypeDot,
  resolveExplicitFoodType,
} from '../../components/common/FoodTypeBadge';
import { Button, Card, EmptyState, SkeletonRows } from '../../components/common/UiPrimitives';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { exportToCsv } from '../../lib/utils/csv';
import { formatCurrency } from '../../lib/utils/currency';
import { formatTimestamp, isSameDayInTimezone } from '../../lib/utils/timezone';
import { listPayments } from '../../services/billingService';
import { listCategories } from '../../services/menuService';
import { listStaffActivity } from '../../services/staffService';
import { listTables } from '../../services/tableService';
import type { FoodType, MenuCategory, PaymentRecord, RestaurantTable, StaffActivity } from '../../types';

export function FinancePage() {
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<'today' | '7d' | '30d' | 'all'>('30d');

  useEffect(() => {
    if (!activeRestaurant?.id) return;
    setLoading(true);
    listPayments(activeRestaurant.id)
      .then(setPayments)
      .catch((err) => showToast('Failed loading finance ledger', 'error', formatReadableFirebaseError(err)))
      .finally(() => setLoading(false));
  }, [activeRestaurant?.id]);

  const tz = activeRestaurant?.timezone || 'Asia/Kolkata';
  const currency = activeRestaurant?.currency || 'INR';

  const scopedPayments = useMemo(() => {
    const now = new Date();
    return payments.filter((p) => {
      if (range === 'all') return true;
      if (range === 'today') return isSameDayInTimezone(p.createdAt, now, tz);
      const diff = (now.getTime() - new Date(p.createdAt).getTime()) / (1000 * 60 * 60 * 24);
      return range === '7d' ? diff <= 7 : diff <= 30;
    });
  }, [payments, range, tz]);

  const ledger = useMemo(() => {
    const now = new Date();
    const paidAll = payments.filter((p) => p.status === 'paid');
    const dailyRevenue = paidAll
      .filter((p) => isSameDayInTimezone(p.createdAt, now, tz))
      .reduce((s, p) => s + p.amount, 0);
    const weeklyRevenue = paidAll
      .filter((p) => (now.getTime() - new Date(p.createdAt).getTime()) / 86400000 <= 7)
      .reduce((s, p) => s + p.amount, 0);
    const monthlyRevenue = paidAll
      .filter((p) => {
        const d = new Date(p.createdAt);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .reduce((s, p) => s + p.amount, 0);

    const paidScoped = scopedPayments.filter((p) => p.status === 'paid');
    const upiCollected = paidScoped.filter((p) => p.method === 'upi').reduce((s, p) => s + p.amount, 0);
    const cashCollected = paidScoped.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amount, 0);
    const cardCollected = paidScoped
      .filter((p) => p.method === 'card_offline')
      .reduce((s, p) => s + p.amount, 0);
    const otherCollected = paidScoped
      .filter((p) => p.method === 'other')
      .reduce((s, p) => s + p.amount, 0);
    const pendingTotal = scopedPayments
      .filter((p) => p.status === 'pending' || p.status === 'unverified')
      .reduce((s, p) => s + p.amount, 0);
    const refundedTotal = scopedPayments
      .filter((p) => p.status === 'refunded')
      .reduce((s, p) => s + p.amount, 0);
    const discountsTotal = paidScoped.reduce((s, p) => s + (p.discountAmount || 0), 0);
    const taxCollected = paidScoped.reduce((s, p) => s + (p.taxAmount || 0), 0);
    const serviceCharges = paidScoped.reduce((s, p) => s + (p.serviceChargeAmount || 0), 0);
    const netCollections = paidScoped.reduce((s, p) => s + p.amount, 0);

    return {
      dailyRevenue,
      weeklyRevenue,
      monthlyRevenue,
      upiCollected,
      cashCollected,
      cardCollected,
      otherCollected,
      pendingTotal,
      refundedTotal,
      discountsTotal,
      taxCollected,
      serviceCharges,
      netCollections,
    };
  }, [payments, scopedPayments, tz]);

  const handleExportCsv = () => {
    exportToCsv(
      `${activeRestaurant?.slug || 'restaurant'}-finance-${range}.csv`,
      ['Payment ID', 'Bill / Order #', 'Session ID', 'Table', 'Method', 'Status', 'Amount', 'Tax', 'Service Charge', 'Discount', 'UTR', 'Timestamp'],
      scopedPayments.map((p) => [
        p.id,
        p.billNumber || p.orderNumber,
        p.sessionCode || '',
        p.tableNumber,
        p.method === 'card_offline' ? 'card' : p.method,
        p.status,
        p.amount,
        p.taxAmount,
        p.serviceChargeAmount,
        p.discountAmount,
        p.upiReferenceId || '',
        formatTimestamp(p.createdAt, tz),
      ]),
    );
  };

  return (
    <DashboardLayout
      title="Finance & Collections"
      actions={
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1">
            {(['today', '7d', '30d', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium uppercase ${
                  range === r ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={scopedPayments.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      }
    >
      {loading ? (
        <SkeletonRows count={4} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <p className="text-xs text-stone-500">Net Verified Collections ({range.toUpperCase()})</p>
              <p className="mt-2 font-mono text-2xl font-bold text-stone-900 tabular-nums">
                {formatCurrency(ledger.netCollections, currency)}
              </p>
              <p className="mt-1 text-xs text-stone-500">Excludes pending/unverified</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs text-stone-500">Today / Weekly / Monthly</p>
              <p className="mt-2 font-mono text-lg font-bold text-stone-900 tabular-nums">
                {formatCurrency(ledger.dailyRevenue, currency)}
              </p>
              <p className="mt-1 text-xs text-stone-500 tabular-nums">
                7D: {formatCurrency(ledger.weeklyRevenue, currency)} · Mo: {formatCurrency(ledger.monthlyRevenue, currency)}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs text-stone-500">Payment Method Split</p>
              <p className="mt-2 font-mono text-sm font-semibold text-stone-900 tabular-nums">
                UPI: {formatCurrency(ledger.upiCollected, currency)}
              </p>
              <p className="mt-1 font-mono text-xs text-stone-600 tabular-nums">
                Cash: {formatCurrency(ledger.cashCollected, currency)} · Card: {formatCurrency(ledger.cardCollected, currency)}
                {ledger.otherCollected > 0 ? ` · Other: ${formatCurrency(ledger.otherCollected, currency)}` : ''}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs text-stone-500">Unverified / Pending & Refunds</p>
              <p className="mt-2 font-mono text-lg font-bold text-amber-700 tabular-nums">
                {formatCurrency(ledger.pendingTotal, currency)}
              </p>
              <p className="mt-1 font-mono text-xs text-stone-500 tabular-nums">
                Refunds: {formatCurrency(ledger.refundedTotal, currency)}
              </p>
            </Card>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-4 flex items-center justify-between">
              <span className="text-xs text-stone-500">Tax / GST Collected</span>
              <span className="font-mono text-sm font-semibold tabular-nums">
                {formatCurrency(ledger.taxCollected, currency)}
              </span>
            </Card>
            <Card className="p-4 flex items-center justify-between">
              <span className="text-xs text-stone-500">Service Charges</span>
              <span className="font-mono text-sm font-semibold tabular-nums">
                {formatCurrency(ledger.serviceCharges, currency)}
              </span>
            </Card>
            <Card className="p-4 flex items-center justify-between">
              <span className="text-xs text-stone-500">Authorized Discounts</span>
              <span className="font-mono text-sm font-semibold tabular-nums">
                {formatCurrency(ledger.discountsTotal, currency)}
              </span>
            </Card>
          </div>

          {scopedPayments.length === 0 && (
            <EmptyState
              icon={<Wallet className="h-6 w-6" />}
              title="No verified transactions in this date range"
              description="Verified UPI, cash, and card settlements will populate this financial ledger automatically."
            />
          )}
        </div>
      )}
    </DashboardLayout>
  );
}

export function ReportsPage() {
  const { activeRestaurant } = useRestaurant();
  const [reportType, setReportType] = useState<
    'sales' | 'orders' | 'items' | 'categories' | 'tables' | 'payments' | 'staff'
  >('sales');
  const [itemFoodTypeFilter, setItemFoodTypeFilter] = useState<'all' | FoodType>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [activities, setActivities] = useState<StaffActivity[]>([]);

  const { orders } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 300,
  });

  useEffect(() => {
    if (!activeRestaurant?.id) return;
    void Promise.all([
      listCategories(activeRestaurant.id),
      listTables(activeRestaurant.id),
      listPayments(activeRestaurant.id),
      listStaffActivity(activeRestaurant.id),
    ]).then(([c, t, p, a]) => {
      setCategories(c);
      setTables(t);
      setPayments(p);
      setActivities(a);
    });
  }, [activeRestaurant?.id]);

  const inRange = (iso: string) => {
    const d = iso.slice(0, 10);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const currency = activeRestaurant?.currency || 'INR';
  const tz = activeRestaurant?.timezone || 'Asia/Kolkata';

  const scopedOrders = useMemo(() => orders.filter((o) => inRange(o.createdAt)), [orders, fromDate, toDate]);
  const scopedPayments = useMemo(
    () => payments.filter((p) => inRange(p.createdAt)),
    [payments, fromDate, toDate],
  );

  const itemReport = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; foodType: FoodType | null; qty: number; revenue: number }
    >();
    for (const o of scopedOrders) {
      if (o.status === 'cancelled') continue;
      for (const i of o.items) {
        const resolved = resolveExplicitFoodType(i.foodType);
        const key = `${i.name}::${resolved ?? 'unclassified'}`;
        const curr = map.get(key) ?? {
          key,
          name: i.name,
          foodType: resolved,
          qty: 0,
          revenue: 0,
        };
        curr.qty += i.quantity;
        curr.revenue += i.lineTotal;
        map.set(key, curr);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [scopedOrders]);

  const filteredItemReport = useMemo(() => {
    if (itemFoodTypeFilter === 'all') return itemReport;
    return itemReport.filter((r) => r.foodType === itemFoodTypeFilter);
  }, [itemReport, itemFoodTypeFilter]);

  const itemReportTotals = useMemo(() => {
    return filteredItemReport.reduce(
      (acc, r) => ({
        distinctItems: acc.distinctItems + 1,
        qtySold: acc.qtySold + r.qty,
        salesAmount: acc.salesAmount + r.revenue,
      }),
      { distinctItems: 0, qtySold: 0, salesAmount: 0 },
    );
  }, [filteredItemReport]);

  const categoryReport = useMemo(() => {
    const names = new Map(categories.map((c) => [c.id, c.name]));
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of scopedOrders) {
      if (o.status === 'cancelled') continue;
      for (const i of o.items) {
        const cName = names.get(i.categoryId) || 'Uncategorized';
        const curr = map.get(cName) ?? { name: cName, qty: 0, revenue: 0 };
        curr.qty += i.quantity;
        curr.revenue += i.lineTotal;
        map.set(cName, curr);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [scopedOrders, categories]);

  const tableReport = useMemo(() => {
    return tables.map((t) => {
      const tOrders = scopedOrders.filter((o) => o.tableId === t.id && o.status !== 'cancelled');
      return {
        tableNumber: t.tableNumber,
        name: t.name,
        orders: tOrders.length,
        revenue: tOrders.reduce((s, o) => s + o.totalAmount, 0),
      };
    });
  }, [tables, scopedOrders]);

  const handleDownload = () => {
    if (reportType === 'items') {
      exportToCsv(
        `food-item-report-${itemFoodTypeFilter}.csv`,
        ['Food Item', 'Food Type', 'Quantity Sold', 'Revenue'],
        filteredItemReport.map((r) => [
          r.name,
          r.foodType === 'veg' ? 'Vegetarian' : r.foodType === 'nonVeg' ? 'Non-Vegetarian' : 'Unclassified',
          r.qty,
          r.revenue,
        ]),
      );
    } else if (reportType === 'categories') {
      exportToCsv(
        'category-report.csv',
        ['Category', 'Items Sold', 'Revenue'],
        categoryReport.map((r) => [r.name, r.qty, r.revenue]),
      );
    } else if (reportType === 'tables') {
      exportToCsv(
        'table-utilisation-report.csv',
        ['Table #', 'Name', 'Orders', 'Order Value'],
        tableReport.map((r) => [r.tableNumber, r.name, r.orders, r.revenue]),
      );
    } else if (reportType === 'payments') {
      exportToCsv(
        'payment-report.csv',
        ['Bill / Order #', 'Session ID', 'Table', 'Method', 'Status', 'Amount', 'UTR', 'Date'],
        scopedPayments.map((p) => [
          p.billNumber || p.orderNumber,
          p.sessionCode || '',
          p.tableNumber,
          p.method === 'card_offline' ? 'card' : p.method,
          p.status,
          p.amount,
          p.upiReferenceId || '',
          formatTimestamp(p.createdAt, tz),
        ]),
      );
    } else if (reportType === 'staff') {
      exportToCsv(
        'staff-activity-report.csv',
        ['Actor', 'Action', 'Details', 'Timestamp'],
        activities.filter((a) => inRange(a.createdAt)).map((a) => [
          a.actorName,
          a.action,
          a.details,
          formatTimestamp(a.createdAt, tz),
        ]),
      );
    } else {
      exportToCsv(
        `${reportType}-report.csv`,
        ['Order #', 'Session ID', 'Table', 'Status', 'Payment', 'Subtotal', 'Tax', 'Total', 'Date'],
        scopedOrders.map((o) => [
          o.orderNumber,
          o.sessionCode || '',
          o.tableNumber,
          o.status,
          o.paymentStatus,
          o.subtotal,
          o.gstAmount,
          o.totalAmount,
          formatTimestamp(o.createdAt, tz),
        ]),
      );
    }
  };

  return (
    <DashboardLayout
      title="Reports & Exports"
      actions={
        <Button variant="outline" size="sm" onClick={handleDownload}>
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1">
          {([
            { id: 'sales', label: 'Sales' },
            { id: 'orders', label: 'Orders' },
            { id: 'items', label: 'Food Items' },
            { id: 'categories', label: 'Categories' },
            { id: 'tables', label: 'Tables' },
            { id: 'payments', label: 'Payments' },
            { id: 'staff', label: 'Staff Activity' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportType(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                reportType === t.id ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-1.5"
          />
          <span className="text-stone-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-1.5"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        {(reportType === 'sales' || reportType === 'orders') && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Session ID</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {scopedOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono font-semibold">#{o.orderNumber}</td>
                    <td className="px-4 py-3 font-mono text-stone-600">{o.sessionCode || '—'}</td>
                    <td className="px-4 py-3">Table {o.tableNumber}</td>
                    <td className="px-4 py-3 capitalize">{o.status}</td>
                    <td className="px-4 py-3 capitalize">{o.paymentStatus}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatCurrency(o.totalAmount, currency)}
                    </td>
                    <td className="px-4 py-3 text-stone-500">{formatTimestamp(o.createdAt, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'items' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-stone-50/60 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setItemFoodTypeFilter('all')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    itemFoodTypeFilter === 'all'
                      ? 'border-[#131D18] bg-[#131D18] text-white'
                      : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  All Items
                </button>
                <button
                  type="button"
                  onClick={() => setItemFoodTypeFilter('veg')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    itemFoodTypeFilter === 'veg'
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600/30'
                      : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <FoodTypeDot foodType="veg" size="sm" />
                  Vegetarian Items
                </button>
                <button
                  type="button"
                  onClick={() => setItemFoodTypeFilter('nonVeg')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    itemFoodTypeFilter === 'nonVeg'
                      ? 'border-red-700 bg-red-50 text-red-900 ring-1 ring-red-600/30'
                      : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <FoodTypeDot foodType="nonVeg" size="sm" />
                  Non-Vegetarian Items
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="text-stone-600">
                  Items Sold: <strong className="font-mono text-stone-900">{itemReportTotals.distinctItems}</strong>
                </span>
                <span className="text-stone-600">
                  Total Qty Sold: <strong className="font-mono text-stone-900">{itemReportTotals.qtySold}</strong>
                </span>
                <span className="text-stone-600">
                  Total Sales:{' '}
                  <strong className="font-mono text-stone-900 tabular-nums">
                    {formatCurrency(itemReportTotals.salesAmount, currency)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                  <tr>
                    <th className="px-4 py-3">Food Item</th>
                    <th className="px-4 py-3">Food Type</th>
                    <th className="px-4 py-3 text-right">Qty Sold</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredItemReport.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                        No food items match this classification filter for the selected date range.
                      </td>
                    </tr>
                  ) : (
                    filteredItemReport.map((r) => (
                      <tr key={r.key}>
                        <td className="px-4 py-3 font-medium text-stone-900">{r.name}</td>
                        <td className="px-4 py-3">
                          <FoodTypeBadge foodType={r.foodType} size="sm" />
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{r.qty}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {formatCurrency(r.revenue, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {reportType === 'categories' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Qty Sold</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {categoryReport.map((r) => (
                  <tr key={r.name}>
                    <td className="px-4 py-3 font-medium">{r.name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.qty}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatCurrency(r.revenue, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'tables' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Order Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {tableReport.map((r) => (
                  <tr key={r.tableNumber}>
                    <td className="px-4 py-3 font-medium">{r.name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.orders}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatCurrency(r.revenue, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'payments' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-4 py-3">Bill / Order #</th>
                  <th className="px-4 py-3">Session ID</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {scopedPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-semibold">#{p.billNumber || p.orderNumber}</td>
                    <td className="px-4 py-3 font-mono text-stone-600">{p.sessionCode || '—'}</td>
                    <td className="px-4 py-3 uppercase">
                      {p.method === 'card_offline' ? 'Card' : p.method}
                    </td>
                    <td className="px-4 py-3 capitalize">{p.status}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="px-4 py-3 text-stone-500">{formatTimestamp(p.createdAt, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'staff' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {activities.filter((a) => inRange(a.createdAt)).map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-medium">{a.actorName}</td>
                    <td className="px-4 py-3 font-mono text-stone-600">{a.action}</td>
                    <td className="px-4 py-3">{a.details}</td>
                    <td className="px-4 py-3 text-stone-500">{formatTimestamp(a.createdAt, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {scopedOrders.length === 0 && reportType !== 'staff' && (
          <div className="p-10 text-center text-xs text-stone-500">
            <BarChart3 className="mx-auto h-6 w-6 text-stone-300 mb-2" />
            No database records match the selected date range.
          </div>
        )}
      </Card>
    </DashboardLayout>
  );
}

export function CustomersPage() {
  const { activeRestaurant } = useRestaurant();
  const { orders, loading } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 250,
  });

  const diners = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; phone: string; orders: number; spend: number; lastVisit: string }
    >();
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const key = o.customerPhone || o.customerName || o.customerUid;
      const curr = map.get(key) ?? {
        key,
        name: o.customerName || `Guest (${o.customerUid.slice(0, 6)})`,
        phone: o.customerPhone || '—',
        orders: 0,
        spend: 0,
        lastVisit: o.createdAt,
      };
      curr.orders += 1;
      curr.spend += o.totalAmount;
      if (o.createdAt > curr.lastVisit) curr.lastVisit = o.createdAt;
      map.set(key, curr);
    }
    return Array.from(map.values()).sort((a, b) => b.spend - a.spend);
  }, [orders]);

  const currency = activeRestaurant?.currency || 'INR';
  const tz = activeRestaurant?.timezone || 'Asia/Kolkata';

  return (
    <DashboardLayout title="Customers">
      {loading ? (
        <SkeletonRows count={4} />
      ) : diners.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No diner profiles yet"
          description="Guest order histories and visit summaries are compiled automatically as tables place orders."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Guest</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium text-right">Orders</th>
                  <th className="px-4 py-3 font-medium text-right">Total Spend</th>
                  <th className="px-4 py-3 font-medium">Last Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {diners.map((d) => (
                  <tr key={d.key}>
                    <td className="px-4 py-3.5 font-medium text-stone-900">{d.name}</td>
                    <td className="px-4 py-3.5 font-mono text-stone-600">{d.phone}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">{d.orders}</td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">
                      {formatCurrency(d.spend, currency)}
                    </td>
                    <td className="px-4 py-3.5 text-stone-500">{formatTimestamp(d.lastVisit, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </DashboardLayout>
  );
}

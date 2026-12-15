import React, { useMemo, useState } from 'react';
import { ClipboardList, Pencil, Search } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonRows,
  StatusText,
} from '../../components/common/UiPrimitives';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { formatCurrency } from '../../lib/utils/currency';
import { formatTimestamp } from '../../lib/utils/timezone';
import { updateOrderByStaff, updateOrderStatus } from '../../services/orderService';
import type { Order, OrderStatus } from '../../types';

const STATUS_FLOW: OrderStatus[] = [
  'new',
  'accepted',
  'preparing',
  'ready',
  'served',
  'completed',
  'cancelled',
];

export function OrdersPage() {
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editDiscount, setEditDiscount] = useState(0);
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState<OrderStatus>('new');
  const [saving, setSaving] = useState(false);

  const { orders, loading } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 200,
  });

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.tableNumber.toLowerCase().includes(q) ||
          (o.customerName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    if (!activeRestaurant) return;
    try {
      await updateOrderStatus(activeRestaurant.id, order.id, nextStatus);
      showToast(`Order #${order.orderNumber} marked ${nextStatus}`, 'success');
    } catch (err) {
      showToast('Status update failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const openEditModal = (order: Order) => {
    setEditingOrder(order);
    setEditDiscount(order.discountAmount || 0);
    setEditNotes(order.notes || '');
    setEditStatus(order.status);
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !editingOrder) return;
    setSaving(true);
    try {
      await updateOrderByStaff(activeRestaurant.id, editingOrder, {
        discountAmount: Number(editDiscount) || 0,
        notes: editNotes.trim(),
        status: editStatus,
      });
      showToast(`Order #${editingOrder.orderNumber} updated`, 'success');
      setEditingOrder(null);
    } catch (err) {
      showToast('Failed to update order', 'error', formatReadableFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const currency = activeRestaurant?.currency || 'INR';
  const tz = activeRestaurant?.timezone || 'Asia/Kolkata';

  return (
    <DashboardLayout title="Orders">
      <div className="mb-5 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone-400" />
          <input
            type="text"
            placeholder="Search by order #, table #, or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-[#A87C28] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-stone-200 bg-stone-100 p-1">
          {(['all', 'new', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap ${
                  statusFilter === st ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                {st}
              </button>
            ),
          )}
        </div>
      </div>

      {loading ? (
        <SkeletonRows count={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="No orders match this view"
          description="Live table orders appear here automatically as soon as guests submit from their phones."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Table</th>
                  <th className="px-4 py-3 font-medium">Items</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filtered.map((order) => (
                  <tr key={order.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3.5 font-mono font-semibold text-stone-900">
                      #{order.orderNumber}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-stone-800">
                      Table {order.tableNumber}
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="truncate text-stone-700">
                        {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                      </p>
                      {order.notes && (
                        <p className="truncate text-[11px] italic text-stone-500">{order.notes}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-stone-500 whitespace-nowrap">
                      {formatTimestamp(order.createdAt, tz)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">
                      {formatCurrency(order.totalAmount, currency)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusText status={order.paymentStatus} />
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={order.status}
                        onChange={(e) =>
                          void handleStatusChange(order, e.target.value as OrderStatus)
                        }
                        className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium capitalize"
                      >
                        {STATUS_FLOW.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditModal(order)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(editingOrder)}
        onClose={() => setEditingOrder(null)}
        title={`Staff Order Edit · #${editingOrder?.orderNumber || ''}`}
        subtitle="Adjust discount, status, or kitchen notes."
      >
        {editingOrder && (
          <form onSubmit={handleSaveStaffEdit} className="space-y-4">
            <Select
              label="Order Status"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
            >
              {STATUS_FLOW.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>
            <Input
              label={`Authorized Discount (${currency})`}
              type="number"
              min={0}
              max={editingOrder.subtotal}
              step="0.5"
              value={editDiscount}
              onChange={(e) => setEditDiscount(Number(e.target.value))}
            />
            <Input
              label="Staff / Kitchen Notes"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingOrder(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </DashboardLayout>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, ExternalLink, Pencil, Plus, QrCode, Receipt, RefreshCw, Table2, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { FoodTypeBadge } from '../../components/common/FoodTypeBadge';
import { QrCodeDisplay } from '../../components/common/QrCodeDisplay';
import { RestaurantLogo } from '../../components/common/RestaurantLogo';
import {
  Button,
  Card,
  ConfirmDialog,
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
import { useRealtimeTableSessions } from '../../hooks/useRealtimeTableSessions';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { formatCurrency } from '../../lib/utils/currency';
import { formatTimestamp } from '../../lib/utils/timezone';
import {
  createTable,
  deleteTable,
  listTables,
  regenerateTableToken,
  updateTable,
} from '../../services/tableService';
import type { RestaurantTable, TableSession, TableStatus } from '../../types';

function buildTableQrUrl(slug: string, tableCode: string, token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/r/${slug}/t/${tableCode}?token=${token}`;
}

export function TablesPage() {
  const { activeRestaurant, permissions } = useRestaurant();
  const { showToast } = useToast();
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RestaurantTable | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RestaurantTable | null>(null);
  const [inspectingSession, setInspectingSession] = useState<TableSession | null>(null);

  const [tableNumber, setTableNumber] = useState('');
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(4);
  const [location, setLocation] = useState('Main Dining');
  const [status, setStatus] = useState<TableStatus>('available');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const { orders } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 150,
  });

  const { sessions } = useRealtimeTableSessions({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 120,
  });

  const load = async () => {
    if (!activeRestaurant) return;
    setLoading(true);
    try {
      setTables(await listTables(activeRestaurant.id));
    } catch (err) {
      showToast('Failed to load tables', 'error', formatReadableFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [activeRestaurant?.id]);

  // Map each table to its active OPEN session only (closed sessions never show as active)
  const openSessionByTableId = useMemo(() => {
    const map = new Map<string, TableSession>();
    for (const sess of sessions) {
      if (sess.status === 'open' && sess.billingStatus !== 'paid' && !map.has(sess.tableId)) {
        map.set(sess.tableId, sess);
      }
    }
    return map;
  }, [sessions]);

  const inspectingOrders = useMemo(() => {
    if (!inspectingSession) return [];
    const idSet = new Set(inspectingSession.orderIds || []);
    return orders
      .filter((o) => idSet.has(o.id) || o.sessionId === inspectingSession.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [inspectingSession, orders]);

  const openNew = () => {
    setEditing(null);
    const nextNum = String(tables.length + 1).padStart(2, '0');
    setTableNumber(nextNum);
    setName(`Table ${nextNum}`);
    setCapacity(4);
    setLocation('Main Dining');
    setStatus('available');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (t: RestaurantTable) => {
    setEditing(t);
    setTableNumber(t.tableNumber);
    setName(t.name);
    setCapacity(t.capacity);
    setLocation(t.location);
    setStatus(t.status);
    setIsActive(t.isActive);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant) return;
    setSaving(true);
    try {
      if (editing) {
        await updateTable(activeRestaurant.id, editing, {
          tableNumber: tableNumber.trim(),
          name: name.trim(),
          capacity: Number(capacity) || 2,
          location: location.trim(),
          status,
          isActive,
        });
        showToast('Table updated', 'success');
      } else {
        await createTable(activeRestaurant.id, {
          tableNumber: tableNumber.trim(),
          name: name.trim(),
          capacity: Number(capacity) || 2,
          location: location.trim(),
          status,
          isActive,
        });
        showToast('Table & QR code created', 'success');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast('Failed to save table', 'error', formatReadableFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!activeRestaurant || !deleteTarget) return;
    try {
      await deleteTable(activeRestaurant.id, deleteTarget);
      showToast('Table removed', 'success');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast('Delete failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const currency = activeRestaurant?.currency || 'INR';
  const tz = activeRestaurant?.timezone || 'Asia/Kolkata';

  return (
    <DashboardLayout
      title="Tables"
      actions={
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" />
          Add Table
        </Button>
      }
    >
      {loading ? (
        <SkeletonRows count={4} />
      ) : tables.length === 0 ? (
        <EmptyState
          icon={<Table2 className="h-6 w-6" />}
          title="No dining tables configured"
          description="Create tables to generate unique, tamper-proof QR codes for guest ordering."
          action={<Button onClick={openNew}>Add First Table</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((t) => {
            const activeSession = openSessionByTableId.get(t.id) || null;
            const sessionOrders = activeSession
              ? orders.filter(
                  (o) =>
                    o.status !== 'cancelled' &&
                    (o.sessionId === activeSession.id ||
                      (activeSession.orderIds || []).includes(o.id)),
                )
              : [];
            const liveOrderCount = activeSession
              ? Math.max(activeSession.orderCount, sessionOrders.length)
              : 0;
            const liveSessionTotal =
              sessionOrders.length > 0
                ? sessionOrders.reduce((s, o) => s + o.totalAmount, 0)
                : activeSession?.totalAmount || 0;
            const displayStatus = !t.isActive
              ? 'cancelled'
              : activeSession
                ? 'occupied'
                : t.status === 'occupied'
                  ? 'available'
                  : t.status;
            const qrUrl = activeRestaurant
              ? buildTableQrUrl(activeRestaurant.slug, t.tableCode, t.qrToken)
              : '';

            return (
              <Card key={t.id} className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs text-stone-400">
                        {t.location || 'Dining'} · {t.capacity} seats
                      </p>
                      <h3 className="mt-0.5 font-display text-lg font-semibold text-stone-900">
                        {t.name}
                      </h3>
                    </div>
                    <StatusText status={displayStatus} />
                  </div>

                  {activeSession ? (
                    <div className="mt-3 rounded-xl border border-amber-200/70 bg-[#FAF7F0] p-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-stone-900">
                          {activeSession.sessionCode}
                        </span>
                        <StatusText status={activeSession.billingStatus} />
                      </div>
                      <div className="flex items-center justify-between text-stone-600">
                        <span>
                          {liveOrderCount} order{liveOrderCount === 1 ? '' : 's'}
                        </span>
                        <span className="font-mono font-semibold text-stone-900 tabular-nums">
                          {formatCurrency(liveSessionTotal, currency)}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500">
                        Started {formatTimestamp(activeSession.startedAt, tz)}
                      </p>
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setInspectingSession(activeSession)}
                          className="inline-flex items-center gap-1 font-semibold text-[#131D18] hover:underline"
                        >
                          <ClipboardList className="h-3.5 w-3.5" />
                          View Session & Orders
                        </button>
                        {permissions.canAccessBilling && (
                          <Link
                            to={`/dashboard/billing?sessionId=${activeSession.id}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#8E671F] hover:underline"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Billing
                          </Link>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-xl bg-stone-50 px-3 py-2.5 text-xs text-stone-500">
                      No active dining session · Ready for next guest
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                  <a
                    href={qrUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E671F] hover:underline"
                  >
                    Open Customer Menu
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(t)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(t)}
                      className="text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Inspect Active Table Session Modal */}
      <Modal
        open={Boolean(inspectingSession)}
        onClose={() => setInspectingSession(null)}
        title={`Active Session · ${inspectingSession?.tableName || ''}`}
        subtitle={
          inspectingSession
            ? `Session ${inspectingSession.sessionCode} · Started ${formatTimestamp(inspectingSession.startedAt, tz)}`
            : ''
        }
        maxWidth="max-w-xl"
      >
        {inspectingSession && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF7F0] p-3 text-xs">
              <div>
                <p className="text-stone-500">Billing Status</p>
                <div className="mt-0.5">
                  <StatusText status={inspectingSession.billingStatus} />
                </div>
              </div>
              <div className="text-right">
                <p className="text-stone-500">Session Total</p>
                <p className="font-mono text-base font-bold text-stone-900 tabular-nums">
                  {formatCurrency(
                    inspectingOrders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.totalAmount, 0) ||
                      inspectingSession.totalAmount,
                    currency,
                  )}
                </p>
              </div>
            </div>

            {inspectingOrders.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500">
                Loading orders in this session...
              </p>
            ) : (
              <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                {inspectingOrders.map((ord) => (
                  <div key={ord.id} className="p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-stone-900">#{ord.orderNumber}</span>
                      <div className="flex items-center gap-2.5">
                        <StatusText status={ord.status} />
                        <span className="font-mono font-semibold text-stone-900 tabular-nums">
                          {formatCurrency(ord.totalAmount, currency)}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1 text-stone-700">
                      {ord.items.map((i, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <FoodTypeBadge foodType={i.foodType} size="sm" />
                          <span>
                            {i.quantity}x {i.name}
                            {i.selectedVariant ? ` (${i.selectedVariant.name})` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-stone-400">
                      {formatTimestamp(ord.createdAt, tz)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setInspectingSession(null)}>
                Close
              </Button>
              {permissions.canAccessBilling && (
                <Link to={`/dashboard/billing?sessionId=${inspectingSession.id}`}>
                  <Button type="button" variant="primary">
                    <Receipt className="h-3.5 w-3.5" />
                    Open Consolidated Billing
                  </Button>
                </Link>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Table' : 'Add Table'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Table Number"
              required
              placeholder="01"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
            />
            <Input
              label="Display Name"
              required
              placeholder="Table 01"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Seating Capacity"
              type="number"
              min={1}
              max={40}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
            />
            <Input
              label="Location / Zone"
              placeholder="Patio, Window, Main Hall"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <Select
            label="Table Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as TableStatus)}
          >
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
            <option value="reserved">Reserved</option>
            <option value="cleaning">Cleaning</option>
          </Select>
          <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[#131D18]"
            />
            QR ordering enabled for this table
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Table'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete table?"
        message={`Deleting "${deleteTarget?.name}" immediately invalidates its QR code.`}
        confirmLabel="Delete Table"
      />
    </DashboardLayout>
  );
}

export function QrCodesPage() {
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);

  const load = async () => {
    if (!activeRestaurant) return;
    setLoading(true);
    try {
      setTables(await listTables(activeRestaurant.id));
    } catch (err) {
      showToast('Failed to load QR codes', 'error', formatReadableFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [activeRestaurant?.id]);

  const handleRegenerate = async (table: RestaurantTable) => {
    if (!activeRestaurant) return;
    setWorkingId(table.id);
    try {
      await regenerateTableToken(activeRestaurant.id, table);
      showToast(`Regenerated QR token for ${table.name}`, 'success', 'Previous QR prints are now invalid.');
      await load();
    } catch (err) {
      showToast('Token regeneration failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setWorkingId(null);
    }
  };

  const handleToggleActive = async (table: RestaurantTable) => {
    if (!activeRestaurant) return;
    setWorkingId(table.id);
    try {
      await updateTable(activeRestaurant.id, table, { isActive: !table.isActive });
      showToast(table.isActive ? 'QR deactivated' : 'QR reactivated', 'info');
      await load();
    } catch (err) {
      showToast('Update failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <DashboardLayout title="Table QR Codes">
      {loading ? (
        <SkeletonRows count={4} />
      ) : tables.length === 0 ? (
        <EmptyState
          icon={<QrCode className="h-6 w-6" />}
          title="No tables available"
          description="Add tables in the Tables section first to generate printable QR codes."
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((t) => {
            const url = activeRestaurant
              ? buildTableQrUrl(activeRestaurant.slug, t.tableCode, t.qrToken)
              : '';
            return (
              <Card key={t.id} className="p-6 flex flex-col items-center text-center">
                <div className="w-full flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5 min-w-0 text-left">
                    <RestaurantLogo
                      logoUrl={activeRestaurant?.logoUrl}
                      name={activeRestaurant?.name}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-semibold text-stone-900">
                        {t.name}
                      </h3>
                      <p className="truncate text-xs text-stone-500">{t.location || 'Dining'}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold ${
                      t.isActive ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {t.isActive ? 'Active QR' : 'Deactivated'}
                  </span>
                </div>

                <QrCodeDisplay
                  value={url}
                  restaurantName={activeRestaurant?.name}
                  tableLabel={
                    t.name.toLowerCase().includes(t.tableNumber.toLowerCase())
                      ? t.name
                      : `${t.name} (Table ${t.tableNumber})`
                  }
                  locationLabel={t.location}
                  subtitle="Scan to view menu, order & pay via UPI"
                  logoUrl={activeRestaurant?.logoUrl}
                  size={190}
                  showActions
                  downloadFilename={`${activeRestaurant?.slug || 'table'}-${t.tableCode}.png`}
                />

                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#8E671F] hover:underline"
                >
                  Test Table QR Link
                  <ExternalLink className="h-3 w-3" />
                </a>

                <div className="mt-4 w-full grid grid-cols-2 gap-2 border-t border-stone-100 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleRegenerate(t)}
                    disabled={workingId === t.id}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Regenerate
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleToggleActive(t)}
                    disabled={workingId === t.id}
                  >
                    {t.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}

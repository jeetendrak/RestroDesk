import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileDown, Printer, QrCode, Receipt, Split, XCircle } from 'lucide-react';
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
import { QrCodeDisplay } from '../../components/common/QrCodeDisplay';
import { useAuth } from '../../contexts/AuthContext';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { formatCurrency, roundMoney } from '../../lib/utils/currency';
import { downloadOrderInvoicePdf } from '../../lib/utils/pdf';
import { formatTimestamp } from '../../lib/utils/timezone';
import { buildUpiUri } from '../../lib/utils/upi';
import {
  listPayments,
  recordStaffPayment,
  verifyOrUpdatePayment,
} from '../../services/billingService';
import { updateOrderByStaff } from '../../services/orderService';
import type { Order, PaymentMethod, PaymentRecord, PaymentStatus } from '../../types';

export function BillingPage() {
  const { user } = useAuth();
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loadingPay, setLoadingPay] = useState(true);
  const [tab, setTab] = useState<'open' | 'unverified' | 'history'>('open');

  // Checkout / Split Modal
  const [checkoutOrder, setCheckoutOrder] = useState<Order | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [splitCount, setSplitCount] = useState(1);
  const [discountInput, setDiscountInput] = useState(0);
  const [upiRef, setUpiRef] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { orders, loading: loadingOrders } = useRealtimeOrders({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 200,
  });

  const loadPayments = async () => {
    if (!activeRestaurant) return;
    setLoadingPay(true);
    try {
      setPayments(await listPayments(activeRestaurant.id));
    } catch (err) {
      showToast('Failed to load payment records', 'error', formatReadableFirebaseError(err));
    } finally {
      setLoadingPay(false);
    }
  };

  useEffect(() => {
    void loadPayments();
  }, [activeRestaurant?.id]);

  const unverifiedPayments = useMemo(
    () => payments.filter((p) => p.status === 'unverified'),
    [payments],
  );

  const openOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          (o.paymentStatus === 'pending' ||
            o.paymentStatus === 'unverified' ||
            o.paymentStatus === 'partially_paid'),
      ),
    [orders],
  );

  const openCheckout = (order: Order) => {
    setCheckoutOrder(order);
    setMethod('upi');
    setPaymentStatus('paid');
    setSplitCount(1);
    setDiscountInput(order.discountAmount || 0);
    setUpiRef('');
    setNotes('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !checkoutOrder || !user) return;
    setSubmitting(true);
    try {
      let targetOrder = checkoutOrder;
      if (discountInput !== checkoutOrder.discountAmount) {
        await updateOrderByStaff(activeRestaurant.id, checkoutOrder, {
          discountAmount: Number(discountInput) || 0,
        });
        const subtotal = checkoutOrder.subtotal;
        const discount = Math.min(subtotal, Math.max(0, Number(discountInput) || 0));
        const taxable = roundMoney(subtotal - discount);
        const gst = roundMoney((taxable * (checkoutOrder.gstRateSnapshot || 0)) / 100);
        const sc = roundMoney((taxable * (checkoutOrder.serviceChargeRateSnapshot || 0)) / 100);
        targetOrder = {
          ...checkoutOrder,
          discountAmount: discount,
          gstAmount: gst,
          serviceChargeAmount: sc,
          totalAmount: roundMoney(taxable + gst + sc),
        };
      }

      const amountToRecord =
        paymentStatus === 'partially_paid' && splitCount > 1
          ? roundMoney(targetOrder.totalAmount / splitCount)
          : targetOrder.totalAmount;

      await recordStaffPayment({
        order: targetOrder,
        method,
        amount: amountToRecord,
        splitCount,
        upiReferenceId: upiRef.trim() || undefined,
        status: paymentStatus,
        staffUid: user.uid,
        staffName: user.displayName || user.email || 'Cashier',
        notes: notes.trim() || undefined,
      });

      showToast(`Recorded ${paymentStatus} payment for #${targetOrder.orderNumber}`, 'success');
      setCheckoutOrder(null);
      await loadPayments();
    } catch (err) {
      showToast('Payment recording failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = async (payment: PaymentRecord, newStatus: PaymentStatus) => {
    if (!activeRestaurant || !user) return;
    try {
      await verifyOrUpdatePayment({
        restaurantId: activeRestaurant.id,
        payment,
        newStatus,
        staffUid: user.uid,
        staffName: user.displayName || user.email || 'Cashier',
      });
      showToast(`Payment #${payment.orderNumber} marked ${newStatus}`, 'success');
      await loadPayments();
    } catch (err) {
      showToast('Verification failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const currency = activeRestaurant?.currency || 'INR';
  const tz = activeRestaurant?.timezone || 'Asia/Kolkata';

  const previewDiscountedTotal = useMemo(() => {
    if (!checkoutOrder) return 0;
    const disc = Math.min(checkoutOrder.subtotal, Math.max(0, Number(discountInput) || 0));
    const taxable = roundMoney(checkoutOrder.subtotal - disc);
    const gst = roundMoney((taxable * (checkoutOrder.gstRateSnapshot || 0)) / 100);
    const sc = roundMoney((taxable * (checkoutOrder.serviceChargeRateSnapshot || 0)) / 100);
    return roundMoney(taxable + gst + sc);
  }, [checkoutOrder, discountInput]);

  const upiUri =
    checkoutOrder && activeRestaurant?.upiId
      ? buildUpiUri({
          upiId: activeRestaurant.upiId,
          payeeName: activeRestaurant.upiPayeeName || activeRestaurant.name,
          amount: splitCount > 1 ? roundMoney(previewDiscountedTotal / splitCount) : previewDiscountedTotal,
          transactionNote: `Order ${checkoutOrder.orderNumber}`,
          currency,
        })
      : '';

  return (
    <DashboardLayout
      title="Billing & UPI Verification"
      actions={
        <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setTab('open')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === 'open' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            Open Bills ({openOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('unverified')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === 'unverified' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            Verify UPI ({unverifiedPayments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === 'history' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            History ({payments.length})
          </button>
        </div>
      }
    >
      {tab === 'open' && (
        loadingOrders ? (
          <SkeletonRows count={4} />
        ) : openOrders.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-6 w-6" />}
            title="No unpaid bills"
            description="Active table orders awaiting settlement appear here."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {openOrders.map((order) => (
              <Card key={order.id} className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-mono text-xs text-stone-500">
                        Table {order.tableNumber} · #{order.orderNumber}
                      </p>
                      <h3 className="mt-1 font-mono text-xl font-bold text-stone-900 tabular-nums">
                        {formatCurrency(order.totalAmount, currency)}
                      </h3>
                    </div>
                    <StatusText status={order.paymentStatus} />
                  </div>
                  <div className="mt-3 border-t border-stone-100 pt-3 text-xs text-stone-600 space-y-1">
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
                        <span>Service Charge</span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(order.serviceChargeAmount, currency)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-stone-100 flex items-center gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="flex-1"
                    onClick={() => openCheckout(order)}
                  >
                    Settle / Split
                  </Button>
                  {activeRestaurant && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => downloadOrderInvoicePdf(order, activeRestaurant)}
                      title="Download PDF Invoice"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'unverified' && (
        loadingPay ? (
          <SkeletonRows count={3} />
        ) : unverifiedPayments.length === 0 ? (
          <EmptyState
            icon={<QrCode className="h-6 w-6" />}
            title="No unverified UPI submissions"
            description="When guests pay via UPI on their phones and enter their UTR reference, cashiers verify and approve them here."
          />
        ) : (
          <div className="space-y-3">
            {unverifiedPayments.map((pay) => (
              <Card key={pay.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-stone-900">
                      #{pay.orderNumber}
                    </span>
                    <span className="text-xs text-stone-500">Table {pay.tableNumber}</span>
                    <StatusText status={pay.status} />
                  </div>
                  <p className="mt-1 text-xs text-stone-600">
                    UTR Reference: <strong className="font-mono text-stone-900">{pay.upiReferenceId || '—'}</strong>
                    {' · '}Submitted {formatTimestamp(pay.createdAt, tz)}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-lg font-bold text-stone-900 tabular-nums">
                    {formatCurrency(pay.amount, currency)}
                  </span>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => void handleVerifyPayment(pay, 'paid')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verify Paid
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleVerifyPayment(pay, 'pending')}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'history' && (
        loadingPay ? (
          <SkeletonRows count={5} />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-6 w-6" />}
            title="No payment transactions yet"
            description="Recorded cash, card, and verified UPI payments appear in your billing ledger."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50 text-stone-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Order</th>
                    <th className="px-4 py-3 font-medium">Table</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium">UTR / Notes</th>
                    <th className="px-4 py-3 font-medium">Time</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono font-semibold">#{p.orderNumber}</td>
                      <td className="px-4 py-3">Table {p.tableNumber}</td>
                      <td className="px-4 py-3 uppercase font-medium">{p.method}</td>
                      <td className="px-4 py-3 font-mono text-stone-600">{p.upiReferenceId || p.notes || '—'}</td>
                      <td className="px-4 py-3 text-stone-500 whitespace-nowrap">
                        {formatTimestamp(p.createdAt, tz)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        {formatCurrency(p.amount, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={p.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status === 'paid' && (
                          <button
                            type="button"
                            onClick={() => void handleVerifyPayment(p, 'refunded')}
                            className="text-xs font-medium text-red-600 hover:underline"
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      )}

      {/* Checkout & Split Modal */}
      <Modal
        open={Boolean(checkoutOrder)}
        onClose={() => setCheckoutOrder(null)}
        title={`Settle Bill · #${checkoutOrder?.orderNumber || ''}`}
        subtitle={`Table ${checkoutOrder?.tableNumber || ''}`}
        maxWidth="max-w-xl"
      >
        {checkoutOrder && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={`Authorized Discount (${currency})`}
                type="number"
                min={0}
                max={checkoutOrder.subtotal}
                step="0.5"
                value={discountInput}
                onChange={(e) => setDiscountInput(Number(e.target.value))}
              />
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Split Bill Ways
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSplitCount(n)}
                      className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                        splitCount === n
                          ? 'border-[#131D18] bg-[#131D18] text-white'
                          : 'border-stone-200 text-stone-700'
                      }`}
                    >
                      {n === 1 ? 'Full' : `${n}x`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF7F0] p-4 space-y-1 text-xs">
              <div className="flex justify-between font-semibold text-sm text-stone-900">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(previewDiscountedTotal, currency)}
                </span>
              </div>
              {splitCount > 1 && (
                <div className="flex justify-between text-[#8E671F] font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Split className="h-3.5 w-3.5" /> Per Guest Share ({splitCount} ways)
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(roundMoney(previewDiscountedTotal / splitCount), currency)}
                  </span>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Payment Method"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card_offline">Card Terminal (Offline)</option>
              </Select>
              <Select
                label="Payment Status"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
              >
                <option value="paid">Paid (Full)</option>
                <option value="partially_paid">Partially Paid (Split Installment)</option>
                <option value="pending">Pending</option>
              </Select>
            </div>

            {method === 'upi' && upiUri && (
              <div className="flex flex-col items-center rounded-xl border border-stone-200 p-3">
                <QrCodeDisplay value={upiUri} size={140} />
                <p className="mt-2 font-mono text-[11px] text-stone-500">{activeRestaurant?.upiId}</p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="UPI UTR / Receipt Ref (optional)"
                placeholder="435018294012"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
              />
              <Input
                label="Cashier Notes (optional)"
                placeholder="Table settled cleanly"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-100">
              <div className="flex gap-2">
                {activeRestaurant && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => downloadOrderInvoicePdf(checkoutOrder, activeRestaurant)}
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    PDF
                  </Button>
                )}
                <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </Button>
              </div>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Saving...' : 'Confirm & Record Payment'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </DashboardLayout>
  );
}

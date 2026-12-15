import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Printer,
  QrCode,
  Receipt,
  Split,
  XCircle,
} from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { FoodTypeBadge } from '../../components/common/FoodTypeBadge';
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
import { QrCodeDisplay } from '../../components/common/QrCodeDisplay';
import { useAuth } from '../../contexts/AuthContext';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { useRealtimeOrders } from '../../hooks/useRealtimeOrders';
import { useRealtimeTableSessions } from '../../hooks/useRealtimeTableSessions';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { formatCurrency, roundMoney } from '../../lib/utils/currency';
import { downloadConsolidatedBillPdf, downloadOrderInvoicePdf } from '../../lib/utils/pdf';
import { formatTimestamp } from '../../lib/utils/timezone';
import { buildUpiUri } from '../../lib/utils/upi';
import {
  listPayments,
  recordStaffPayment,
  verifyOrUpdatePayment,
} from '../../services/billingService';
import { updateOrderByStaff } from '../../services/orderService';
import {
  buildConsolidatedBillSummary,
  listConsolidatedBills,
  requestConsolidatedBillForSession,
  settleConsolidatedBillTransaction,
} from '../../services/sessionService';
import type {
  ConsolidatedBill,
  Order,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
} from '../../types';

function formatPaymentMethodLabel(method?: PaymentMethod): string {
  if (!method) return '—';
  if (method === 'card_offline') return 'Card';
  if (method === 'upi') return 'UPI';
  if (method === 'cash') return 'Cash';
  return 'Other';
}

export function BillingPage() {
  const { user } = useAuth();
  const { activeRestaurant, permissions } = useRestaurant();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [bills, setBills] = useState<ConsolidatedBill[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [tab, setTab] = useState<'open' | 'unverified' | 'history'>('open');

  // Consolidated Session Settlement Modal
  const [settlingSessionId, setSettlingSessionId] = useState<string | null>(null);
  const [sessionMethod, setSessionMethod] = useState<PaymentMethod>('cash');
  const [sessionDiscountInput, setSessionDiscountInput] = useState(0);
  const [sessionSplitCount, setSessionSplitCount] = useState(1);
  const [sessionUpiRef, setSessionUpiRef] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [ackPreparing, setAckPreparing] = useState(false);
  const [generatingBill, setGeneratingBill] = useState(false);
  const [confirmMarkPaidOpen, setConfirmMarkPaidOpen] = useState(false);
  const [settling, setSettling] = useState(false);

  // Verify UPI Confirmation
  const [pendingUpiVerify, setPendingUpiVerify] = useState<PaymentRecord | null>(null);
  const [verifyingUpi, setVerifyingUpi] = useState(false);

  // Refund Confirmation
  const [pendingRefund, setPendingRefund] = useState<PaymentRecord | null>(null);
  const [refunding, setRefunding] = useState(false);

  // Legacy Single-Order Checkout Modal (for pre-session orders without sessionId)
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
    maxLimit: 250,
  });

  const { sessions, loading: loadingSessions } = useRealtimeTableSessions({
    restaurantId: activeRestaurant?.id,
    enabled: Boolean(activeRestaurant?.id),
    maxLimit: 150,
  });

  const loadBillingRecords = async () => {
    if (!activeRestaurant) return;
    setLoadingRecords(true);
    try {
      const [payList, billList] = await Promise.all([
        listPayments(activeRestaurant.id),
        listConsolidatedBills(activeRestaurant.id),
      ]);
      setPayments(payList);
      setBills(billList);
    } catch (err) {
      showToast('Failed to load billing records', 'error', formatReadableFirebaseError(err));
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    void loadBillingRecords();
  }, [activeRestaurant?.id]);

  const billById = useMemo(() => new Map(bills.map((b) => [b.id, b])), [bills]);
  const billBySessionId = useMemo(() => {
    const map = new Map<string, ConsolidatedBill>();
    for (const b of bills) {
      if (!map.has(b.sessionId)) map.set(b.sessionId, b);
    }
    return map;
  }, [bills]);

  const openSessionEntries = useMemo(() => {
    if (!activeRestaurant) return [];
    return sessions
      .filter((s) => s.status === 'open' && s.billingStatus !== 'paid')
      .map((session) => {
        const idSet = new Set(session.orderIds || []);
        const sessionOrders = orders.filter(
          (o) => o.sessionId === session.id || idSet.has(o.id),
        );
        const existingBill =
          (session.billId ? billById.get(session.billId) : undefined) ||
          billBySessionId.get(session.id) ||
          null;
        const summary = buildConsolidatedBillSummary({
          restaurant: activeRestaurant,
          orders: sessionOrders,
          sessionDiscountAmount: existingBill?.sessionDiscountAmount ?? 0,
        });
        return { session, sessionOrders, existingBill, summary };
      })
      .filter((entry) => entry.summary.eligibleOrders.length > 0);
  }, [activeRestaurant, sessions, orders, billById, billBySessionId]);

  const legacyOpenOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          !o.sessionId &&
          o.status !== 'cancelled' &&
          (o.paymentStatus === 'pending' ||
            o.paymentStatus === 'unverified' ||
            o.paymentStatus === 'partially_paid'),
      ),
    [orders],
  );

  const unverifiedPayments = useMemo(
    () => payments.filter((p) => p.status === 'unverified'),
    [payments],
  );

  // Support deep link from Tables page (?sessionId=SES-...)
  useEffect(() => {
    const requestedSessionId = searchParams.get('sessionId');
    if (!requestedSessionId || openSessionEntries.length === 0) return;
    const match = openSessionEntries.find((e) => e.session.id === requestedSessionId);
    if (match) {
      openSessionSettlement(match.session.id, match.existingBill?.sessionDiscountAmount ?? 0);
      setTab('open');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, openSessionEntries]);

  const activeSettlementEntry = useMemo(() => {
    if (!settlingSessionId || !activeRestaurant) return null;
    const found = openSessionEntries.find((e) => e.session.id === settlingSessionId);
    if (!found) return null;
    const liveSummary = buildConsolidatedBillSummary({
      restaurant: activeRestaurant,
      orders: found.sessionOrders,
      sessionDiscountAmount: sessionDiscountInput,
    });
    return {
      ...found,
      liveSummary,
    };
  }, [settlingSessionId, openSessionEntries, activeRestaurant, sessionDiscountInput]);

  const openSessionSettlement = (sessionId: string, initialDiscount = 0) => {
    setSettlingSessionId(sessionId);
    setSessionMethod('cash');
    setSessionDiscountInput(initialDiscount);
    setSessionSplitCount(1);
    setSessionUpiRef('');
    setSessionNotes('');
    setAckPreparing(false);
    setConfirmMarkPaidOpen(false);
  };

  const handleGenerateBillPreview = async () => {
    if (!activeRestaurant || !activeSettlementEntry) return;
    setGeneratingBill(true);
    try {
      const bill = await requestConsolidatedBillForSession({
        restaurant: activeRestaurant,
        sessionId: activeSettlementEntry.session.id,
        tableToken: activeSettlementEntry.session.tableToken,
        sessionDiscountAmount: sessionDiscountInput,
      });
      showToast(
        `Consolidated Bill ${bill.billNumber} generated`,
        'success',
        `Customer menu now displays ${bill.billNumber}.`,
      );
      await loadBillingRecords();
    } catch (err) {
      showToast('Could not generate bill', 'error', formatReadableFirebaseError(err));
    } finally {
      setGeneratingBill(false);
    }
  };

  const handleDownloadSessionPdf = (
    entry: (typeof openSessionEntries)[number],
    overrideDiscount?: number,
  ) => {
    if (!activeRestaurant) return;
    const summary =
      overrideDiscount !== undefined
        ? buildConsolidatedBillSummary({
            restaurant: activeRestaurant,
            orders: entry.sessionOrders,
            sessionDiscountAmount: overrideDiscount,
          })
        : entry.summary;

    const billDoc: ConsolidatedBill = entry.existingBill
      ? {
          ...entry.existingBill,
          orderIds: summary.orderIds,
          orderNumbers: summary.orderNumbers,
          orderSummaries: summary.orderSummaries,
          items: summary.items,
          subtotal: summary.subtotal,
          orderDiscountAmount: summary.orderDiscountAmount,
          sessionDiscountAmount: summary.sessionDiscountAmount,
          discountAmount: summary.discountAmount,
          gstRateSnapshot: summary.gstRateSnapshot,
          gstAmount: summary.gstAmount,
          serviceChargeRateSnapshot: summary.serviceChargeRateSnapshot,
          serviceChargeAmount: summary.serviceChargeAmount,
          totalAmount: summary.totalAmount,
        }
      : {
          id: entry.session.billId || 'PREVIEW',
          billNumber: entry.session.billNumber || `PREVIEW-${entry.session.sessionCode}`,
          restaurantId: activeRestaurant.id,
          sessionId: entry.session.id,
          sessionCode: entry.session.sessionCode,
          tableId: entry.session.tableId,
          tableNumber: entry.session.tableNumber,
          tableToken: entry.session.tableToken,
          orderIds: summary.orderIds,
          orderNumbers: summary.orderNumbers,
          orderSummaries: summary.orderSummaries,
          items: summary.items,
          subtotal: summary.subtotal,
          orderDiscountAmount: summary.orderDiscountAmount,
          sessionDiscountAmount: summary.sessionDiscountAmount,
          discountAmount: summary.discountAmount,
          gstRateSnapshot: summary.gstRateSnapshot,
          gstAmount: summary.gstAmount,
          serviceChargeRateSnapshot: summary.serviceChargeRateSnapshot,
          serviceChargeAmount: summary.serviceChargeAmount,
          totalAmount: summary.totalAmount,
          status: 'pending',
          createdAt: entry.session.startedAt,
          updatedAt: new Date().toISOString(),
        };

    downloadConsolidatedBillPdf(billDoc, activeRestaurant);
  };

  const executeMarkBillAsPaid = async () => {
    if (!activeRestaurant || !activeSettlementEntry || !user || settling) return;
    setSettling(true);
    try {
      const result = await settleConsolidatedBillTransaction({
        restaurant: activeRestaurant,
        sessionId: activeSettlementEntry.session.id,
        orderIdsHint: activeSettlementEntry.liveSummary.orderIds,
        method: sessionMethod,
        sessionDiscountAmount: Number(sessionDiscountInput) || 0,
        splitCount: sessionSplitCount,
        upiReferenceId: sessionUpiRef.trim() || undefined,
        staffUid: user.uid,
        staffName: user.displayName || user.email || 'Cashier',
        notes: sessionNotes.trim() || undefined,
      });

      showToast(
        `Bill ${result.bill.billNumber} marked as PAID`,
        'success',
        `Session ${activeSettlementEntry.session.sessionCode} closed and Table ${activeSettlementEntry.session.tableNumber} is now AVAILABLE.`,
      );
      setConfirmMarkPaidOpen(false);
      setSettlingSessionId(null);
      await loadBillingRecords();
    } catch (err) {
      showToast('Failed to mark bill as paid', 'error', formatReadableFirebaseError(err));
    } finally {
      setSettling(false);
    }
  };

  const pendingUpiSessionEntry = useMemo(() => {
    if (!pendingUpiVerify?.sessionId) return null;
    return openSessionEntries.find((e) => e.session.id === pendingUpiVerify.sessionId) || null;
  }, [pendingUpiVerify, openSessionEntries]);

  const executeConfirmVerifyUpi = async () => {
    if (!activeRestaurant || !user || !pendingUpiVerify || verifyingUpi) return;
    setVerifyingUpi(true);
    try {
      if (pendingUpiVerify.sessionId) {
        const res = await settleConsolidatedBillTransaction({
          restaurant: activeRestaurant,
          sessionId: pendingUpiVerify.sessionId,
          orderIdsHint: pendingUpiSessionEntry?.summary.orderIds,
          method: 'upi',
          upiReferenceId: pendingUpiVerify.upiReferenceId,
          existingPaymentId: pendingUpiVerify.id,
          staffUid: user.uid,
          staffName: user.displayName || user.email || 'Cashier',
        });
        showToast(
          `Verified UPI · Bill ${res.bill.billNumber} PAID`,
          'success',
          `Table ${res.bill.tableNumber} session closed and table released.`,
        );
      } else {
        await verifyOrUpdatePayment({
          restaurantId: activeRestaurant.id,
          payment: pendingUpiVerify,
          newStatus: 'paid',
          staffUid: user.uid,
          staffName: user.displayName || user.email || 'Cashier',
        });
        showToast(`Payment #${pendingUpiVerify.orderNumber} marked paid`, 'success');
      }
      setPendingUpiVerify(null);
      await loadBillingRecords();
    } catch (err) {
      showToast('Verification failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setVerifyingUpi(false);
    }
  };

  const handleRejectUpi = async (payment: PaymentRecord) => {
    if (!activeRestaurant || !user) return;
    try {
      await verifyOrUpdatePayment({
        restaurantId: activeRestaurant.id,
        payment,
        newStatus: 'pending',
        staffUid: user.uid,
        staffName: user.displayName || user.email || 'Cashier',
      });
      showToast(`UPI reference rejected for #${payment.billNumber || payment.orderNumber}`, 'info');
      await loadBillingRecords();
    } catch (err) {
      showToast('Rejection failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const executeConfirmRefund = async () => {
    if (!activeRestaurant || !user || !pendingRefund || refunding) return;
    setRefunding(true);
    try {
      await verifyOrUpdatePayment({
        restaurantId: activeRestaurant.id,
        payment: pendingRefund,
        newStatus: 'refunded',
        staffUid: user.uid,
        staffName: user.displayName || user.email || 'Cashier',
      });
      showToast(
        `Payment #${pendingRefund.billNumber || pendingRefund.orderNumber} refunded`,
        'success',
      );
      setPendingRefund(null);
      await loadBillingRecords();
    } catch (err) {
      showToast('Refund failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setRefunding(false);
    }
  };

  // Legacy single-order checkout handlers
  const openLegacyCheckout = (order: Order) => {
    setCheckoutOrder(order);
    setMethod('upi');
    setPaymentStatus('paid');
    setSplitCount(1);
    setDiscountInput(order.discountAmount || 0);
    setUpiRef('');
    setNotes('');
  };

  const handleRecordLegacyPayment = async (e: React.FormEvent) => {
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
      await loadBillingRecords();
    } catch (err) {
      showToast('Payment recording failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const currency = activeRestaurant?.currency || 'INR';
  const tz = activeRestaurant?.timezone || 'Asia/Kolkata';

  const sessionUpiUri =
    activeSettlementEntry && activeRestaurant?.upiId
      ? buildUpiUri({
          upiId: activeRestaurant.upiId,
          payeeName: activeRestaurant.upiPayeeName || activeRestaurant.name,
          amount:
            sessionSplitCount > 1
              ? roundMoney(activeSettlementEntry.liveSummary.totalAmount / sessionSplitCount)
              : activeSettlementEntry.liveSummary.totalAmount,
          transactionNote: `${activeSettlementEntry.session.billNumber || activeSettlementEntry.session.sessionCode} Table ${activeSettlementEntry.session.tableNumber}`,
          currency,
        })
      : '';

  const previewDiscountedTotal = useMemo(() => {
    if (!checkoutOrder) return 0;
    const disc = Math.min(checkoutOrder.subtotal, Math.max(0, Number(discountInput) || 0));
    const taxable = roundMoney(checkoutOrder.subtotal - disc);
    const gst = roundMoney((taxable * (checkoutOrder.gstRateSnapshot || 0)) / 100);
    const sc = roundMoney((taxable * (checkoutOrder.serviceChargeRateSnapshot || 0)) / 100);
    return roundMoney(taxable + gst + sc);
  }, [checkoutOrder, discountInput]);

  const legacyUpiUri =
    checkoutOrder && activeRestaurant?.upiId
      ? buildUpiUri({
          upiId: activeRestaurant.upiId,
          payeeName: activeRestaurant.upiPayeeName || activeRestaurant.name,
          amount: splitCount > 1 ? roundMoney(previewDiscountedTotal / splitCount) : previewDiscountedTotal,
          transactionNote: `Order ${checkoutOrder.orderNumber}`,
          currency,
        })
      : '';

  const totalOpenCount = openSessionEntries.length + legacyOpenOrders.length;
  const maxSessionDiscount = activeSettlementEntry
    ? Math.max(
        0,
        roundMoney(
          activeSettlementEntry.liveSummary.subtotal -
            activeSettlementEntry.liveSummary.orderDiscountAmount,
        ),
      )
    : 0;

  return (
    <DashboardLayout
      title="Billing & Consolidated Sessions"
      actions={
        <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setTab('open')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === 'open' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            Open Bills ({totalOpenCount})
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
            History ({bills.length + payments.length})
          </button>
        </div>
      }
    >
      {tab === 'open' && (
        loadingOrders || loadingSessions ? (
          <SkeletonRows count={4} />
        ) : totalOpenCount === 0 ? (
          <EmptyState
            icon={<Receipt className="h-6 w-6" />}
            title="No unpaid table sessions"
            description="Active dining sessions and consolidated table bills awaiting settlement appear here."
          />
        ) : (
          <div className="space-y-8">
            {openSessionEntries.length > 0 && (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {openSessionEntries.map((entry) => {
                  const { session, existingBill, summary } = entry;
                  return (
                    <Card key={session.id} className="p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs text-stone-500">
                              Table {session.tableNumber} · {session.sessionCode}
                            </p>
                            {existingBill?.billNumber || session.billNumber ? (
                              <p className="font-mono text-[11px] font-semibold text-[#8E671F] mt-0.5">
                                Bill: {existingBill?.billNumber || session.billNumber}
                              </p>
                            ) : null}
                            <h3 className="mt-1 font-mono text-xl font-bold text-stone-900 tabular-nums">
                              {formatCurrency(summary.totalAmount, currency)}
                            </h3>
                          </div>
                          <div className="text-right">
                            <StatusText status={existingBill?.status === 'unverified' ? 'unverified' : session.billingStatus} />
                            <p className="mt-0.5 text-[11px] text-stone-400">
                              {summary.eligibleOrders.length} order{summary.eligibleOrders.length === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>

                        {summary.preparingOrders.length > 0 && (
                          <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {summary.preparingOrders.length} order(s) still active in kitchen
                          </div>
                        )}

                        <div className="mt-3 rounded-xl bg-stone-50 p-2.5 space-y-1.5 text-xs">
                          {summary.orderSummaries.map((ord) => (
                            <div key={ord.orderId} className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-mono font-semibold text-stone-800">
                                  {ord.orderNumber}
                                </span>
                                <p className="truncate text-[11px] text-stone-500">
                                  {ord.itemSummary}
                                </p>
                              </div>
                              <span className="font-mono font-medium text-stone-900 tabular-nums shrink-0">
                                {formatCurrency(ord.totalAmount, currency)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-3 border-t border-stone-100 pt-2.5 text-xs text-stone-600 space-y-1">
                          <div className="flex justify-between">
                            <span>Subtotal ({summary.items.reduce((s, i) => s + i.quantity, 0)} items)</span>
                            <span className="font-mono tabular-nums">{formatCurrency(summary.subtotal, currency)}</span>
                          </div>
                          {summary.discountAmount > 0 && (
                            <div className="flex justify-between text-emerald-700">
                              <span>Discounts</span>
                              <span className="font-mono tabular-nums">
                                -{formatCurrency(summary.discountAmount, currency)}
                              </span>
                            </div>
                          )}
                          {summary.gstAmount > 0 && (
                            <div className="flex justify-between">
                              <span>GST ({summary.gstRateSnapshot}%)</span>
                              <span className="font-mono tabular-nums">{formatCurrency(summary.gstAmount, currency)}</span>
                            </div>
                          )}
                          {summary.serviceChargeAmount > 0 && (
                            <div className="flex justify-between">
                              <span>Service Charge ({summary.serviceChargeRateSnapshot}%)</span>
                              <span className="font-mono tabular-nums">
                                {formatCurrency(summary.serviceChargeAmount, currency)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-stone-100 flex items-center gap-2">
                        {permissions.canVerifyPayments && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            className="flex-1"
                            onClick={() =>
                              openSessionSettlement(
                                session.id,
                                existingBill?.sessionDiscountAmount ?? 0,
                              )
                            }
                          >
                            Review &amp; Mark Paid
                          </Button>
                        )}
                        {activeRestaurant && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownloadSessionPdf(entry)}
                            title="Download Consolidated Bill PDF"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {legacyOpenOrders.length > 0 && (
              <div>
                <h2 className="mb-3 font-display text-sm font-semibold text-stone-600">
                  Legacy Single Orders ({legacyOpenOrders.length})
                </h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {legacyOpenOrders.map((order) => (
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
                      </div>
                      <div className="mt-4 pt-3 border-t border-stone-100 flex items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          className="flex-1"
                          onClick={() => openLegacyCheckout(order)}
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
              </div>
            )}
          </div>
        )
      )}

      {tab === 'unverified' && (
        loadingRecords ? (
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
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-stone-900">
                      #{pay.billNumber || pay.orderNumber}
                    </span>
                    {pay.sessionCode && (
                      <span className="font-mono text-xs text-stone-500">{pay.sessionCode}</span>
                    )}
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
                    onClick={() => setPendingUpiVerify(pay)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verify &amp; Mark Paid
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleRejectUpi(pay)}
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
        loadingRecords ? (
          <SkeletonRows count={5} />
        ) : bills.length === 0 && payments.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-6 w-6" />}
            title="No consolidated bills or payment records yet"
            description="Settled table sessions, cash, card, UPI, and other payment records appear in your billing ledger."
          />
        ) : (
          <div className="space-y-6">
            {bills.length > 0 && (
              <Card className="overflow-hidden">
                <div className="border-b border-stone-200 bg-stone-50 px-4 py-3">
                  <h2 className="font-display text-sm font-semibold text-stone-900">
                    Consolidated Bills ({bills.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stone-200 bg-stone-50/70 text-stone-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Bill ID</th>
                        <th className="px-4 py-3 font-medium">Session &amp; Table</th>
                        <th className="px-4 py-3 font-medium">Orders</th>
                        <th className="px-4 py-3 font-medium">Method</th>
                        <th className="px-4 py-3 font-medium">Confirmed By</th>
                        <th className="px-4 py-3 font-medium text-right">Total</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {bills.map((bill) => (
                        <tr key={bill.id}>
                          <td className="px-4 py-3 font-mono font-semibold text-stone-900">
                            {bill.billNumber}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-stone-800">Table {bill.tableNumber}</p>
                            <p className="font-mono text-[11px] text-stone-500">{bill.sessionCode}</p>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-stone-600">
                            {bill.orderNumbers.join(', ')}
                          </td>
                          <td className="px-4 py-3 font-medium">
                            {formatPaymentMethodLabel(bill.paymentMethod)}
                          </td>
                          <td className="px-4 py-3 text-stone-600">
                            <p>{bill.paidByName || '—'}</p>
                            {bill.paidAt && (
                              <p className="text-[11px] text-stone-400">
                                {formatTimestamp(bill.paidAt, tz)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {formatCurrency(bill.totalAmount, currency)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusText status={bill.status} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            {activeRestaurant && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => downloadConsolidatedBillPdf(bill, activeRestaurant)}
                                title="Download Consolidated Bill PDF"
                              >
                                <FileDown className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {payments.length > 0 && (
              <Card className="overflow-hidden">
                <div className="border-b border-stone-200 bg-stone-50 px-4 py-3">
                  <h2 className="font-display text-sm font-semibold text-stone-900">
                    Payment Audit Ledger ({payments.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stone-200 bg-stone-50/70 text-stone-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Bill / Order</th>
                        <th className="px-4 py-3 font-medium">Table &amp; Session</th>
                        <th className="px-4 py-3 font-medium">Method</th>
                        <th className="px-4 py-3 font-medium">UTR / Notes</th>
                        <th className="px-4 py-3 font-medium">Verified By</th>
                        <th className="px-4 py-3 font-medium">Time</th>
                        <th className="px-4 py-3 font-medium text-right">Amount</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-mono font-semibold">
                            #{p.billNumber || p.orderNumber}
                          </td>
                          <td className="px-4 py-3">
                            <p>Table {p.tableNumber}</p>
                            {p.sessionCode && (
                              <p className="font-mono text-[11px] text-stone-500">{p.sessionCode}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-medium">{formatPaymentMethodLabel(p.method)}</td>
                          <td className="px-4 py-3 font-mono text-stone-600">
                            {p.upiReferenceId || p.notes || '—'}
                          </td>
                          <td className="px-4 py-3 text-stone-600">{p.verifiedByName || '—'}</td>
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
                                onClick={() => setPendingRefund(p)}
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
            )}
          </div>
        )
      )}

      {/* Consolidated Session Bill & Mark Paid Modal */}
      <Modal
        open={Boolean(activeSettlementEntry)}
        onClose={() => {
          if (!settling) setSettlingSessionId(null);
        }}
        title={
          activeSettlementEntry
            ? `Table ${activeSettlementEntry.session.tableNumber} – Consolidated Bill`
            : 'Consolidated Bill'
        }
        subtitle={
          activeSettlementEntry
            ? `Session ${activeSettlementEntry.session.sessionCode} · Bill ${activeSettlementEntry.existingBill?.billNumber || activeSettlementEntry.session.billNumber || 'Auto-assigned on Confirm'}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {activeSettlementEntry && (
          <div className="space-y-4">
            {activeSettlementEntry.liveSummary.preparingOrders.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Kitchen orders still in progress ({activeSettlementEntry.liveSummary.preparingOrders.length})
                    </p>
                    <p className="mt-0.5 text-amber-900">
                      Orders{' '}
                      <span className="font-mono font-semibold">
                        {activeSettlementEntry.liveSummary.preparingOrders
                          .map((o) => o.orderNumber)
                          .join(', ')}
                      </span>{' '}
                      are currently in{' '}
                      {activeSettlementEntry.liveSummary.preparingOrders
                        .map((o) => o.status)
                        .join(', ')}{' '}
                      status. Marking the bill as paid will settle finances and close the session without erasing their kitchen statuses.
                    </p>
                  </div>
                </div>
                <label className="flex items-center gap-2 font-medium text-amber-950 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={ackPreparing}
                    onChange={(e) => setAckPreparing(e.target.checked)}
                    className="accent-[#131D18]"
                  />
                  Acknowledge active kitchen orders and allow settlement
                </label>
              </div>
            )}

            {/* Orders Breakdown */}
            <div className="rounded-xl border border-stone-200 overflow-hidden">
              <div className="bg-stone-50 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                Individual Orders ({activeSettlementEntry.liveSummary.orderSummaries.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-100 text-stone-500">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">Order ID</th>
                    <th className="px-3.5 py-2 font-medium">Items</th>
                    <th className="px-3.5 py-2 font-medium">Kitchen</th>
                    <th className="px-3.5 py-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {activeSettlementEntry.liveSummary.orderSummaries.map((ord) => (
                    <tr key={ord.orderId}>
                      <td className="px-3.5 py-2 font-mono font-semibold text-stone-900 whitespace-nowrap">
                        {ord.orderNumber}
                      </td>
                      <td className="px-3.5 py-2 text-stone-700">{ord.itemSummary}</td>
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        <StatusText status={ord.status} />
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono font-medium tabular-nums whitespace-nowrap">
                        {formatCurrency(ord.totalAmount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Combined Grouped Items */}
            <div className="rounded-xl border border-stone-200 overflow-hidden">
              <div className="bg-stone-50 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                Combined Itemized Summary ({activeSettlementEntry.liveSummary.items.reduce((s, i) => s + i.quantity, 0)} items)
              </div>
              <div className="max-h-44 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-100 text-stone-500">
                    <tr>
                      <th className="px-3.5 py-2 font-medium">Item</th>
                      <th className="px-3.5 py-2 font-medium text-right">Qty</th>
                      <th className="px-3.5 py-2 font-medium text-right">Unit</th>
                      <th className="px-3.5 py-2 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {activeSettlementEntry.liveSummary.items.map((item, idx) => (
                      <tr key={`${item.menuItemId}-${idx}`}>
                        <td className="px-3.5 py-2 text-stone-800">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <FoodTypeBadge foodType={item.foodType} size="sm" />
                            <span className="font-medium">{item.name}</span>
                            {item.selectedVariant && (
                              <span className="text-stone-500"> ({item.selectedVariant.name})</span>
                            )}
                          </div>
                          {item.selectedAddons.length > 0 && (
                            <span className="block text-[11px] text-stone-500">
                              + {item.selectedAddons.map((a) => a.name).join(', ')}
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono tabular-nums">{item.quantity}</td>
                        <td className="px-3.5 py-2 text-right font-mono tabular-nums">
                          {formatCurrency(item.unitPrice, currency)}
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono font-medium tabular-nums">
                          {formatCurrency(item.lineTotal, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={`Additional Bill Discount (${currency})`}
                type="number"
                min={0}
                max={maxSessionDiscount}
                step="0.5"
                value={sessionDiscountInput}
                onChange={(e) => setSessionDiscountInput(Math.max(0, Number(e.target.value)))}
              />
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Split Calculator (Per Guest Reference)
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSessionSplitCount(n)}
                      className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                        sessionSplitCount === n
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

            <div className="rounded-xl bg-[#FAF7F0] p-4 space-y-1.5 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>Combined Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(activeSettlementEntry.liveSummary.subtotal, currency)}
                </span>
              </div>
              {activeSettlementEntry.liveSummary.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Total Discounts</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(activeSettlementEntry.liveSummary.discountAmount, currency)}
                  </span>
                </div>
              )}
              {activeSettlementEntry.liveSummary.gstAmount > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>GST ({activeSettlementEntry.liveSummary.gstRateSnapshot}%)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(activeSettlementEntry.liveSummary.gstAmount, currency)}
                  </span>
                </div>
              )}
              {activeSettlementEntry.liveSummary.serviceChargeAmount > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>
                    Service Charge ({activeSettlementEntry.liveSummary.serviceChargeRateSnapshot}%)
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(activeSettlementEntry.liveSummary.serviceChargeAmount, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-sm text-stone-900 pt-1 border-t border-stone-200/70">
                <span>Final Payable Amount</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(activeSettlementEntry.liveSummary.totalAmount, currency)}
                </span>
              </div>
              {sessionSplitCount > 1 && (
                <div className="flex justify-between text-[#8E671F] font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Split className="h-3.5 w-3.5" /> Per Guest Share ({sessionSplitCount} ways)
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(
                      roundMoney(activeSettlementEntry.liveSummary.totalAmount / sessionSplitCount),
                      currency,
                    )}
                  </span>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Payment Method"
                value={sessionMethod}
                onChange={(e) => setSessionMethod(e.target.value as PaymentMethod)}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card_offline">Card</option>
                <option value="other">Other</option>
              </Select>
              <Input
                label={sessionMethod === 'upi' ? 'UPI UTR / Transaction Ref' : 'Receipt / Reference (optional)'}
                placeholder={sessionMethod === 'upi' ? '435018294012' : 'Optional ref'}
                value={sessionUpiRef}
                onChange={(e) => setSessionUpiRef(e.target.value)}
              />
            </div>

            {sessionMethod === 'upi' && sessionUpiUri && (
              <div className="flex flex-col items-center rounded-xl border border-stone-200 p-3">
                <QrCodeDisplay value={sessionUpiUri} size={140} />
                <p className="mt-2 font-mono text-[11px] text-stone-500">{activeRestaurant?.upiId}</p>
              </div>
            )}

            <Input
              label="Cashier Notes (optional)"
              placeholder="Settled cleanly at counter"
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-100">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadSessionPdf(activeSettlementEntry, sessionDiscountInput)}
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Consolidated PDF
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </Button>
                {activeSettlementEntry.session.billingStatus === 'not_requested' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={generatingBill}
                    onClick={() => void handleGenerateBillPreview()}
                  >
                    {generatingBill ? 'Generating...' : 'Generate Bill ID'}
                  </Button>
                )}
              </div>

              <Button
                type="button"
                variant="primary"
                disabled={
                  settling ||
                  (activeSettlementEntry.liveSummary.preparingOrders.length > 0 && !ackPreparing)
                }
                onClick={() => setConfirmMarkPaidOpen(true)}
              >
                <CheckCircle2 className="h-4 w-4" />
                {settling ? 'Settling...' : 'Mark Bill as Paid'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Mark Bill as Paid Exact Confirmation Dialog */}
      <ConfirmDialog
        open={confirmMarkPaidOpen}
        onClose={() => {
          if (!settling) setConfirmMarkPaidOpen(false);
        }}
        onConfirm={() => void executeMarkBillAsPaid()}
        title="Mark Bill as Paid"
        message={
          activeSettlementEntry
            ? `Are you sure you want to mark this bill as PAID? (${activeSettlementEntry.existingBill?.billNumber || activeSettlementEntry.session.sessionCode} · Table ${activeSettlementEntry.session.tableNumber} · ${formatCurrency(activeSettlementEntry.liveSummary.totalAmount, currency)} via ${formatPaymentMethodLabel(sessionMethod)}). This will close the session and release the table.`
            : 'Are you sure you want to mark this bill as PAID?'
        }
        confirmLabel="Mark Bill as Paid"
        confirmVariant="primary"
        loading={settling}
      />

      {/* Verify Customer UPI Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingUpiVerify)}
        onClose={() => {
          if (!verifyingUpi) setPendingUpiVerify(null);
        }}
        onConfirm={() => void executeConfirmVerifyUpi()}
        title="Verify UPI & Mark Bill as Paid"
        message={
          pendingUpiVerify
            ? `Are you sure you want to mark this bill as PAID? (UTR: ${pendingUpiVerify.upiReferenceId || '—'} · ${formatCurrency(pendingUpiVerify.amount, currency)} for Table ${pendingUpiVerify.tableNumber}${pendingUpiSessionEntry && pendingUpiSessionEntry.summary.preparingOrders.length > 0 ? ` — Note: ${pendingUpiSessionEntry.summary.preparingOrders.length} order(s) are still preparing in the kitchen.` : ''})`
            : 'Are you sure you want to mark this bill as PAID?'
        }
        confirmLabel="Verify & Mark Paid"
        confirmVariant="primary"
        loading={verifyingUpi}
      />

      {/* Refund Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingRefund)}
        onClose={() => {
          if (!refunding) setPendingRefund(null);
        }}
        onConfirm={() => void executeConfirmRefund()}
        title="Refund Payment?"
        message={`Mark payment #${pendingRefund?.billNumber || pendingRefund?.orderNumber || ''} (${formatCurrency(pendingRefund?.amount || 0, currency)}) as refunded? Closed table sessions will remain closed for audit integrity.`}
        confirmLabel="Confirm Refund"
        confirmVariant="danger"
        loading={refunding}
      />

      {/* Legacy Single-Order Checkout Modal */}
      <Modal
        open={Boolean(checkoutOrder)}
        onClose={() => setCheckoutOrder(null)}
        title={`Settle Legacy Order · #${checkoutOrder?.orderNumber || ''}`}
        subtitle={`Table ${checkoutOrder?.tableNumber || ''}`}
        maxWidth="max-w-xl"
      >
        {checkoutOrder && (
          <form onSubmit={handleRecordLegacyPayment} className="space-y-4">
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
                <option value="card_offline">Card</option>
                <option value="other">Other</option>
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

            {method === 'upi' && legacyUpiUri && (
              <div className="flex flex-col items-center rounded-xl border border-stone-200 p-3">
                <QrCodeDisplay value={legacyUpiUri} size={140} />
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

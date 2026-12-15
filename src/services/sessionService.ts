import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { calculateBillBreakdown, roundMoney } from '../lib/utils/currency';
import { getDateKeyInTimezone } from '../lib/utils/timezone';
import { generateRandomToken } from '../lib/validation/schemas';
import type {
  ConsolidatedBill,
  ConsolidatedBillOrderSummary,
  Order,
  OrderLineItem,
  PaymentMethod,
  PaymentRecord,
  Restaurant,
  RestaurantTable,
  SequenceCounter,
  TableSession,
} from '../types';

export function formatDateKeyCompact(isoString: string, timezone = 'Asia/Kolkata'): string {
  const dashed = getDateKeyInTimezone(isoString, timezone);
  const compact = dashed.replace(/-/g, '');
  if (/^[0-9]{8}$/.test(compact)) return compact;
  return new Date().toISOString().slice(0, 10).replace(/-/g, '');
}

export function formatSequentialCode(
  prefix: 'ORD' | 'SES' | 'BILL',
  dateKey: string,
  seq: number,
): string {
  return `${prefix}-${dateKey}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function resolveNextCounterState(
  prev: SequenceCounter | undefined,
  restaurantId: string,
  todayKey: string,
  increments: { order?: number; session?: number; bill?: number },
  now: string,
  tableContext?: { tableId: string; tableToken: string },
): {
  nextCounter: SequenceCounter;
  dateKey: string;
  orderSeq: number;
  sessionSeq: number;
  billSeq: number;
} {
  const prevDateKey = prev?.dateKey || '';
  const isNewDay = Boolean(todayKey && prevDateKey && todayKey > prevDateKey);
  const dateKey = !prevDateKey
    ? todayKey
    : todayKey >= prevDateKey
      ? todayKey
      : prevDateKey;

  const baseOrder = isNewDay ? 0 : (prev?.orderSeq ?? 0);
  const baseSession = isNewDay ? 0 : (prev?.sessionSeq ?? 0);
  const baseBill = isNewDay ? 0 : (prev?.billSeq ?? 0);

  const orderSeq = baseOrder + (increments.order ?? 0);
  const sessionSeq = baseSession + (increments.session ?? 0);
  const billSeq = baseBill + (increments.bill ?? 0);

  const nextCounter: SequenceCounter = {
    restaurantId,
    dateKey,
    orderSeq,
    sessionSeq,
    billSeq,
    ...(tableContext
      ? { lastTableId: tableContext.tableId, lastTableToken: tableContext.tableToken }
      : {}),
    updatedAt: now,
  };

  return { nextCounter, dateKey, orderSeq, sessionSeq, billSeq };
}

export interface ConsolidatedSummary {
  eligibleOrders: Order[];
  preparingOrders: Order[];
  orderIds: string[];
  orderNumbers: string[];
  orderSummaries: ConsolidatedBillOrderSummary[];
  items: OrderLineItem[];
  subtotal: number;
  orderDiscountAmount: number;
  sessionDiscountAmount: number;
  discountAmount: number;
  gstRateSnapshot: number;
  gstAmount: number;
  serviceChargeRateSnapshot: number;
  serviceChargeAmount: number;
  totalAmount: number;
}

export function buildConsolidatedBillSummary(params: {
  restaurant: Restaurant;
  orders: Order[];
  sessionDiscountAmount?: number;
}): ConsolidatedSummary {
  const sorted = [...params.orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const eligibleOrders = sorted.filter((o) => o.status !== 'cancelled');
  const preparingOrders = eligibleOrders.filter(
    (o) => o.status === 'new' || o.status === 'accepted' || o.status === 'preparing',
  );

  const groupedMap = new Map<string, OrderLineItem>();
  for (const order of eligibleOrders) {
    for (const item of order.items) {
      const addonKey = (item.selectedAddons || [])
        .map((a) => a.id)
        .sort()
        .join(',');
      const key = `${item.menuItemId}::${item.selectedVariant?.id || ''}::${addonKey}::${item.unitPrice}`;
      const existing = groupedMap.get(key);
      if (existing) {
        const mergedNotes = [existing.specialInstructions, item.specialInstructions]
          .filter((v): v is string => Boolean(v && v.trim()))
          .filter((v, idx, arr) => arr.indexOf(v) === idx)
          .join(' | ');
        groupedMap.set(key, {
          ...existing,
          quantity: existing.quantity + item.quantity,
          lineTotal: roundMoney(existing.lineTotal + item.lineTotal),
          ...(mergedNotes ? { specialInstructions: mergedNotes.slice(0, 200) } : {}),
        });
      } else {
        groupedMap.set(key, {
          ...item,
          selectedAddons: item.selectedAddons ? [...item.selectedAddons] : [],
        });
      }
    }
  }

  const orderSummaries: ConsolidatedBillOrderSummary[] = eligibleOrders.map((o) => ({
    orderId: o.id,
    orderNumber: o.orderNumber,
    itemSummary: o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}x ` : ''}${i.name}`).join(', '),
    itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
    subtotal: o.subtotal,
    gstAmount: o.gstAmount,
    serviceChargeAmount: o.serviceChargeAmount,
    discountAmount: o.discountAmount || 0,
    totalAmount: o.totalAmount,
    status: o.status,
    createdAt: o.createdAt,
  }));

  const subtotal = roundMoney(eligibleOrders.reduce((s, o) => s + o.subtotal, 0));
  const orderDiscountAmount = roundMoney(
    eligibleOrders.reduce((s, o) => s + (o.discountAmount || 0), 0),
  );
  const maxSessionDiscount = Math.max(0, roundMoney(subtotal - orderDiscountAmount));
  const sessionDiscountAmount = roundMoney(
    Math.min(maxSessionDiscount, Math.max(0, params.sessionDiscountAmount ?? 0)),
  );
  const discountAmount = roundMoney(Math.min(subtotal, orderDiscountAmount + sessionDiscountAmount));

  const gstRateSnapshot = params.restaurant.gstEnabled
    ? params.restaurant.gstRate
    : eligibleOrders[0]?.gstRateSnapshot || 0;
  const serviceChargeRateSnapshot = params.restaurant.serviceChargeEnabled
    ? params.restaurant.serviceChargeRate
    : eligibleOrders[0]?.serviceChargeRateSnapshot || 0;

  const breakdown = calculateBillBreakdown({
    subtotal,
    gstEnabled: gstRateSnapshot > 0,
    gstRate: gstRateSnapshot,
    serviceChargeEnabled: serviceChargeRateSnapshot > 0,
    serviceChargeRate: serviceChargeRateSnapshot,
    discountAmount,
  });

  return {
    eligibleOrders,
    preparingOrders,
    orderIds: eligibleOrders.map((o) => o.id),
    orderNumbers: eligibleOrders.map((o) => o.orderNumber),
    orderSummaries,
    items: Array.from(groupedMap.values()),
    subtotal: breakdown.subtotal,
    orderDiscountAmount,
    sessionDiscountAmount,
    discountAmount: breakdown.discountAmount,
    gstRateSnapshot,
    gstAmount: breakdown.gstAmount,
    serviceChargeRateSnapshot,
    serviceChargeAmount: breakdown.serviceChargeAmount,
    totalAmount: breakdown.totalAmount,
  };
}

export async function listTableSessions(
  restaurantId: string,
  maxCount = 150,
): Promise<TableSession[]> {
  const path = `restaurants/${restaurantId}/tableSessions`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      orderBy('startedAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TableSession);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listConsolidatedBills(
  restaurantId: string,
  maxCount = 150,
): Promise<ConsolidatedBill[]> {
  const path = `restaurants/${restaurantId}/bills`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ConsolidatedBill);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getConsolidatedBill(
  restaurantId: string,
  billId: string,
): Promise<ConsolidatedBill | null> {
  const path = `restaurants/${restaurantId}/bills/${billId}`;
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists() ? (snap.data() as ConsolidatedBill) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function requestConsolidatedBillForSession(params: {
  restaurant: Restaurant;
  sessionId: string;
  tableToken: string;
  sessionDiscountAmount?: number;
}): Promise<ConsolidatedBill> {
  const sessionPath = `restaurants/${params.restaurant.id}/tableSessions/${params.sessionId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const sessionRef = doc(db, sessionPath);
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists()) {
        throw new Error('Table billing session not found.');
      }
      const session = sessionSnap.data() as TableSession;
      if (session.status === 'closed' || session.billingStatus === 'paid') {
        throw new Error('This billing session has already been paid and closed.');
      }

      const counterRef = doc(db, `restaurants/${params.restaurant.id}/counters/seq`);
      const counterSnap = await tx.get(counterRef);

      let existingBill: ConsolidatedBill | null = null;
      if (session.billId) {
        const billSnap = await tx.get(
          doc(db, `restaurants/${params.restaurant.id}/bills/${session.billId}`),
        );
        if (billSnap.exists()) {
          existingBill = billSnap.data() as ConsolidatedBill;
        }
      }

      const orderSnaps = await Promise.all(
        (session.orderIds || []).map((oid) =>
          tx.get(doc(db, `restaurants/${params.restaurant.id}/orders/${oid}`)),
        ),
      );
      const orders = orderSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as Order);

      const summary = buildConsolidatedBillSummary({
        restaurant: params.restaurant,
        orders,
        sessionDiscountAmount:
          params.sessionDiscountAmount ?? existingBill?.sessionDiscountAmount ?? 0,
      });

      if (summary.eligibleOrders.length === 0) {
        throw new Error('No eligible orders found in this session to generate a bill.');
      }

      const now = new Date().toISOString();
      const todayKey = formatDateKeyCompact(now, params.restaurant.timezone);

      let billId = existingBill?.id || session.billId;
      let billNumber = existingBill?.billNumber || session.billNumber;

      if (!billId || !billNumber) {
        const prevCounter = counterSnap.exists()
          ? (counterSnap.data() as SequenceCounter)
          : undefined;
        const counterState = resolveNextCounterState(
          prevCounter,
          params.restaurant.id,
          todayKey,
          { bill: 1 },
          now,
          { tableId: session.tableId, tableToken: params.tableToken || session.tableToken },
        );
        billNumber = formatSequentialCode('BILL', counterState.dateKey, counterState.billSeq);
        billId = billNumber;
        tx.set(counterRef, counterState.nextCounter);
      }

      const bill: ConsolidatedBill = {
        id: billId,
        billNumber,
        restaurantId: params.restaurant.id,
        sessionId: session.id,
        sessionCode: session.sessionCode,
        tableId: session.tableId,
        tableNumber: session.tableNumber,
        tableToken: params.tableToken || session.tableToken,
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
        status: existingBill?.status === 'unverified' ? 'unverified' : 'pending',
        ...(existingBill?.paymentMethod ? { paymentMethod: existingBill.paymentMethod } : {}),
        ...(existingBill?.paymentId ? { paymentId: existingBill.paymentId } : {}),
        ...(existingBill?.upiReferenceId ? { upiReferenceId: existingBill.upiReferenceId } : {}),
        createdAt: existingBill?.createdAt || now,
        updatedAt: now,
      };

      const billRef = doc(db, `restaurants/${params.restaurant.id}/bills/${billId}`);
      if (existingBill) {
        tx.update(billRef, {
          orderIds: bill.orderIds,
          orderNumbers: bill.orderNumbers,
          orderSummaries: bill.orderSummaries,
          items: bill.items,
          subtotal: bill.subtotal,
          orderDiscountAmount: bill.orderDiscountAmount,
          sessionDiscountAmount: bill.sessionDiscountAmount,
          discountAmount: bill.discountAmount,
          gstRateSnapshot: bill.gstRateSnapshot,
          gstAmount: bill.gstAmount,
          serviceChargeRateSnapshot: bill.serviceChargeRateSnapshot,
          serviceChargeAmount: bill.serviceChargeAmount,
          totalAmount: bill.totalAmount,
          updatedAt: now,
        });
      } else {
        tx.set(billRef, bill);
      }

      tx.update(sessionRef, {
        billingStatus: 'bill_requested',
        billRequestedAt: session.billRequestedAt || now,
        billId,
        billNumber,
        updatedAt: now,
      });

      return bill;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sessionPath);
  }
}

export async function submitSessionUpiReference(params: {
  restaurant: Restaurant;
  sessionId: string;
  tableToken: string;
  customerUid: string;
  upiReferenceId: string;
  tipAmount?: number;
}): Promise<{ bill: ConsolidatedBill; payment: PaymentRecord }> {
  const refCode = params.upiReferenceId.trim();
  if (refCode.length < 4) {
    throw new Error('Please enter a valid UPI Transaction / UTR Reference ID.');
  }

  const sessionPath = `restaurants/${params.restaurant.id}/tableSessions/${params.sessionId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const sessionRef = doc(db, sessionPath);
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists()) {
        throw new Error('Table billing session not found.');
      }
      const session = sessionSnap.data() as TableSession;
      if (session.status === 'closed' || session.billingStatus === 'paid') {
        throw new Error('This table session is already marked as paid and closed.');
      }

      const counterRef = doc(db, `restaurants/${params.restaurant.id}/counters/seq`);
      const counterSnap = await tx.get(counterRef);

      let existingBill: ConsolidatedBill | null = null;
      if (session.billId) {
        const billSnap = await tx.get(
          doc(db, `restaurants/${params.restaurant.id}/bills/${session.billId}`),
        );
        if (billSnap.exists()) {
          existingBill = billSnap.data() as ConsolidatedBill;
          if (existingBill.status === 'paid') {
            throw new Error('This consolidated bill has already been paid.');
          }
        }
      }

      const orderSnaps = await Promise.all(
        (session.orderIds || []).map((oid) =>
          tx.get(doc(db, `restaurants/${params.restaurant.id}/orders/${oid}`)),
        ),
      );
      const orders = orderSnaps
        .filter((s) => s.exists())
        .map((s) => s.data() as Order);

      const summary = buildConsolidatedBillSummary({
        restaurant: params.restaurant,
        orders,
        sessionDiscountAmount: existingBill?.sessionDiscountAmount ?? 0,
      });

      if (summary.eligibleOrders.length === 0) {
        throw new Error('No active orders found in this session.');
      }

      const now = new Date().toISOString();
      const todayKey = formatDateKeyCompact(now, params.restaurant.timezone);

      let billId = existingBill?.id || session.billId;
      let billNumber = existingBill?.billNumber || session.billNumber;

      if (!billId || !billNumber) {
        const prevCounter = counterSnap.exists()
          ? (counterSnap.data() as SequenceCounter)
          : undefined;
        const counterState = resolveNextCounterState(
          prevCounter,
          params.restaurant.id,
          todayKey,
          { bill: 1 },
          now,
          { tableId: session.tableId, tableToken: params.tableToken },
        );
        billNumber = formatSequentialCode('BILL', counterState.dateKey, counterState.billSeq);
        billId = billNumber;
        tx.set(counterRef, counterState.nextCounter);
      }

      const tipAmount = roundMoney(Math.max(0, params.tipAmount ?? 0));
      const paymentId = `pay_${generateRandomToken(12)}`;

      const bill: ConsolidatedBill = {
        id: billId,
        billNumber,
        restaurantId: params.restaurant.id,
        sessionId: session.id,
        sessionCode: session.sessionCode,
        tableId: session.tableId,
        tableNumber: session.tableNumber,
        tableToken: params.tableToken,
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
        status: 'unverified',
        paymentMethod: 'upi',
        paymentId,
        upiReferenceId: refCode.slice(0, 80),
        createdAt: existingBill?.createdAt || now,
        updatedAt: now,
      };

      const payment: PaymentRecord = {
        id: paymentId,
        restaurantId: params.restaurant.id,
        orderId: billId,
        orderNumber: billNumber,
        sessionId: session.id,
        sessionCode: session.sessionCode,
        billId,
        billNumber,
        tableId: session.tableId,
        tableNumber: session.tableNumber,
        tableToken: params.tableToken,
        customerUid: params.customerUid,
        method: 'upi',
        amount: roundMoney(summary.totalAmount + tipAmount),
        tipAmount,
        discountAmount: summary.discountAmount,
        taxAmount: summary.gstAmount,
        serviceChargeAmount: summary.serviceChargeAmount,
        upiReferenceId: refCode.slice(0, 80),
        status: 'unverified',
        createdAt: now,
        updatedAt: now,
      };

      const billRef = doc(db, `restaurants/${params.restaurant.id}/bills/${billId}`);
      if (existingBill) {
        tx.update(billRef, {
          orderIds: bill.orderIds,
          orderNumbers: bill.orderNumbers,
          orderSummaries: bill.orderSummaries,
          items: bill.items,
          subtotal: bill.subtotal,
          orderDiscountAmount: bill.orderDiscountAmount,
          sessionDiscountAmount: bill.sessionDiscountAmount,
          discountAmount: bill.discountAmount,
          gstRateSnapshot: bill.gstRateSnapshot,
          gstAmount: bill.gstAmount,
          serviceChargeRateSnapshot: bill.serviceChargeRateSnapshot,
          serviceChargeAmount: bill.serviceChargeAmount,
          totalAmount: bill.totalAmount,
          status: 'unverified',
          paymentMethod: 'upi',
          paymentId,
          upiReferenceId: refCode.slice(0, 80),
          updatedAt: now,
        });
      } else {
        tx.set(billRef, bill);
      }

      tx.set(doc(db, `restaurants/${params.restaurant.id}/payments/${paymentId}`), payment);
      tx.update(sessionRef, {
        billingStatus: 'bill_requested',
        billRequestedAt: session.billRequestedAt || now,
        billId,
        billNumber,
        updatedAt: now,
      });

      return { bill, payment };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sessionPath);
  }
}

export async function settleConsolidatedBillTransaction(params: {
  restaurant: Restaurant;
  sessionId: string;
  orderIdsHint?: string[];
  method: PaymentMethod;
  sessionDiscountAmount?: number;
  splitCount?: number;
  upiReferenceId?: string;
  existingPaymentId?: string;
  staffUid: string;
  staffName: string;
  notes?: string;
}): Promise<{ bill: ConsolidatedBill; paymentId: string; sessionId: string }> {
  const sessionPath = `restaurants/${params.restaurant.id}/tableSessions/${params.sessionId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const sessionRef = doc(db, sessionPath);
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists()) {
        throw new Error('Table billing session not found.');
      }
      const session = sessionSnap.data() as TableSession;

      if (session.status === 'closed' || session.billingStatus === 'paid') {
        throw new Error('This bill has already been marked as PAID and the session is closed.');
      }

      const tableRef = doc(db, `restaurants/${params.restaurant.id}/tables/${session.tableId}`);
      const tableSnap = await tx.get(tableRef);
      const tableData = tableSnap.exists() ? (tableSnap.data() as RestaurantTable) : null;

      const counterRef = doc(db, `restaurants/${params.restaurant.id}/counters/seq`);
      const counterSnap = await tx.get(counterRef);

      let existingBill: ConsolidatedBill | null = null;
      if (session.billId) {
        const billSnap = await tx.get(
          doc(db, `restaurants/${params.restaurant.id}/bills/${session.billId}`),
        );
        if (billSnap.exists()) {
          existingBill = billSnap.data() as ConsolidatedBill;
          if (existingBill.status === 'paid') {
            throw new Error('This consolidated bill is already marked as PAID.');
          }
        }
      }

      let existingPayment: PaymentRecord | null = null;
      if (params.existingPaymentId) {
        const paySnap = await tx.get(
          doc(db, `restaurants/${params.restaurant.id}/payments/${params.existingPaymentId}`),
        );
        if (paySnap.exists()) {
          existingPayment = paySnap.data() as PaymentRecord;
          if (existingPayment.status === 'paid') {
            throw new Error('This payment record is already verified as PAID.');
          }
        }
      }

      const allOrderIds = Array.from(
        new Set([...(session.orderIds || []), ...(params.orderIdsHint || [])]),
      );
      const orderSnaps = await Promise.all(
        allOrderIds.map((oid) => tx.get(doc(db, `restaurants/${params.restaurant.id}/orders/${oid}`))),
      );
      const orders = orderSnaps.filter((s) => s.exists()).map((s) => s.data() as Order);

      const summary = buildConsolidatedBillSummary({
        restaurant: params.restaurant,
        orders,
        sessionDiscountAmount:
          params.sessionDiscountAmount ?? existingBill?.sessionDiscountAmount ?? 0,
      });

      if (summary.eligibleOrders.length === 0) {
        throw new Error('No non-cancelled orders exist in this session.');
      }

      const now = new Date().toISOString();
      const todayKey = formatDateKeyCompact(now, params.restaurant.timezone);

      let billId = existingBill?.id || session.billId;
      let billNumber = existingBill?.billNumber || session.billNumber;

      if (!billId || !billNumber) {
        const prevCounter = counterSnap.exists()
          ? (counterSnap.data() as SequenceCounter)
          : undefined;
        const counterState = resolveNextCounterState(
          prevCounter,
          params.restaurant.id,
          todayKey,
          { bill: 1 },
          now,
        );
        billNumber = formatSequentialCode('BILL', counterState.dateKey, counterState.billSeq);
        billId = billNumber;
        tx.set(counterRef, counterState.nextCounter);
      }

      const paymentId = existingPayment?.id || `pay_${generateRandomToken(12)}`;
      const cleanUtr =
        params.upiReferenceId?.trim().slice(0, 80) || existingPayment?.upiReferenceId || existingBill?.upiReferenceId;
      const cleanNotes = params.notes?.trim().slice(0, 300);

      const bill: ConsolidatedBill = {
        id: billId,
        billNumber,
        restaurantId: params.restaurant.id,
        sessionId: session.id,
        sessionCode: session.sessionCode,
        tableId: session.tableId,
        tableNumber: session.tableNumber,
        tableToken: session.tableToken,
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
        status: 'paid',
        paymentMethod: params.method,
        paymentId,
        ...(cleanUtr ? { upiReferenceId: cleanUtr } : {}),
        paidAt: now,
        paidByUid: params.staffUid,
        paidByName: params.staffName,
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        createdAt: existingBill?.createdAt || now,
        updatedAt: now,
      };

      const billRef = doc(db, `restaurants/${params.restaurant.id}/bills/${billId}`);
      if (existingBill) {
        tx.update(billRef, {
          orderIds: bill.orderIds,
          orderNumbers: bill.orderNumbers,
          orderSummaries: bill.orderSummaries,
          items: bill.items,
          subtotal: bill.subtotal,
          orderDiscountAmount: bill.orderDiscountAmount,
          sessionDiscountAmount: bill.sessionDiscountAmount,
          discountAmount: bill.discountAmount,
          gstRateSnapshot: bill.gstRateSnapshot,
          gstAmount: bill.gstAmount,
          serviceChargeRateSnapshot: bill.serviceChargeRateSnapshot,
          serviceChargeAmount: bill.serviceChargeAmount,
          totalAmount: bill.totalAmount,
          status: 'paid',
          paymentMethod: params.method,
          paymentId,
          ...(cleanUtr ? { upiReferenceId: cleanUtr } : {}),
          paidAt: now,
          paidByUid: params.staffUid,
          paidByName: params.staffName,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          updatedAt: now,
        });
      } else {
        tx.set(billRef, bill);
      }

      const paymentRef = doc(db, `restaurants/${params.restaurant.id}/payments/${paymentId}`);
      if (existingPayment) {
        tx.update(paymentRef, {
          status: 'paid',
          method: params.method,
          verifiedBy: params.staffUid,
          verifiedByName: params.staffName,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          updatedAt: now,
        });
      } else {
        const paymentRecord: PaymentRecord = {
          id: paymentId,
          restaurantId: params.restaurant.id,
          orderId: billId,
          orderNumber: billNumber,
          sessionId: session.id,
          sessionCode: session.sessionCode,
          billId,
          billNumber,
          tableId: session.tableId,
          tableNumber: session.tableNumber,
          method: params.method,
          amount: summary.totalAmount,
          tipAmount: 0,
          discountAmount: summary.discountAmount,
          taxAmount: summary.gstAmount,
          serviceChargeAmount: summary.serviceChargeAmount,
          ...(params.splitCount && params.splitCount > 1 ? { splitCount: params.splitCount } : {}),
          ...(cleanUtr ? { upiReferenceId: cleanUtr } : {}),
          status: 'paid',
          verifiedBy: params.staffUid,
          verifiedByName: params.staffName,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          createdAt: now,
          updatedAt: now,
        };
        tx.set(paymentRef, paymentRecord);
      }

      // Close billing session cleanly
      tx.update(sessionRef, {
        status: 'closed',
        billingStatus: 'paid',
        billId,
        billNumber,
        orderIds: summary.orderIds,
        orderCount: summary.eligibleOrders.length,
        totalAmount: summary.totalAmount,
        paidAt: now,
        closedAt: now,
        closedByUid: params.staffUid,
        closedByName: params.staffName,
        updatedAt: now,
      });

      // Mark every order in the session as financially settled WITHOUT overwriting kitchen/service status
      for (const ord of summary.eligibleOrders) {
        tx.update(doc(db, `restaurants/${params.restaurant.id}/orders/${ord.id}`), {
          paymentStatus: 'paid',
          updatedAt: now,
        });
      }

      // Release table for next dining session
      if (tableData) {
        tx.update(tableRef, {
          status: 'available',
          activeSessionId: '',
          activeSessionCode: '',
          currentOrderId: '',
          updatedAt: now,
        });
        const qrToken = tableData.qrToken || session.tableToken;
        if (qrToken) {
          tx.update(doc(db, `restaurants/${params.restaurant.id}/tableTokens/${qrToken}`), {
            activeSessionId: '',
            activeSessionCode: '',
            tableStatus: 'available',
          });
        }
      }

      // Write audit log
      const actId = `act_${generateRandomToken(10)}`;
      tx.set(doc(db, `restaurants/${params.restaurant.id}/staffActivity/${actId}`), {
        id: actId,
        restaurantId: params.restaurant.id,
        actorUid: params.staffUid,
        actorName: params.staffName,
        action: 'bill_marked_paid',
        targetId: billId,
        details: `Marked ${billNumber} (Session ${session.sessionCode}, Table ${session.tableNumber}, ${summary.eligibleOrders.length} orders) PAID via ${params.method.toUpperCase()}`,
        createdAt: now,
      });

      return { bill, paymentId, sessionId: session.id };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sessionPath);
  }
}

export async function syncOpenSessionTotals(params: {
  restaurantId: string;
  sessionId: string;
}): Promise<void> {
  const sessionPath = `restaurants/${params.restaurantId}/tableSessions/${params.sessionId}`;
  try {
    await runTransaction(db, async (tx) => {
      const sessionRef = doc(db, sessionPath);
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists()) return;
      const session = sessionSnap.data() as TableSession;
      if (session.status !== 'open' || session.billingStatus === 'paid') return;

      const tableRef = doc(db, `restaurants/${params.restaurantId}/tables/${session.tableId}`);
      const tableSnap = await tx.get(tableRef);
      const tableData = tableSnap.exists() ? (tableSnap.data() as RestaurantTable) : null;

      const orderSnaps = await Promise.all(
        (session.orderIds || []).map((oid) =>
          tx.get(doc(db, `restaurants/${params.restaurantId}/orders/${oid}`)),
        ),
      );
      const orders = orderSnaps.filter((s) => s.exists()).map((s) => s.data() as Order);
      const eligible = orders.filter((o) => o.status !== 'cancelled');
      const newTotal = roundMoney(eligible.reduce((s, o) => s + o.totalAmount, 0));
      const now = new Date().toISOString();

      if (eligible.length === 0) {
        tx.update(sessionRef, {
          status: 'closed',
          orderCount: 0,
          totalAmount: 0,
          closedAt: now,
          updatedAt: now,
        });
        if (tableData && tableData.activeSessionId === session.id) {
          tx.update(tableRef, {
            status: 'available',
            activeSessionId: '',
            activeSessionCode: '',
            currentOrderId: '',
            updatedAt: now,
          });
          if (tableData.qrToken) {
            tx.update(
              doc(db, `restaurants/${params.restaurantId}/tableTokens/${tableData.qrToken}`),
              {
                activeSessionId: '',
                activeSessionCode: '',
                tableStatus: 'available',
              },
            );
          }
        }
      } else {
        tx.update(sessionRef, {
          orderCount: eligible.length,
          totalAmount: newTotal,
          updatedAt: now,
        });
      }
    });
  } catch (err) {
    console.warn('Could not sync session totals:', err);
  }
}

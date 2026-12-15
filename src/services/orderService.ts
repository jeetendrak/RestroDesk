import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { calculateBillBreakdown, roundMoney } from '../lib/utils/currency';
import {
  formatDateKeyCompact,
  formatSequentialCode,
  resolveNextCounterState,
  syncOpenSessionTotals,
} from './sessionService';
import type {
  CartItem,
  MenuItem,
  Order,
  OrderLineItem,
  OrderStatus,
  Restaurant,
  SequenceCounter,
  TableSession,
  TableTokenLookup,
} from '../types';

export async function placeCustomerOrder(params: {
  restaurant: Restaurant;
  table: TableTokenLookup;
  tableToken: string;
  customerUid: string;
  cartItems: CartItem[];
  freshMenuItems: MenuItem[];
  customerName?: string;
  customerPhone?: string;
  notes?: string;
}): Promise<Order> {
  if (params.cartItems.length === 0) {
    throw new Error('Your cart is empty.');
  }
  if (!params.table.isActive) {
    throw new Error('This table QR is currently deactivated. Please ask staff for assistance.');
  }

  const menuMap = new Map(params.freshMenuItems.map((m) => [m.id, m]));
  const lineItems: OrderLineItem[] = [];
  let maxPrep = 10;

  for (const cart of params.cartItems) {
    const liveItem = menuMap.get(cart.menuItem.id);
    if (!liveItem || !liveItem.isAvailable) {
      throw new Error(`${cart.menuItem.name} is currently unavailable. Please remove it from cart.`);
    }

    const variantDelta = cart.selectedVariant
      ? liveItem.variants.find((v) => v.id === cart.selectedVariant?.id)?.priceDelta ?? 0
      : 0;

    const validAddons = cart.selectedAddons
      .map((a) => liveItem.addons.find((la) => la.id === a.id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));

    const addonSum = validAddons.reduce((sum, a) => sum + a.price, 0);
    const unitPrice = roundMoney(liveItem.price + variantDelta + addonSum);
    const lineTotal = roundMoney(unitPrice * cart.quantity);
    maxPrep = Math.max(maxPrep, liveItem.prepTimeMins || 15);

    const resolvedFoodType =
      liveItem.foodType === 'veg' || liveItem.foodType === 'nonVeg'
        ? liveItem.foodType
        : undefined;

    lineItems.push({
      menuItemId: liveItem.id,
      name: liveItem.name,
      categoryId: liveItem.categoryId,
      unitPrice,
      quantity: cart.quantity,
      ...(resolvedFoodType ? { foodType: resolvedFoodType } : {}),
      isVeg: resolvedFoodType ? resolvedFoodType === 'veg' : Boolean(liveItem.isVeg),
      ...(cart.selectedVariant ? { selectedVariant: cart.selectedVariant } : {}),
      selectedAddons: validAddons,
      ...(cart.specialInstructions.trim()
        ? { specialInstructions: cart.specialInstructions.trim().slice(0, 200) }
        : {}),
      lineTotal,
    });
  }

  const subtotal = roundMoney(lineItems.reduce((acc, item) => acc + item.lineTotal, 0));
  const breakdown = calculateBillBreakdown({
    subtotal,
    gstEnabled: params.restaurant.gstEnabled,
    gstRate: params.restaurant.gstRate,
    serviceChargeEnabled: params.restaurant.serviceChargeEnabled,
    serviceChargeRate: params.restaurant.serviceChargeRate,
    discountAmount: 0,
  });

  const cleanName = params.customerName?.trim().slice(0, 100) || '';
  const cleanPhone = params.customerPhone?.trim().slice(0, 30) || '';
  const cleanNotes = params.notes?.trim().slice(0, 400) || '';

  const ordersPath = `restaurants/${params.restaurant.id}/orders`;
  try {
    return await runTransaction(db, async (tx) => {
      const tokenRef = doc(db, `restaurants/${params.restaurant.id}/tableTokens/${params.tableToken}`);
      const tokenSnap = await tx.get(tokenRef);
      if (!tokenSnap.exists()) {
        throw new Error('This table QR token is invalid.');
      }
      const tokenData = tokenSnap.data() as TableTokenLookup;
      if (!tokenData.isActive) {
        throw new Error('This table QR is currently deactivated.');
      }

      let existingSession: TableSession | null = null;
      if (tokenData.activeSessionId) {
        const sessSnap = await tx.get(
          doc(db, `restaurants/${params.restaurant.id}/tableSessions/${tokenData.activeSessionId}`),
        );
        if (sessSnap.exists()) {
          const candidate = sessSnap.data() as TableSession;
          if (candidate.status === 'open' && candidate.billingStatus !== 'paid') {
            existingSession = candidate;
          }
        }
      }

      const counterRef = doc(db, `restaurants/${params.restaurant.id}/counters/seq`);
      const counterSnap = await tx.get(counterRef);
      const prevCounter = counterSnap.exists()
        ? (counterSnap.data() as SequenceCounter)
        : undefined;

      const now = new Date().toISOString();
      const todayKey = formatDateKeyCompact(now, params.restaurant.timezone);
      const needsNewSession = !existingSession;

      const counterState = resolveNextCounterState(
        prevCounter,
        params.restaurant.id,
        todayKey,
        { order: 1, session: needsNewSession ? 1 : 0 },
        now,
        { tableId: tokenData.tableId, tableToken: params.tableToken },
      );

      const orderNumber = formatSequentialCode('ORD', counterState.dateKey, counterState.orderSeq);
      const orderId = orderNumber;

      let sessionId: string;
      let sessionCode: string;

      if (existingSession) {
        sessionId = existingSession.id;
        sessionCode = existingSession.sessionCode;
      } else {
        sessionCode = formatSequentialCode('SES', counterState.dateKey, counterState.sessionSeq);
        sessionId = sessionCode;
      }

      const order: Order = {
        id: orderId,
        orderNumber,
        restaurantId: params.restaurant.id,
        tableId: tokenData.tableId,
        tableCode: tokenData.tableCode,
        tableNumber: tokenData.tableNumber,
        tableToken: params.tableToken,
        sessionId,
        sessionCode,
        customerUid: params.customerUid,
        ...(cleanName ? { customerName: cleanName } : {}),
        ...(cleanPhone ? { customerPhone: cleanPhone } : {}),
        items: lineItems,
        subtotal: breakdown.subtotal,
        gstRateSnapshot: params.restaurant.gstEnabled ? params.restaurant.gstRate : 0,
        gstAmount: breakdown.gstAmount,
        serviceChargeRateSnapshot: params.restaurant.serviceChargeEnabled
          ? params.restaurant.serviceChargeRate
          : 0,
        serviceChargeAmount: breakdown.serviceChargeAmount,
        discountAmount: 0,
        totalAmount: breakdown.totalAmount,
        estimatedPrepMins: maxPrep,
        status: 'new',
        paymentStatus: 'pending',
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        createdAt: now,
        updatedAt: now,
      };

      const sessionRef = doc(db, `restaurants/${params.restaurant.id}/tableSessions/${sessionId}`);

      tx.set(counterRef, counterState.nextCounter);

      if (existingSession) {
        const nextOrderIds = [...(existingSession.orderIds || []), orderId];
        tx.update(sessionRef, {
          orderIds: nextOrderIds,
          orderCount: nextOrderIds.length,
          totalAmount: roundMoney((existingSession.totalAmount || 0) + order.totalAmount),
          ...(cleanName && !existingSession.customerName ? { customerName: cleanName } : {}),
          ...(cleanPhone && !existingSession.customerPhone ? { customerPhone: cleanPhone } : {}),
          updatedAt: now,
        });
      } else {
        const newSession: TableSession = {
          id: sessionId,
          sessionCode,
          restaurantId: params.restaurant.id,
          tableId: tokenData.tableId,
          tableCode: tokenData.tableCode,
          tableNumber: tokenData.tableNumber,
          tableName: tokenData.tableName,
          tableToken: params.tableToken,
          status: 'open',
          billingStatus: 'not_requested',
          orderIds: [orderId],
          orderCount: 1,
          totalAmount: order.totalAmount,
          ...(cleanName ? { customerName: cleanName } : {}),
          ...(cleanPhone ? { customerPhone: cleanPhone } : {}),
          startedAt: now,
          createdAt: now,
          updatedAt: now,
        };
        tx.set(sessionRef, newSession);
      }

      tx.set(doc(db, `${ordersPath}/${orderId}`), order);

      tx.update(tokenRef, {
        activeSessionId: sessionId,
        activeSessionCode: sessionCode,
        tableStatus: 'occupied',
      });

      tx.update(doc(db, `restaurants/${params.restaurant.id}/tables/${tokenData.tableId}`), {
        status: 'occupied',
        activeSessionId: sessionId,
        activeSessionCode: sessionCode,
        currentOrderId: orderId,
        updatedAt: now,
      });

      return order;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ordersPath);
  }
}

export async function listOrders(restaurantId: string, maxCount = 200): Promise<Order[]> {
  const path = `restaurants/${restaurantId}/orders`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderStatus(
  restaurantId: string,
  orderId: string,
  status: OrderStatus,
  sessionId?: string,
): Promise<void> {
  const path = `restaurants/${restaurantId}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      updatedAt: new Date().toISOString(),
    });
    if (sessionId) {
      void syncOpenSessionTotals({ restaurantId, sessionId });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderByStaff(
  restaurantId: string,
  order: Order,
  updates: {
    items?: OrderLineItem[];
    discountAmount?: number;
    notes?: string;
    status?: OrderStatus;
  },
): Promise<void> {
  const path = `restaurants/${restaurantId}/orders/${order.id}`;
  const items = updates.items ?? order.items;
  const subtotal = roundMoney(items.reduce((s, item) => s + item.lineTotal, 0));
  const discount = roundMoney(
    Math.min(subtotal, Math.max(0, updates.discountAmount ?? order.discountAmount ?? 0)),
  );
  const taxable = roundMoney(subtotal - discount);
  const gstAmount = roundMoney((taxable * (order.gstRateSnapshot || 0)) / 100);
  const serviceChargeAmount = roundMoney((taxable * (order.serviceChargeRateSnapshot || 0)) / 100);
  const totalAmount = roundMoney(taxable + gstAmount + serviceChargeAmount);

  try {
    await updateDoc(doc(db, path), {
      items,
      subtotal,
      discountAmount: discount,
      gstAmount,
      serviceChargeAmount,
      totalAmount,
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      updatedAt: new Date().toISOString(),
    });
    if (order.sessionId) {
      await syncOpenSessionTotals({ restaurantId, sessionId: order.sessionId });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

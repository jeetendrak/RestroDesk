import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { calculateBillBreakdown, roundMoney } from '../lib/utils/currency';
import { generateRandomToken } from '../lib/validation/schemas';
import type {
  CartItem,
  MenuItem,
  Order,
  OrderLineItem,
  OrderStatus,
  Restaurant,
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

    lineItems.push({
      menuItemId: liveItem.id,
      name: liveItem.name,
      categoryId: liveItem.categoryId,
      unitPrice,
      quantity: cart.quantity,
      isVeg: liveItem.isVeg,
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

  const orderId = `ord_${generateRandomToken(12)}`;
  const shortNum = Math.floor(1000 + Math.random() * 9000);
  const orderNumber = `RF-${shortNum}`;
  const now = new Date().toISOString();

  const order: Order = {
    id: orderId,
    orderNumber,
    restaurantId: params.restaurant.id,
    tableId: params.table.tableId,
    tableCode: params.table.tableCode,
    tableNumber: params.table.tableNumber,
    tableToken: params.tableToken,
    customerUid: params.customerUid,
    ...(params.customerName?.trim() ? { customerName: params.customerName.trim().slice(0, 100) } : {}),
    ...(params.customerPhone?.trim() ? { customerPhone: params.customerPhone.trim().slice(0, 30) } : {}),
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
    ...(params.notes?.trim() ? { notes: params.notes.trim().slice(0, 400) } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const path = `restaurants/${params.restaurant.id}/orders/${orderId}`;
  try {
    await setDoc(doc(db, path), order);
    return order;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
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
): Promise<void> {
  const path = `restaurants/${restaurantId}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      updatedAt: new Date().toISOString(),
    });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

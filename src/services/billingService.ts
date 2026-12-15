import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { generateRandomToken } from '../lib/validation/schemas';
import type { Order, PaymentMethod, PaymentRecord, PaymentStatus } from '../types';

export async function submitCustomerUpiReference(params: {
  order: Order;
  tableToken: string;
  customerUid: string;
  upiReferenceId: string;
  tipAmount?: number;
}): Promise<PaymentRecord> {
  const refCode = params.upiReferenceId.trim();
  if (refCode.length < 4) {
    throw new Error('Please enter a valid UPI Transaction / UTR Reference ID.');
  }

  const id = `pay_${generateRandomToken(12)}`;
  const now = new Date().toISOString();
  const tipAmount = Math.max(0, params.tipAmount ?? 0);

  const record: PaymentRecord = {
    id,
    restaurantId: params.order.restaurantId,
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    tableId: params.order.tableId,
    tableNumber: params.order.tableNumber,
    tableToken: params.tableToken,
    customerUid: params.customerUid,
    method: 'upi',
    amount: params.order.totalAmount + tipAmount,
    tipAmount,
    discountAmount: params.order.discountAmount,
    taxAmount: params.order.gstAmount,
    serviceChargeAmount: params.order.serviceChargeAmount,
    upiReferenceId: refCode.slice(0, 80),
    status: 'unverified',
    createdAt: now,
    updatedAt: now,
  };

  const path = `restaurants/${params.order.restaurantId}/payments/${id}`;
  try {
    await setDoc(doc(db, path), record);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordStaffPayment(params: {
  order: Order;
  method: PaymentMethod;
  amount: number;
  tipAmount?: number;
  splitCount?: number;
  upiReferenceId?: string;
  status: PaymentStatus;
  staffUid: string;
  staffName: string;
  notes?: string;
}): Promise<PaymentRecord> {
  const id = `pay_${generateRandomToken(12)}`;
  const now = new Date().toISOString();

  const record: PaymentRecord = {
    id,
    restaurantId: params.order.restaurantId,
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    tableId: params.order.tableId,
    tableNumber: params.order.tableNumber,
    method: params.method,
    amount: params.amount,
    tipAmount: params.tipAmount ?? 0,
    discountAmount: params.order.discountAmount,
    taxAmount: params.order.gstAmount,
    serviceChargeAmount: params.order.serviceChargeAmount,
    ...(params.splitCount ? { splitCount: params.splitCount } : {}),
    ...(params.upiReferenceId ? { upiReferenceId: params.upiReferenceId } : {}),
    status: params.status,
    verifiedBy: params.staffUid,
    verifiedByName: params.staffName,
    ...(params.notes ? { notes: params.notes } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const path = `restaurants/${params.order.restaurantId}/payments/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, path), record);
    batch.update(doc(db, `restaurants/${params.order.restaurantId}/orders/${params.order.id}`), {
      paymentStatus: params.status,
      updatedAt: now,
    });
    const actId = `act_${generateRandomToken(10)}`;
    batch.set(doc(db, `restaurants/${params.order.restaurantId}/staffActivity/${actId}`), {
      id: actId,
      restaurantId: params.order.restaurantId,
      actorUid: params.staffUid,
      actorName: params.staffName,
      action: `payment_${params.status}`,
      targetId: params.order.id,
      details: `Recorded ${params.method.toUpperCase()} payment (${params.status}) for Order #${params.order.orderNumber}`,
      createdAt: now,
    });
    await batch.commit();
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function verifyOrUpdatePayment(params: {
  restaurantId: string;
  payment: PaymentRecord;
  newStatus: PaymentStatus;
  staffUid: string;
  staffName: string;
  notes?: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const path = `restaurants/${params.restaurantId}/payments/${params.payment.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, path), {
      status: params.newStatus,
      verifiedBy: params.staffUid,
      verifiedByName: params.staffName,
      ...(params.notes !== undefined ? { notes: params.notes } : {}),
      updatedAt: now,
    });
    if (params.payment.billId) {
      batch.update(doc(db, `restaurants/${params.restaurantId}/bills/${params.payment.billId}`), {
        status: params.newStatus,
        ...(params.notes !== undefined ? { notes: params.notes } : {}),
        updatedAt: now,
      });
    } else {
      batch.update(doc(db, `restaurants/${params.restaurantId}/orders/${params.payment.orderId}`), {
        paymentStatus: params.newStatus,
        updatedAt: now,
      });
    }
    const actId = `act_${generateRandomToken(10)}`;
    batch.set(doc(db, `restaurants/${params.restaurantId}/staffActivity/${actId}`), {
      id: actId,
      restaurantId: params.restaurantId,
      actorUid: params.staffUid,
      actorName: params.staffName,
      action: `payment_verified_${params.newStatus}`,
      targetId: params.payment.id,
      details: `Updated payment #${params.payment.billNumber || params.payment.orderNumber} to ${params.newStatus}`,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listPayments(restaurantId: string, maxCount = 250): Promise<PaymentRecord[]> {
  const path = `restaurants/${restaurantId}/payments`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PaymentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

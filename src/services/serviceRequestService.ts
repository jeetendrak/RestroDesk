import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { generateRandomToken } from '../lib/validation/schemas';
import type {
  ServiceRequest,
  ServiceRequestStatus,
  ServiceRequestType,
  TableTokenLookup,
} from '../types';

export async function createServiceRequest(params: {
  restaurantId: string;
  table: TableTokenLookup;
  tableToken: string;
  customerUid: string;
  type: ServiceRequestType;
  message?: string;
}): Promise<ServiceRequest> {
  const id = `req_${generateRandomToken(12)}`;
  const now = new Date().toISOString();
  const payload: ServiceRequest = {
    id,
    restaurantId: params.restaurantId,
    tableId: params.table.tableId,
    tableNumber: params.table.tableNumber,
    tableToken: params.tableToken,
    customerUid: params.customerUid,
    type: params.type,
    ...(params.message?.trim() ? { message: params.message.trim().slice(0, 300) } : {}),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  const path = `restaurants/${params.restaurantId}/serviceRequests/${id}`;
  try {
    await setDoc(doc(db, path), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateServiceRequestStatus(
  restaurantId: string,
  requestId: string,
  status: ServiceRequestStatus,
  staffUid: string,
  staffName: string,
): Promise<void> {
  const path = `restaurants/${restaurantId}/serviceRequests/${requestId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      handledBy: staffUid,
      handledByName: staffName,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { generateRandomToken, slugify } from '../lib/validation/schemas';
import type { RestaurantTable, TableStatus, TableTokenLookup } from '../types';

export async function listTables(restaurantId: string): Promise<RestaurantTable[]> {
  const path = `restaurants/${restaurantId}/tables`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      limit(150),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RestaurantTable)
      .sort((a, b) => a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTable(
  restaurantId: string,
  input: {
    tableNumber: string;
    name: string;
    capacity: number;
    location: string;
    status: TableStatus;
    isActive: boolean;
  },
): Promise<RestaurantTable> {
  const id = `tbl_${generateRandomToken(12)}`;
  const qrToken = generateRandomToken(28);
  const tableCode = slugify(`t-${input.tableNumber}`) || `table-${generateRandomToken(4)}`;
  const now = new Date().toISOString();

  const table: RestaurantTable = {
    id,
    restaurantId,
    tableCode,
    tableNumber: input.tableNumber,
    name: input.name,
    capacity: input.capacity,
    location: input.location,
    status: input.status,
    isActive: input.isActive,
    qrToken,
    activeSessionId: '',
    activeSessionCode: '',
    createdAt: now,
    updatedAt: now,
  };

  const tokenDoc: TableTokenLookup = {
    restaurantId,
    tableId: id,
    tableCode,
    tableNumber: input.tableNumber,
    tableName: input.name,
    isActive: input.isActive,
    activeSessionId: '',
    activeSessionCode: '',
    tableStatus: input.status,
  };

  const path = `restaurants/${restaurantId}/tables/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, path), table);
    batch.set(doc(db, `restaurants/${restaurantId}/tableTokens/${qrToken}`), tokenDoc);
    await batch.commit();
    return table;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTable(
  restaurantId: string,
  table: RestaurantTable,
  updates: Partial<Pick<RestaurantTable, 'tableNumber' | 'name' | 'capacity' | 'location' | 'status' | 'isActive'>>,
): Promise<void> {
  const path = `restaurants/${restaurantId}/tables/${table.id}`;
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, path), {
      ...updates,
      updatedAt: now,
    });
    batch.update(doc(db, `restaurants/${restaurantId}/tableTokens/${table.qrToken}`), {
      ...(updates.tableNumber !== undefined ? { tableNumber: updates.tableNumber } : {}),
      ...(updates.name !== undefined ? { tableName: updates.name } : {}),
      ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
      ...(updates.status !== undefined ? { tableStatus: updates.status } : {}),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function regenerateTableToken(
  restaurantId: string,
  table: RestaurantTable,
): Promise<string> {
  const newToken = generateRandomToken(28);
  const path = `restaurants/${restaurantId}/tables/${table.id}`;
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, `restaurants/${restaurantId}/tableTokens/${table.qrToken}`));
    batch.set(doc(db, `restaurants/${restaurantId}/tableTokens/${newToken}`), {
      restaurantId,
      tableId: table.id,
      tableCode: table.tableCode,
      tableNumber: table.tableNumber,
      tableName: table.name,
      isActive: table.isActive,
      activeSessionId: table.activeSessionId || '',
      activeSessionCode: table.activeSessionCode || '',
      tableStatus: table.status,
    } satisfies TableTokenLookup);
    batch.update(doc(db, path), {
      qrToken: newToken,
      updatedAt: now,
    });
    await batch.commit();
    return newToken;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTable(restaurantId: string, table: RestaurantTable): Promise<void> {
  const path = `restaurants/${restaurantId}/tables/${table.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, path));
    batch.delete(doc(db, `restaurants/${restaurantId}/tableTokens/${table.qrToken}`));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function validateTableToken(
  restaurantId: string,
  qrToken: string,
): Promise<TableTokenLookup | null> {
  if (!qrToken) return null;
  const path = `restaurants/${restaurantId}/tableTokens/${qrToken}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    return snap.data() as TableTokenLookup;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function setTableStatus(
  restaurantId: string,
  tableId: string,
  status: TableStatus,
): Promise<void> {
  const path = `restaurants/${restaurantId}/tables/${tableId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

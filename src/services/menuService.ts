import {
  collection,
  deleteDoc,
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
import { generateRandomToken } from '../lib/validation/schemas';
import type { FoodType, MenuCategory, MenuItem } from '../types';

export async function listCategories(restaurantId: string): Promise<MenuCategory[]> {
  const path = `restaurants/${restaurantId}/categories`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      orderBy('sortOrder', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MenuCategory);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCategory(
  restaurantId: string,
  category: Omit<MenuCategory, 'id' | 'restaurantId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<MenuCategory> {
  const id = existingId || `cat_${generateRandomToken(12)}`;
  const path = `restaurants/${restaurantId}/categories/${id}`;
  const now = new Date().toISOString();
  try {
    if (existingId) {
      await updateDoc(doc(db, path), {
        ...category,
        updatedAt: now,
      });
      return { id, restaurantId, ...category, createdAt: now, updatedAt: now };
    }
    const payload: MenuCategory = {
      id,
      restaurantId,
      ...category,
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(doc(db, path), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategory(restaurantId: string, categoryId: string): Promise<void> {
  const path = `restaurants/${restaurantId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listMenuItems(restaurantId: string): Promise<MenuItem[]> {
  const path = `restaurants/${restaurantId}/menuItems`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      limit(300),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MenuItem)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMenuItem(
  restaurantId: string,
  item: Omit<MenuItem, 'id' | 'restaurantId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<MenuItem> {
  const id = existingId || `item_${generateRandomToken(12)}`;
  const path = `restaurants/${restaurantId}/menuItems/${id}`;
  const now = new Date().toISOString();
  try {
    if (existingId) {
      await updateDoc(doc(db, path), {
        ...item,
        updatedAt: now,
      });
      return { id, restaurantId, ...item, createdAt: now, updatedAt: now };
    }
    const payload: MenuItem = {
      id,
      restaurantId,
      ...item,
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(doc(db, path), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleMenuItemAvailability(
  restaurantId: string,
  itemId: string,
  isAvailable: boolean,
): Promise<void> {
  const path = `restaurants/${restaurantId}/menuItems/${itemId}`;
  try {
    await updateDoc(doc(db, path), {
      isAvailable,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function classifyMenuItemFoodType(
  restaurantId: string,
  itemId: string,
  foodType: FoodType,
): Promise<void> {
  const path = `restaurants/${restaurantId}/menuItems/${itemId}`;
  try {
    await updateDoc(doc(db, path), {
      foodType,
      isVeg: foodType === 'veg',
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMenuItem(restaurantId: string, itemId: string): Promise<void> {
  const path = `restaurants/${restaurantId}/menuItems/${itemId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

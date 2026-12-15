import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { generateRandomToken, slugify } from '../lib/validation/schemas';
import type { Restaurant, RestaurantMember, UserProfile } from '../types';

export async function ensureUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const now = new Date().toISOString();
    const profile: UserProfile = {
      uid: params.uid,
      email: params.email,
      displayName: params.displayName || params.email.split('@')[0] || 'Owner',
      restaurantIds: [],
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createRestaurantWithOnboarding(params: {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  data: Omit<
    Restaurant,
    'id' | 'ownerId' | 'slug' | 'isActive' | 'onboardingCompleted' | 'createdAt' | 'updatedAt'
  >;
}): Promise<Restaurant> {
  const restaurantId = `rest_${generateRandomToken(14)}`;
  const baseSlug = slugify(params.data.name) || 'restaurant';
  let slug = baseSlug;

  // Ensure slug uniqueness by checking restaurantSlugs/{slug}
  try {
    const existingSlugSnap = await getDoc(doc(db, 'restaurantSlugs', baseSlug));
    if (existingSlugSnap.exists()) {
      slug = `${baseSlug}-${generateRandomToken(4).toLowerCase()}`;
    }
  } catch {
    slug = `${baseSlug}-${generateRandomToken(4).toLowerCase()}`;
  }

  const now = new Date().toISOString();
  const restaurant: Restaurant = {
    ...params.data,
    id: restaurantId,
    ownerId: params.ownerUid,
    slug,
    isActive: true,
    onboardingCompleted: true,
    createdAt: now,
    updatedAt: now,
  };

  const member: RestaurantMember = {
    uid: params.ownerUid,
    email: params.ownerEmail,
    name: params.ownerName || params.ownerEmail.split('@')[0] || 'Owner',
    role: 'owner',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', restaurantId), restaurant);
    batch.set(doc(db, 'restaurantSlugs', slug), {
      restaurantId,
      ownerId: params.ownerUid,
      slug,
      createdAt: now,
    });
    batch.set(doc(db, 'restaurants', restaurantId, 'members', params.ownerUid), member);
    batch.set(doc(db, 'restaurants', restaurantId, 'settings', 'general'), {
      restaurantId,
      currency: restaurant.currency,
      timezone: restaurant.timezone,
      openingHours: restaurant.openingHours,
      gstEnabled: restaurant.gstEnabled,
      gstRate: restaurant.gstRate,
      serviceChargeEnabled: restaurant.serviceChargeEnabled,
      serviceChargeRate: restaurant.serviceChargeRate,
      updatedAt: now,
    });
    batch.set(doc(db, 'restaurants', restaurantId, 'settings', 'payment'), {
      restaurantId,
      upiId: restaurant.upiId,
      upiPayeeName: restaurant.upiPayeeName,
      upiInstructions: restaurant.upiInstructions,
      updatedAt: now,
    });
    batch.set(
      doc(db, 'users', params.ownerUid),
      {
        uid: params.ownerUid,
        email: params.ownerEmail,
        displayName: params.ownerName || params.ownerEmail.split('@')[0],
        restaurantIds: arrayUnion(restaurantId),
        defaultRestaurantId: restaurantId,
        updatedAt: now,
      },
      { merge: true },
    );

    await batch.commit();
    return restaurant;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restaurants/${restaurantId}`);
  }
}

export async function getRestaurantById(restaurantId: string): Promise<Restaurant | null> {
  const path = `restaurants/${restaurantId}`;
  try {
    const snap = await getDoc(doc(db, 'restaurants', restaurantId));
    return snap.exists() ? (snap.data() as Restaurant) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getRestaurantBySlug(slug: string): Promise<Restaurant | null> {
  const path = `restaurantSlugs/${slug}`;
  try {
    const slugSnap = await getDoc(doc(db, 'restaurantSlugs', slug));
    if (!slugSnap.exists()) return null;
    const { restaurantId } = slugSnap.data() as { restaurantId: string };
    return await getRestaurantById(restaurantId);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getUserRestaurants(
  uid: string,
  restaurantIds: string[],
  isPlatformAdmin = false,
): Promise<Restaurant[]> {
  const resultsById = new Map<string, Restaurant>();
  const uniqueIds = Array.from(new Set(restaurantIds));

  for (const rid of uniqueIds) {
    try {
      const r = await getRestaurantById(rid);
      if (r) resultsById.set(r.id, r);
    } catch {
      // Skip inaccessible restaurant references
    }
  }

  if (isPlatformAdmin) {
    try {
      const q = query(collection(db, 'restaurants'), limit(50));
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const rest = d.data() as Restaurant;
        resultsById.set(rest.id, rest);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'restaurants');
    }
  } else if (resultsById.size === 0) {
    try {
      const q = query(
        collection(db, 'restaurants'),
        where('ownerId', '==', uid),
        limit(20),
      );
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const rest = d.data() as Restaurant;
        resultsById.set(rest.id, rest);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'restaurants');
    }
  }

  return Array.from(resultsById.values());
}

export async function updateRestaurantSettings(
  restaurantId: string,
  updates: Partial<Restaurant>,
): Promise<void> {
  const path = `restaurants/${restaurantId}`;
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', restaurantId), {
      ...updates,
      updatedAt: now,
    });
    batch.set(
      doc(db, 'restaurants', restaurantId, 'settings', 'general'),
      {
        restaurantId,
        ...(updates.currency !== undefined ? { currency: updates.currency } : {}),
        ...(updates.timezone !== undefined ? { timezone: updates.timezone } : {}),
        ...(updates.openingHours !== undefined ? { openingHours: updates.openingHours } : {}),
        ...(updates.gstEnabled !== undefined ? { gstEnabled: updates.gstEnabled } : {}),
        ...(updates.gstRate !== undefined ? { gstRate: updates.gstRate } : {}),
        ...(updates.serviceChargeEnabled !== undefined
          ? { serviceChargeEnabled: updates.serviceChargeEnabled }
          : {}),
        ...(updates.serviceChargeRate !== undefined
          ? { serviceChargeRate: updates.serviceChargeRate }
          : {}),
        updatedAt: now,
      },
      { merge: true },
    );
    batch.set(
      doc(db, 'restaurants', restaurantId, 'settings', 'payment'),
      {
        restaurantId,
        ...(updates.upiId !== undefined ? { upiId: updates.upiId } : {}),
        ...(updates.upiPayeeName !== undefined ? { upiPayeeName: updates.upiPayeeName } : {}),
        ...(updates.upiInstructions !== undefined
          ? { upiInstructions: updates.upiInstructions }
          : {}),
        updatedAt: now,
      },
      { merge: true },
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function switchDefaultRestaurant(uid: string, restaurantId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      defaultRestaurantId: restaurantId,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

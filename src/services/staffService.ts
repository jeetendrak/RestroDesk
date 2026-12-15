import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { generateRandomToken } from '../lib/validation/schemas';
import type { RestaurantMember, StaffActivity, StaffInvite, StaffRole } from '../types';

export async function listStaffMembers(restaurantId: string): Promise<RestaurantMember[]> {
  const path = `restaurants/${restaurantId}/members`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RestaurantMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getMemberRole(
  restaurantId: string,
  uid: string,
): Promise<RestaurantMember | null> {
  const path = `restaurants/${restaurantId}/members/${uid}`;
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists() ? (snap.data() as RestaurantMember) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createStaffInvite(params: {
  restaurantId: string;
  restaurantName: string;
  email: string;
  name: string;
  role: Exclude<StaffRole, 'owner'>;
  invitedByUid: string;
}): Promise<StaffInvite> {
  const inviteCode = generateRandomToken(10).toUpperCase();
  const now = new Date().toISOString();
  const invite: StaffInvite = {
    id: inviteCode,
    restaurantId: params.restaurantId,
    restaurantName: params.restaurantName,
    email: params.email.trim().toLowerCase(),
    name: params.name.trim(),
    role: params.role,
    inviteCode,
    status: 'pending',
    invitedBy: params.invitedByUid,
    createdAt: now,
  };

  const path = `restaurants/${params.restaurantId}/staffInvites/${inviteCode}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, path), invite);
    batch.set(doc(db, `inviteCodes/${inviteCode}`), invite);
    await batch.commit();
    return invite;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listStaffInvites(restaurantId: string): Promise<StaffInvite[]> {
  const path = `restaurants/${restaurantId}/staffInvites`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StaffInvite);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function revokeStaffInvite(restaurantId: string, inviteCode: string): Promise<void> {
  const path = `restaurants/${restaurantId}/staffInvites/${inviteCode}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, path));
    batch.delete(doc(db, `inviteCodes/${inviteCode}`));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function acceptStaffInviteByCode(params: {
  inviteCode: string;
  uid: string;
  email: string;
  displayName: string;
}): Promise<StaffInvite> {
  const code = params.inviteCode.trim().toUpperCase();
  const lookupPath = `inviteCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, lookupPath));
    if (!snap.exists()) {
      throw new Error('Invite code not found or already used.');
    }
    const invite = snap.data() as StaffInvite;
    if (invite.status !== 'pending') {
      throw new Error('This invite has already been claimed or revoked.');
    }
    if (invite.email.toLowerCase() !== params.email.toLowerCase()) {
      throw new Error(`This invite was issued for ${invite.email}. Sign in with that email to accept.`);
    }

    const now = new Date().toISOString();
    const member: RestaurantMember = {
      uid: params.uid,
      email: params.email,
      name: params.displayName || invite.name,
      role: invite.role,
      isActive: true,
      inviteCode: code,
      createdAt: now,
      updatedAt: now,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, `restaurants/${invite.restaurantId}/members/${params.uid}`), member);
    batch.update(doc(db, `inviteCodes/${code}`), { status: 'accepted' });
    batch.update(doc(db, `restaurants/${invite.restaurantId}/staffInvites/${code}`), {
      status: 'accepted',
    });
    batch.set(
      doc(db, `users/${params.uid}`),
      {
        uid: params.uid,
        email: params.email,
        displayName: params.displayName || invite.name,
        restaurantIds: arrayUnion(invite.restaurantId),
        defaultRestaurantId: invite.restaurantId,
        updatedAt: now,
      },
      { merge: true },
    );
    await batch.commit();
    return invite;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, lookupPath);
  }
}

export async function updateMemberRoleOrStatus(
  restaurantId: string,
  memberUid: string,
  updates: { role?: StaffRole; isActive?: boolean },
): Promise<void> {
  const path = `restaurants/${restaurantId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, path), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeMember(restaurantId: string, memberUid: string): Promise<void> {
  const path = `restaurants/${restaurantId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listStaffActivity(restaurantId: string): Promise<StaffActivity[]> {
  const path = `restaurants/${restaurantId}/staffActivity`;
  try {
    const q = query(
      collection(db, path),
      where('restaurantId', '==', restaurantId),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StaffActivity);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth } from './config';

const googleProvider = new GoogleAuthProvider();

export const PLATFORM_ADMIN_EMAIL = 'jeetendrakulkarni1@gmail.com';

export function isPlatformAdminUser(
  user: Pick<User, 'email' | 'emailVerified' | 'isAnonymous'> | null | undefined,
): boolean {
  if (!user || user.isAnonymous || !user.email) return false;
  return user.email.trim().toLowerCase() === PLATFORM_ADMIN_EMAIL && user.emailVerified === true;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: displayName.trim() });
  try {
    await sendEmailVerification(cred.user);
  } catch (err) {
    console.warn('Email verification could not be sent immediately:', err);
  }
  return cred.user;
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function loginWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

const GUEST_UID_STORAGE_KEY = 'restoflow_guest_session_uid';

function getOrCreateLocalGuestUid(): string {
  if (typeof window !== 'undefined') {
    const existing = window.localStorage.getItem(GUEST_UID_STORAGE_KEY);
    if (existing && /^guest_[a-zA-Z0-9]{16,40}$/.test(existing)) {
      return existing;
    }
    const array = new Uint8Array(12);
    crypto.getRandomValues(array);
    const hex = Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('');
    const nextId = `guest_${hex}`;
    window.localStorage.setItem(GUEST_UID_STORAGE_KEY, nextId);
    return nextId;
  }
  return `guest_${Date.now().toString(36)}0000000000`;
}

export interface CustomerSession {
  uid: string;
  isFirebaseSignedIn: boolean;
}

export async function ensureAnonymousCustomerSession(): Promise<CustomerSession> {
  await auth.authStateReady();
  if (auth.currentUser) {
    return { uid: auth.currentUser.uid, isFirebaseSignedIn: true };
  }
  try {
    const cred = await signInAnonymously(auth);
    return { uid: cred.user.uid, isFirebaseSignedIn: true };
  } catch {
    return { uid: getOrCreateLocalGuestUid(), isFirebaseSignedIn: false };
  }
}

export async function sendResetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (auth.currentUser && !auth.currentUser.emailVerified) {
    await sendEmailVerification(auth.currentUser);
  }
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

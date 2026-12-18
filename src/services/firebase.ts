import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import { AuthUserProfile } from '../types';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export function getFirebaseEnvConfig(): FirebaseEnvConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return {
    apiKey: (env.VITE_FIREBASE_API_KEY || '').trim(),
    authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
    projectId: (env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
    messagingSenderId: (env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
    appId: (env.VITE_FIREBASE_APP_ID || '').trim(),
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseEnvConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  if (cachedApp) return cachedApp;
  const existing = getApps();
  cachedApp = existing.length > 0 ? existing[0] : initializeApp(getFirebaseEnvConfig());
  return cachedApp;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedAuth) cachedAuth = getAuth(app);
  return cachedAuth;
}

export function getFirebaseDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedDb) cachedDb = getFirestore(app);
  return cachedDb;
}

export function toAuthUserProfile(user: User | null): AuthUserProfile | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    isGuest: false,
  };
}

export function subscribeAuthChanges(cb: (user: AuthUserProfile | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (u) => cb(toAuthUserProfile(u)));
}

export async function signInWithGoogle(): Promise<AuthUserProfile> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình. Hãy dùng Chế độ Khách hoặc thêm biến VITE_FIREBASE_*.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return toAuthUserProfile(cred.user)!;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUserProfile> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return toAuthUserProfile(cred.user)!;
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthUserProfile> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return toAuthUserProfile(cred.user)!;
}

export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

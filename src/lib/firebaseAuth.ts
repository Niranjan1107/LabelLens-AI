import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type Auth } from 'firebase/auth';

interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

function resolveFirebaseConfig(): FirebaseClientConfig | null {
  const env = import.meta.env;
  const apiKey = env.VITE_FIREBASE_API_KEY?.trim();
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim();

  if (!apiKey || !authDomain || !projectId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
    appId: env.VITE_FIREBASE_APP_ID?.trim() || '',
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const config = resolveFirebaseConfig();
  if (!config) return null;

  cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(config);
  cachedAuth = getAuth(cachedApp);
  return cachedAuth;
}

export function isFirebaseConfigured(): boolean {
  return resolveFirebaseConfig() !== null;
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

function formatFirebaseError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return new Error(
        `Google Sign-In blocked: "${host}" is not in Firebase Console → Authentication → Settings → Authorized domains.`
      );
    case 'auth/popup-closed-by-user':
      return new Error('Google sign-in popup was closed before completing.');
    case 'auth/cancelled-popup-request':
      return new Error('Another sign-in popup is already open. Please try again.');
    case 'auth/popup-blocked':
      return new Error('Browser blocked the Google sign-in popup. Please allow popups for this site.');
    case 'auth/operation-not-allowed':
      return new Error(
        'Google sign-in provider is not enabled yet. Enable Google in Firebase Console → Authentication → Sign-in method.'
      );
    case 'auth/invalid-api-key':
    case 'auth/configuration-not-found':
      return new Error('Firebase configuration is invalid. Check your VITE_FIREBASE_* environment variables.');
    case 'auth/network-request-failed':
      return new Error('Network error while contacting Google sign-in. Please check your connection.');
    default:
      return err instanceof Error ? err : new Error('Google sign-in failed. Please try again.');
  }
}

export async function signInWithGooglePopup(): Promise<{ idToken: string }> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error(
      'Firebase Google Sign-In is not configured. Set VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, and VITE_FIREBASE_PROJECT_ID in your environment.'
    );
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const idToken = await result.user.getIdToken();
    return { idToken };
  } catch (err) {
    throw formatFirebaseError(err);
  }
}

export async function firebaseSignOut(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {
    // ignore if not signed in via Firebase
  }
}

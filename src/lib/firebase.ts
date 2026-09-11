import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

const config: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = Object.values(config).every((value) => typeof value === "string" && value.length > 0);

export const app: FirebaseApp | null = firebaseConfigured
  ? getApps().length > 0
    ? getApp()
    : initializeApp(config)
  : null;

let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

/**
 * Firestore offline persistence is deliberately configured at initialization time.
 * The persistent cache stores actively used Firestore data in IndexedDB, queues local
 * writes while offline, and synchronizes them with Firebase when the network returns.
 * Multi-tab persistence keeps the local cache coherent when ArchiPoint is open twice.
 */
function createFirestore(appInstance: FirebaseApp): Firestore {
  if (typeof window === "undefined") {
    return getFirestore(appInstance);
  }

  try {
    return initializeFirestore(appInstance, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (error) {
    // Keep the application usable on browsers where IndexedDB persistence is unavailable.
    // In supported browsers, this path is not used and full offline synchronization remains enabled.
    console.warn("ArchiPoint: Firestore persistent offline cache unavailable.", error);
    return getFirestore(appInstance);
  }
}

export function requireFirebase(): { auth: Auth; db: Firestore } {
  if (!app || !firebaseConfigured) {
    throw new Error("Firebase n'est pas configuré. Vérifiez les variables VITE_FIREBASE_*.");
  }

  // Firebase Auth/Firestore are initialized lazily so SSR does not touch browser-only persistence APIs.
  authInstance ??= getAuth(app);
  dbInstance ??= createFirestore(app);
  return { auth: authInstance, db: dbInstance };
}

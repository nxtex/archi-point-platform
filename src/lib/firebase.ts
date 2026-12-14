import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const config: FirebaseOptions = {
  apiKey: import.meta.env["VITE_FIREBASE_API_KEY"],
  authDomain: import.meta.env["VITE_FIREBASE_AUTH_DOMAIN"],
  projectId: import.meta.env["VITE_FIREBASE_PROJECT_ID"],
  storageBucket: import.meta.env["VITE_FIREBASE_STORAGE_BUCKET"],
  messagingSenderId: import.meta.env["VITE_FIREBASE_MESSAGING_SENDER_ID"],
  appId: import.meta.env["VITE_FIREBASE_APP_ID"],
};

export const firebaseConfigured = Object.values(config).every((value) => typeof value === "string" && value.length > 0);

export const app: FirebaseApp | null = firebaseConfigured
  ? getApps().length > 0
    ? getApp()
    : initializeApp(config)
  : null;

let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

function createFirestore(appInstance: FirebaseApp): Firestore {
  if (typeof window === "undefined") return getFirestore(appInstance);
  try {
    return initializeFirestore(appInstance, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch (error) {
    console.warn("ArchiPoint: Firestore persistent offline cache unavailable.", error);
    return getFirestore(appInstance);
  }
}

export function requireFirebase(): { auth: Auth; db: Firestore; storage: FirebaseStorage } {
  if (!app || !firebaseConfigured) {
    throw new Error("Le service n’est pas disponible pour le moment. Veuillez réessayer plus tard.");
  }
  authInstance ??= getAuth(app);
  dbInstance ??= createFirestore(app);
  storageInstance ??= getStorage(app);
  return { auth: authInstance, db: dbInstance, storage: storageInstance };
}

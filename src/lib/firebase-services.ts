import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QueryConstraint,
} from "firebase/firestore";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { requireFirebase } from "./firebase";
import type { FirestoreRole, FirestoreUser } from "./firebase-types";

export function subscribeToAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(requireFirebase().auth, callback);
}

export async function signInWithEmail(email: string, password: string) {
  const { auth } = requireFirebase();
  return (await signInWithEmailAndPassword(auth, email.trim(), password)).user;
}

export async function signOutUser() {
  await signOut(requireFirebase().auth);
}

export async function resetPassword(email: string) {
  await sendPasswordResetEmail(requireFirebase().auth, email.trim());
}

export async function createAuthUser(email: string, password: string, displayName: string) {
  const { auth } = requireFirebase();
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(credential.user, { displayName: displayName.trim() });
  return credential.user;
}

export async function getUserProfile(uid: string) {
  const { db } = requireFirebase();
  const snapshot = await getDoc(doc(db, "users", uid));
  return snapshot.exists() ? (snapshot.data() as FirestoreUser) : null;
}

export async function upsertUserProfile(input: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  organizationId: string;
  role: FirestoreRole;
}) {
  const { db } = requireFirebase();
  const ref = doc(db, "users", input.uid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, { ...input, updatedAt: serverTimestamp() });
  } else {
    await setDoc(ref, { ...input, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
}

export async function getDocuments<T extends DocumentData>(collectionName: string, constraints: QueryConstraint[] = []) {
  const { db } = requireFirebase();
  const snapshot = await getDocs(query(collection(db, collectionName), ...constraints));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() })) as Array<T & { id: string }>;
}

export async function getDocument<T extends DocumentData>(collectionName: string, id: string) {
  const { db } = requireFirebase();
  const snapshot = await getDoc(doc(db, collectionName, id));
  return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as T & { id: string }) : null;
}

export async function createDocument<T extends DocumentData>(collectionName: string, id: string, data: T) {
  const { db } = requireFirebase();
  await setDoc(doc(db, collectionName, id), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

export async function updateDocument<T extends DocumentData>(collectionName: string, id: string, data: Partial<T>) {
  const { db } = requireFirebase();
  await updateDoc(doc(db, collectionName, id), { ...data, updatedAt: serverTimestamp() });
}

export const constraints = { limit, orderBy, where };

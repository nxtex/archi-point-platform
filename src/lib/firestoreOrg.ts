import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";
import { requireFirebase } from "@/lib/firebase";
import { readSession } from "@/lib/auth";

export function organizationIdOrNull(): string | null {
  return readSession()?.organizationId ?? null;
}

export function remoteReady(): boolean {
  return !!organizationIdOrNull();
}

export async function persistEntity<T extends { id: string }>(collectionName: string, item: T): Promise<T> {
  const organizationId = organizationIdOrNull();
  if (!organizationId) return item;
  const { db } = requireFirebase();
  await setDoc(doc(db, collectionName, item.id), { ...item, organizationId }, { merge: true });
  return item;
}

export async function removeEntity(collectionName: string, id: string): Promise<void> {
  const organizationId = organizationIdOrNull();
  if (!organizationId) return;
  const { db } = requireFirebase();
  const ref = doc(db, collectionName, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data() as { organizationId?: string };
  if (data.organizationId !== organizationId) throw new Error("Accès refusé.");
  await deleteDoc(ref);
}

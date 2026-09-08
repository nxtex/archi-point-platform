import { doc, getDoc } from "firebase/firestore";
import { firebaseConfigured, requireFirebase } from "./firebase";

export function isFirebaseReady(organizationId: string | null | undefined): boolean {
  return firebaseConfigured && !!organizationId;
}

export async function getOrganization(organizationId: string) {
  if (!organizationId) return null;
  const snapshot = await getDoc(doc(requireFirebase().db, "organizations", organizationId));
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

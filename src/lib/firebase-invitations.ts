import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, type DocumentData, type Firestore, type QueryDocumentSnapshot } from "firebase/firestore";
import { requireFirebase } from "@/lib/firebase";
import type { Invitation } from "@/data/accounts";
import type { Role } from "@/lib/auth";

export type InvitationStatus = "en attente" | "acceptée" | "expirée" | "révoquée";

export interface FirebaseInvitation {
  token: string;
  employeeId: string;
  employeeName: string;
  email: string;
  role: Role;
  organizationId: string;
  invitedBy: string;
  createdAt: Date;
  expiresAt: Date;
  acceptedAt: Date | null;
  acceptedUid: string | null;
  revokedAt: Date | null;
}

const invitationCache = new Map<string, FirebaseInvitation>();

function toInvitation(snapshot: QueryDocumentSnapshot<DocumentData>): FirebaseInvitation {
  const data = snapshot.data();
  return {
    token: snapshot.id,
    employeeId: String(data["employeeId"] ?? ""),
    employeeName: String(data["employeeName"] ?? ""),
    email: String(data["email"] ?? ""),
    role: data["role"] as Role,
    organizationId: String(data["organizationId"] ?? ""),
    invitedBy: String(data["invitedBy"] ?? ""),
    createdAt: data["createdAt"]?.toDate?.() ?? new Date(0),
    expiresAt: data["expiresAt"]?.toDate?.() ?? new Date(0),
    acceptedAt: data["acceptedAt"]?.toDate?.() ?? null,
    acceptedUid: typeof data["acceptedUid"] === "string" ? data["acceptedUid"] : null,
    revokedAt: data["revokedAt"]?.toDate?.() ?? null,
  };
}

function publicAppOrigin(): string {
  const configuredOrigin = import.meta.env["VITE_PUBLIC_APP_URL"]?.trim().replace(/\/$/, "");
  if (configuredOrigin) return configuredOrigin;
  if (typeof window === "undefined") return "";
  const browserOrigin = window.location.origin;
  if (browserOrigin.endsWith(".vercel.app") && browserOrigin !== "https://archipoint-platform.vercel.app") return "https://archipoint-platform.vercel.app";
  return browserOrigin;
}

export function invitationStatus(invitation: FirebaseInvitation): InvitationStatus {
  if (invitation.revokedAt) return "révoquée";
  if (invitation.acceptedAt) return "acceptée";
  if (invitation.expiresAt.getTime() <= Date.now()) return "expirée";
  return "en attente";
}

export async function createFirebaseInvitation(input: { employeeId: string; employeeName: string; email: string; role: Role; organizationId: string; invitedBy: string }): Promise<FirebaseInvitation> {
  const { db } = requireFirebase();
  const ref = doc(collection(db, "invitations"));
  await setDoc(ref, {
    token: ref.id, employeeId: input.employeeId, employeeName: input.employeeName,
    email: input.email.trim().toLowerCase(), role: input.role, organizationId: input.organizationId,
    invitedBy: input.invitedBy, createdAt: serverTimestamp(), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    acceptedAt: null, revokedAt: null,
  });
  const snapshot = await getDoc(ref);
  if (!snapshot.exists()) throw new Error("L'invitation n'a pas pu être créée.");
  const invitation = toInvitation(snapshot as QueryDocumentSnapshot<DocumentData>);
  invitationCache.set(invitation.token, invitation);
  return invitation;
}

export async function listFirebaseInvitations(organizationId: string): Promise<FirebaseInvitation[]>;
export async function listFirebaseInvitations(db: Firestore, organizationId: string): Promise<FirebaseInvitation[]>;
export async function listFirebaseInvitations(first: string | Firestore, second?: string): Promise<FirebaseInvitation[]> {
  const db = typeof first === "string" ? requireFirebase().db : first;
  const organizationId = typeof first === "string" ? first : second;
  if (!organizationId) return [];
  const snapshot = await getDocs(query(collection(db, "invitations"), where("organizationId", "==", organizationId)));
  const invitations = snapshot.docs
    .map((item) => toInvitation(item))
    .filter((invitation) => invitationStatus(invitation) === "en attente")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  invitations.forEach((invitation) => invitationCache.set(invitation.token, invitation));
  return invitations;
}

export async function getFirebaseInvitation(token: string): Promise<FirebaseInvitation | null> {
  if (!token) return null;
  const { db } = requireFirebase();
  const snapshot = await getDoc(doc(db, "invitations", token));
  if (!snapshot.exists()) return null;
  const invitation = toInvitation(snapshot as QueryDocumentSnapshot<DocumentData>);
  invitationCache.set(invitation.token, invitation);
  return invitation;
}

export async function acceptFirebaseInvitation(token: string, uid: string): Promise<FirebaseInvitation> {
  const { db } = requireFirebase();
  const ref = doc(db, "invitations", token);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists()) throw new Error("Invitation introuvable.");
  const invitation = toInvitation(snapshot as QueryDocumentSnapshot<DocumentData>);
  if (invitationStatus(invitation) !== "en attente") throw new Error("Cette invitation n'est plus utilisable.");
  await updateDoc(ref, { acceptedAt: serverTimestamp(), acceptedUid: uid });
  const accepted = { ...invitation, acceptedAt: new Date(), acceptedUid: uid };
  invitationCache.set(token, accepted);
  return accepted;
}

export async function revokeFirebaseInvitation(invitation: FirebaseInvitation): Promise<void> {
  await updateDoc(doc(requireFirebase().db, "invitations", invitation.token), { revokedAt: serverTimestamp() });
  invitationCache.set(invitation.token, { ...invitation, revokedAt: new Date() });
}

/** Generates a public signup link. The token is the trusted identifier; query data only bootstraps the public UI. */
export function invitationLink(invitationOrToken: FirebaseInvitation | Invitation | string): string {
  const token = typeof invitationOrToken === "string" ? invitationOrToken : invitationOrToken.token;
  const cached = invitationCache.get(token);
  const invitation = cached ?? (typeof invitationOrToken === "string" ? null : invitationOrToken);
  const url = new URL(`${publicAppOrigin()}/invitation`);
  url.searchParams.set("token", token);
  if (invitation) {
    url.searchParams.set("name", invitation.employeeName);
    url.searchParams.set("email", invitation.email);
    url.searchParams.set("role", invitation.role);
    url.searchParams.set("employeeId", invitation.employeeId);
    const organizationId = "organizationId" in invitation ? invitation.organizationId : "";
    if (organizationId) url.searchParams.set("organizationId", organizationId);
  }
  return url.toString();
}

export function invitationFromLink(params: URLSearchParams): FirebaseInvitation | null {
  const token = params.get("token")?.trim() ?? "";
  const employeeName = params.get("name")?.trim() ?? "";
  const email = params.get("email")?.trim().toLowerCase() ?? "";
  const role = params.get("role") as Role | null;
  const employeeId = params.get("employeeId")?.trim() ?? "";
  const organizationId = params.get("organizationId")?.trim() ?? "";
  // organizationId is intentionally optional here: it is not needed to render
  // the public signup page and must never be trusted from the URL. The real
  // Firestore invitation supplies it after Firebase Authentication succeeds.
  if (!token || !employeeName || !email || !role || !employeeId) return null;
  return { token, employeeId, employeeName, email, role, organizationId, invitedBy: "", createdAt: new Date(), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), acceptedAt: null, acceptedUid: null, revokedAt: null };
}

export function toLegacyInvitation(invitation: FirebaseInvitation): Invitation {
  return { token: invitation.token, employeeId: invitation.employeeId, employeeName: invitation.employeeName, email: invitation.email, role: invitation.role, createdAt: invitation.createdAt.toISOString(), expiresAt: invitation.expiresAt.toISOString(), acceptedAt: invitation.acceptedAt?.toISOString() ?? null, invitedBy: invitation.invitedBy };
}

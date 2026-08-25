import type { Timestamp } from "firebase/firestore";

export type FirestoreRole = "admin" | "manager" | "employee";

export interface FirestoreUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  organizationId: string;
  role: FirestoreRole;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Organization {
  name: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  createdBy: string;
}

export interface AuditLog {
  action: string;
  actorUid: string;
  organizationId: string;
  entityType: string;
  entityId: string;
  createdAt: Timestamp;
  metadata?: Record<string, unknown>;
}

export interface InvitationDocument {
  email: string;
  organizationId: string;
  role: FirestoreRole;
  employeeId?: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  expiresAt: Timestamp;
  invitedBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

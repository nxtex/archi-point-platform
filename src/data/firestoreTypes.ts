import type { Department, Role } from "./types";

export type FirestoreTimestampLike = unknown;

export type CanonicalEmployeeStatus = "active" | "leave" | "inactive";
export type CanonicalContract = "CDI" | "CDD" | "Freelance";
export type CanonicalSiteStatus = "study" | "active" | "paused" | "delivered";
export type CanonicalPriority = "basse" | "normale" | "haute" | "critique";
export type CanonicalProjectStatus = "cadrage" | "conception" | "exécution" | "livré";
export type TaskColumn = "todo" | "doing" | "review" | "done";

export interface FirestoreUser {
  organizationId: string;
  employeeId: string;
  displayName: string;
  email: string;
  role: Role | "Consultation";
  invitationId: string;
  createdAt: FirestoreTimestampLike;
  updatedAt: FirestoreTimestampLike;
}

export interface FirestoreEmployee {
  organizationId: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  role: string;
  department: Department;
  email: string;
  phone: string;
  photo: string;
  hiredAt: string;
  status: CanonicalEmployeeStatus;
  siteId: string | null;
  contract: CanonicalContract;
  createdAt: FirestoreTimestampLike;
  updatedAt: FirestoreTimestampLike;
}

export interface FirestoreSite {
  organizationId: string;
  name: string;
  city: string;
  country: string;
  image: string;
  managerId: string | null;
  teamEmployeeIds: string[];
  progress: number;
  status: CanonicalSiteStatus;
  priority: CanonicalPriority;
  lat: number;
  lng: number;
  radius: number;
  startedAt: string;
  deliveryAt: string;
  createdAt: FirestoreTimestampLike;
  updatedAt: FirestoreTimestampLike;
}

export interface FirestoreProject {
  organizationId: string;
  code: number;
  mission: "A" | "B";
  lot: string;
  location: string;
  ownerId: string | null;
  odsDate: string;
  currentMission: string;
  missionRate: number;
  globalRate: number;
  nextDeposit: string;
  monthDone: number;
  nextMonth: number;
  observations: string;
  name: string;
  client: string;
  budget: number;
  spent: number;
  status: CanonicalProjectStatus;
  priority: CanonicalPriority;
  managerId: string | null;
  progress: number;
  taskIds: string[];
  dueAt: string;
  image: string;
  createdAt: FirestoreTimestampLike;
  updatedAt: FirestoreTimestampLike;
}

export interface FirestoreTask {
  organizationId: string;
  title: string;
  column: TaskColumn;
  priority: CanonicalPriority;
  assigneeId: string | null;
  dueAt: string;
  tags: string[];
  projectId: string | null;
  createdAt: FirestoreTimestampLike;
  updatedAt: FirestoreTimestampLike;
  createdByUid: string;
  updatedBy: string;
}

export interface FirestoreSettings {
  organizationId: string;
  startAt: string;
  endAt: string;
  toleranceMinutes: number;
  pauseMinutes: number;
  geofenceRequired: boolean;
  defaultRadius: number;
  hourlyRate: number;
  overtimeMultiplier: number;
  currency: string;
  emailAlerts: boolean;
  weeklyReport: boolean;
  annualLeaveDays: number;
  updatedAt: FirestoreTimestampLike;
  updatedBy: string;
}

export type NotificationType = "retard" | "absence" | "anomalie" | "import" | "erreur" | "conge";
export type NotificationSeverity = "info" | "warning" | "critical" | "success";

export interface FirestoreNotification {
  organizationId: string;
  recipientUid: string;
  createdByUid: string;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  detail: string;
  createdAt: FirestoreTimestampLike;
  readAt: FirestoreTimestampLike | null;
  entityType: string | null;
  entityId: string | null;
}

export interface FirestoreDocument {
  organizationId: string;
  name: string;
  category: "Contrat" | "Justificatif" | "Plan" | "Rapport" | "Administratif";
  employeeId: string | null;
  projectId: string | null;
  storagePath: string;
  downloadUrl: string | null;
  size: number;
  mime: string;
  addedByUid: string;
  addedAt: FirestoreTimestampLike;
  note: string;
}

export interface FirestoreAuditLog {
  organizationId: string;
  actorUid: string;
  action: string;
  entityType: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: FirestoreTimestampLike;
  ip: string | null;
}

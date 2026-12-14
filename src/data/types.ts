export type Role = "Direction" | "RH" | "Chef de projet" | "Conducteur de travaux" | "Employé" | "Consultation";

export type AttendanceStatus = "present" | "absent" | "late" | "justified";

export interface Employee {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  role: string;
  department: Department;
  email: string;
  phone: string;
  photo: string;
  hiredAt: string;
  status: "active" | "leave" | "inactive";
  leaveBalance?: number | undefined;
  site: string;
  monthHours: number;
  yearHours: number;
  attendanceRate: number;
  lateCount: number;
  absenceCount: number;
  justifiedCount: number;
  contract: "CDI" | "CDD" | "Freelance";
}

export type Department = "Technique" | "Administration" | "Conception" | "Chantier" | "BIM" | "Urbanisme";

export const DEPARTMENTS: Department[] = [
  "Technique",
  "Administration",
  "Conception",
  "Chantier",
  "BIM",
  "Urbanisme",
];

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  hours: number;
  status: AttendanceStatus;
  site: string;
  comment?: string | undefined;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  geolocationUsed?: boolean;
}

export interface Site {
  id: string;
  name: string;
  city: string;
  country: string;
  image: string;
  manager: string;
  team: string[];
  /** Noms résolus depuis les documents collaborateurs de l’organisation. */
  teamMembers?: string[];
  progress: number;
  status: "study" | "active" | "paused" | "delivered";
  priority: "basse" | "normale" | "haute" | "critique";
  lat: number;
  lng: number;
  radius: number;
  startedAt: string;
  deliveryAt: string;
}

export interface Project {
  id: string;
  code: number;
  mission: "A" | "B";
  lot: string;
  location: string;
  owner: string;
  odsDate: string;
  currentMission: string;
  missionRate: number;
  globalRate: number;
  /** Suivi mensuel repris des tableaux Excel : taux global précédent et progression du mois. */
  previousGlobalRate?: number;
  monthProgress?: number;
  /** Objectif du prochain point mensuel. */
  objectiveDate?: string;
  objectiveMission?: string;
  objectiveMissionRate?: number;
  objectiveGlobalRate?: number;
  requiredGlobalProgress?: number;
  nextDeposit: string;
  monthDone: number;
  nextMonth: number;
  observations: string;
  name: string;
  client: string;
  budget: number;
  spent: number;
  status: "cadrage" | "conception" | "exécution" | "livré";
  priority: "basse" | "normale" | "haute" | "critique";
  manager: string;
  progress: number;
  taskIds: string[];
  dueAt: string;
  image: string;
}

export interface Task {
  id: string;
  title: string;
  column: "todo" | "doing" | "review" | "done";
  priority: "basse" | "normale" | "haute" | "critique";
  progress: number;
  /** Identifiants canoniques utilisés par le backend. */
  assigneeId?: string | null;
  projectId?: string | null;
  createdByUid?: string;
  updatedBy?: string;
  /** Libellés conservés pour l'affichage et la compatibilité des données existantes. */
  assignee: string;
  assigneePhoto: string;
  dueAt: string;
  tags: string[];
  project: string;
}

export interface Alert {
  id: string;
  type: "retard" | "absence" | "anomalie" | "import" | "erreur" | "conge";
  severity: "info" | "warning" | "critical" | "success";
  title: string;
  detail: string;
  at: string;
  read: boolean;
}

export interface AuditEntry {
  id: string;
  user: string;
  action: string;
  entity: string;
  field: string;
  before: string;
  after: string;
  at: string;
  ip: string;
}

export type CalendarEventVisibility = "public" | "private" | "selected";

export interface CalendarEvent {
  id: string;
  eventId: string;
  organizationId?: string | undefined;
  createdByUid: string;
  visibility: CalendarEventVisibility;
  participantIds: string[];
  title: string;
  date: string;
  kind: "pointage" | "congé" | "échéance" | "réunion";
  detail: string;
}

export interface OrganizationUser {
  id: string;
  displayName: string;
  role: Role;
  organizationId: string;
}

export interface PunchEntry {
  id: string;
  kind: "arrivée" | "départ";
  at: string;
  site: string;
  accuracy: number;
  inside: boolean;
}

export interface AppSettings {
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
  orbForm?: "particles" | "planetary" | "spatial";
  orbPalette?: "archi-red" | "nebula" | "cosmic-blue" | "solar-gold" | "emerald" | "polar-white" | "earth";
  orbRing?: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  startAt: "08:30",
  endAt: "17:00",
  toleranceMinutes: 10,
  pauseMinutes: 60,
  geofenceRequired: true,
  defaultRadius: 20,
  hourlyRate: 950,
  overtimeMultiplier: 1.25,
  currency: "DA",
  emailAlerts: true,
  weeklyReport: false,
  annualLeaveDays: 30,
  orbForm: "planetary",
  orbPalette: "earth",
  orbRing: false,
};

export const LEAVE_TYPES = [
  "Congé annuel",
  "Maladie",
  "Sans solde",
  "Récupération",
  "Événement familial",
] as const;

export type LeaveType = (typeof LEAVE_TYPES)[number];

export type LeaveStatus = "en attente" | "approuvé" | "refusé" | "annulé";

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  department: Department;
  type: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  decidedBy?: string | undefined;
  decidedAt?: string | undefined;
  decisionNote?: string | undefined;
}

export interface LeaveBalance {
  employeeId: string;
  employeeName: string;
  department: Department;
  quota: number;
  taken: number;
  pending: number;
  remaining: number;
}

export interface PayrollLine {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: Department;
  contract: Employee["contract"];
  days: number;
  regularHours: number;
  overtimeHours: number;
  absenceDays: number;
  lateMinutes: number;
  basePay: number;
  overtimePay: number;
  deduction: number;
  netPay: number;
}

export interface DocumentEntry {
  id: string;
  name: string;
  category: "Contrat" | "Justificatif" | "Plan" | "Rapport" | "Administratif";
  linkedTo: string;
  size: number;
  mime: string;
  addedBy: string;
  addedAt: string;
  note?: string | undefined;
  /** Chemin du fichier dans Firebase Storage (organizations/{org}/documents/{id}/{fichier}). */
  storagePath?: string | undefined;
  downloadUrl?: string | null | undefined;
}

export interface MonthlyDayCell {
  day: number;
  in: string | null;
  out: string | null;
  kind: "complet" | "partiel" | "absent" | "weekend" | "congé";
}

export interface MonthlySheetRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: Department;
  days: MonthlyDayCell[];
  regularHours: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  absenceHours: number;
  overtimeHours: number;
  annualLeaveHours: number;
  sickLeaveHours: number;
}

export interface MonthlySheet {
  month: string;
  label: string;
  daysInMonth: number;
  rows: MonthlySheetRow[];
}

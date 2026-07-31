export type Role = "Direction" | "RH" | "Chef de projet" | "Conducteur de travaux" | "Employé";

export type AttendanceStatus = "present" | "absent" | "late" | "justified";

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
  department: "Conception" | "Chantier" | "BIM" | "Administration" | "Urbanisme";
  email: string;
  phone: string;
  photo: string;
  hiredAt: string;
  status: "active" | "leave" | "inactive";
  site: string;
  monthHours: number;
  yearHours: number;
  attendanceRate: number;
  lateCount: number;
  absenceCount: number;
  justifiedCount: number;
  contract: "CDI" | "CDD" | "Freelance";
}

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
}

export interface Site {
  id: string;
  name: string;
  city: string;
  country: string;
  image: string;
  manager: string;
  team: string[];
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
  assignee: string;
  assigneePhoto: string;
  dueAt: string;
  tags: string[];
  project: string;
}

export interface Alert {
  id: string;
  type: "retard" | "absence" | "anomalie" | "import" | "erreur";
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

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  kind: "pointage" | "congé" | "échéance" | "réunion";
  detail: string;
}

export interface PunchEntry {
  id: string;
  kind: "arrivée" | "départ";
  at: string;
  site: string;
  accuracy: number;
  inside: boolean;
}
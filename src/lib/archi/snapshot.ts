/** Types et utilitaires partagés par le moteur d'Archi (purs, sans Firebase ni React). */
import type { CalendarEvent, Employee, Project, Site, Task } from "../../data/types.ts";

export interface Snapshot {
  sites: Site[];
  projects: Project[];
  tasks: Task[];
  events: CalendarEvent[];
  employees: Employee[];
  attendances: Array<Record<string, unknown> & { id: string }>;
}

export interface EngineContext {
  /** Date de référence (injectable pour les tests). */
  today: Date;
  role: string;
  /** Accès module selon la matrice de rôles ArchiPoint. */
  canSee: (module: string) => boolean;
  /** Le rôle peut préparer des créations / modifications (soumises à confirmation). */
  canWrite: boolean;
}

export function normalize(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'-]/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Accepte AAAA-MM-JJ (avec heure éventuelle) et JJ/MM/AAAA. Retourne null si la date est absente ou illisible. */
export function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) {
    const date = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const fr = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (fr) {
    const date = new Date(Date.UTC(Number(fr[3]), Number(fr[2]) - 1, Number(fr[1])));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

/** Jour calendaire local (AAAA-MM-JJ) : c'est le jour que l'utilisateur voit. */
export function toIsoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

/** Début de journée UTC de la date de référence. */
export function dayStart(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export function formatDate(date: Date | null): string {
  if (!date) return "";
  return date.getUTCDate() + " " + (MONTHS[date.getUTCMonth()] ?? "") + " " + date.getUTCFullYear();
}

const NUMBER = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export function formatNumber(value: number): string {
  return NUMBER.format(value);
}
export function formatPercent(value: number): string {
  return NUMBER.format(Math.round(value)) + " %";
}

export function plural(count: number, one: string, many: string): string {
  return count + " " + (count > 1 ? many : one);
}

export function personName(employee: Pick<Employee, "firstName" | "lastName">): string {
  return (employee.firstName + " " + employee.lastName).trim();
}

export const TASK_STATUS_LABEL: Record<Task["column"], string> = {
  todo: "À faire", doing: "En cours", review: "En revue", done: "Terminée",
};
export const PRIORITY_LABEL: Record<Task["priority"], string> = {
  basse: "Basse", normale: "Normale", haute: "Haute", critique: "Critique",
};
export const SITE_STATUS_LABEL: Record<Site["status"], string> = {
  study: "À l'étude", active: "Actif", paused: "En pause", delivered: "Livré",
};
export const PROJECT_STATUS_LABEL: Record<Project["status"], string> = {
  cadrage: "Cadrage", conception: "Conception", "exécution": "Exécution", "livré": "Livré",
};
export const EMPLOYEE_STATUS_LABEL: Record<Employee["status"], string> = {
  active: "Actif", leave: "En congé", inactive: "Inactif",
};
export const ATTENDANCE_STATUS_LABEL: Record<string, string> = {
  present: "Présent", late: "En retard", absent: "Absent", justified: "Absence justifiée",
};

export function hasValidCoordinates(site: Pick<Site, "lat" | "lng">): boolean {
  return Number.isFinite(site.lat) && Number.isFinite(site.lng) &&
    Math.abs(site.lat) <= 90 && Math.abs(site.lng) <= 180 && !(site.lat === 0 && site.lng === 0);
}

/** Retard de livraison d'un chantier, en jours (0 si aucun retard prouvable). */
export function siteOverdueDays(site: Site, today: Date): number {
  if (site.status === "delivered" || site.progress >= 100) return 0;
  const delivery = parseDate(site.deliveryAt);
  if (!delivery) return 0;
  return Math.max(0, daysBetween(delivery, dayStart(today)));
}

export function taskOverdueDays(task: Task, today: Date): number {
  if (task.column === "done") return 0;
  const due = parseDate(task.dueAt);
  if (!due) return 0;
  return Math.max(0, daysBetween(due, dayStart(today)));
}

export function projectOverdueDays(project: Project, today: Date): number {
  if (project.status === "livré" || project.progress >= 100) return 0;
  const due = parseDate(project.dueAt);
  if (!due) return 0;
  return Math.max(0, daysBetween(due, dayStart(today)));
}

export function hasOwner(task: Task): boolean {
  return Boolean(task.assigneeId) || Boolean(task.assignee && task.assignee.trim());
}

import type {
  AttendanceRecord,
  CalendarEvent,
  DocumentEntry,
  Employee,
  LeaveRequest,
  Project,
  Site,
  Task,
} from "./types";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { readSession } from "@/lib/auth";
import { saveAuditLog } from "@/lib/firestoreData";

const KEY = "archipoint.overrides.v2";
const LOG_KEY = "archipoint.changelog.v1";

export type ChangeScope =
  | "projet" | "chantier" | "tache" | "employe" | "rh" | "evenement" | "document" | "conge" | "parametre";

export interface ChangeEntry {
  id: string;
  scope: ChangeScope;
  entityId: string;
  entityLabel: string;
  action: "création" | "modification" | "suppression";
  user: string;
  at: string;
  fields: Array<{ field: string; before: string; after: string }>;
}

export interface Overrides {
  projects: Project[];
  sites: Site[];
  tasks: Task[];
  employees: Employee[];
  events: CalendarEvent[];
  attendance: AttendanceRecord[];
  documents: DocumentEntry[];
  leaves: LeaveRequest[];
  removedSites: string[];
  removedTasks: string[];
  removedEvents: string[];
  removedDocuments: string[];
  removedLeaves: string[];
}

const EMPTY: Overrides = {
  projects: [], sites: [], tasks: [], employees: [], events: [], attendance: [], documents: [], leaves: [],
  removedSites: [], removedTasks: [], removedEvents: [], removedDocuments: [], removedLeaves: [],
};

export function getOverrides(): Overrides {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<Overrides>;
    return {
      projects: parsed.projects ?? [], sites: parsed.sites ?? [], tasks: parsed.tasks ?? [],
      employees: parsed.employees ?? [], events: parsed.events ?? [], attendance: parsed.attendance ?? [],
      documents: parsed.documents ?? [], leaves: parsed.leaves ?? [], removedSites: parsed.removedSites ?? [],
      removedTasks: parsed.removedTasks ?? [], removedEvents: parsed.removedEvents ?? [],
      removedDocuments: parsed.removedDocuments ?? [], removedLeaves: parsed.removedLeaves ?? [],
    };
  } catch {
    return EMPTY;
  }
}

function write(next: Overrides) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
}

export function overlay<T extends { id: string }>(base: T[], extra: T[]): T[] {
  const byId = new Map(extra.map((e) => [e.id, e]));
  const merged = base.map((b) => byId.get(b.id) ?? b);
  const added = extra.filter((e) => !base.some((b) => b.id === e.id));
  return [...added, ...merged];
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
}

export function saveProject(project: Project) { const current = getOverrides(); write({ ...current, projects: upsert(current.projects, project) }); }

export function saveSite(site: Site) {
  const current = getOverrides();
  write({ ...current, sites: upsert(current.sites, site), removedSites: current.removedSites.filter((id) => id !== site.id) });
}

export function removeSite(id: string) {
  const current = getOverrides();
  write({ ...current, sites: current.sites.filter((s) => s.id !== id), removedSites: [...new Set([...current.removedSites, id])] });
}

export function saveTask(task: Task) { const current = getOverrides(); write({ ...current, tasks: upsert(current.tasks, task), removedTasks: current.removedTasks.filter((id) => id !== task.id) }); }
export function removeTask(id: string) { const current = getOverrides(); write({ ...current, tasks: current.tasks.filter((t) => t.id !== id), removedTasks: [...new Set([...current.removedTasks, id])] }); }
export function saveEmployee(employee: Employee) { const current = getOverrides(); write({ ...current, employees: upsert(current.employees, employee) }); }
export function saveEvent(event: CalendarEvent) { const current = getOverrides(); write({ ...current, events: upsert(current.events, event), removedEvents: current.removedEvents.filter((id) => id !== event.id) }); }
export function removeEvent(id: string) { const current = getOverrides(); write({ ...current, events: current.events.filter((e) => e.id !== id), removedEvents: [...new Set([...current.removedEvents, id])] }); }
export function saveAttendance(record: AttendanceRecord) { const current = getOverrides(); write({ ...current, attendance: upsert(current.attendance, record) }); }
export function saveAttendanceBatch(records: AttendanceRecord[]) { const current = getOverrides(); let list = current.attendance; for (const record of records) list = upsert(list, record); write({ ...current, attendance: list }); }
export function saveDocument(document: DocumentEntry) { const current = getOverrides(); write({ ...current, documents: upsert(current.documents, document), removedDocuments: current.removedDocuments.filter((id) => id !== document.id) }); }
export function removeDocument(id: string) { const current = getOverrides(); write({ ...current, documents: current.documents.filter((d) => d.id !== id), removedDocuments: [...new Set([...current.removedDocuments, id])] }); }
export function saveLeave(leave: LeaveRequest) { const current = getOverrides(); write({ ...current, leaves: upsert(current.leaves, leave), removedLeaves: current.removedLeaves.filter((id) => id !== leave.id) }); }
export function removeLeave(id: string) { const current = getOverrides(); write({ ...current, leaves: current.leaves.filter((l) => l.id !== id), removedLeaves: [...new Set([...current.removedLeaves, id])] }); }

export function getChangelog(): ChangeEntry[] {
  if (typeof window === "undefined") return [];
  try { const raw = window.localStorage.getItem(LOG_KEY); return raw ? (JSON.parse(raw) as ChangeEntry[]) : []; } catch { return []; }
}

const FIELD_LABELS: Record<string, string> = {
  name: "Intitulé", title: "Intitulé", code: "Code", lot: "Lot", mission: "Mission", location: "Localisation", owner: "Maître d'ouvrage",
  manager: "Responsable", status: "Statut", column: "Colonne", priority: "Priorité", progress: "Avancement", missionRate: "Taux mission",
  globalRate: "Taux global", budget: "Montant du contrat", monthDone: "Réalisé du mois", nextMonth: "Prévisionnel", nextDeposit: "Prochain dépôt",
  currentMission: "Mission en cours", observations: "Observations", dueAt: "Échéance", odsDate: "Date ODS", team: "Équipe affectée",
  city: "Ville", country: "Pays", lat: "Latitude", lng: "Longitude", radius: "Rayon géo", startedAt: "Démarrage", deliveryAt: "Livraison",
  assignee: "Responsable", tags: "Étiquettes", project: "Projet", site: "Chantier", role: "Fonction", department: "Pôle", contract: "Contrat",
  email: "E-mail", phone: "Téléphone", firstName: "Prénom", lastName: "Nom", date: "Date", kind: "Catégorie", detail: "Détail",
  checkIn: "Entrée", checkOut: "Sortie", hours: "Heures", comment: "Commentaire", category: "Catégorie", linkedTo: "Rattachement", note: "Note",
  startAt: "Heure d'arrivée", endAt: "Heure de départ", toleranceMinutes: "Tolérance retard", pauseMinutes: "Pause déduite", geofenceRequired: "Contrôle GPS",
  defaultRadius: "Rayon par défaut", hourlyRate: "Taux horaire", overtimeMultiplier: "Majoration heures sup.", annualLeaveDays: "Quota congés annuels",
  startDate: "Début", endDate: "Fin", days: "Jours", reason: "Motif", type: "Type", decisionNote: "Note de décision", decidedBy: "Décidé par",
};
const IGNORED_FIELDS = new Set(["id", "image", "photo", "assigneePhoto", "taskIds"]);
function display(value: unknown): string { if (value == null || value === "") return "—"; if (Array.isArray(value)) return value.length ? `${value.length} élément(s)` : "—"; if (typeof value === "number") return String(Number(value.toFixed(4))); return String(value); }
export function diffFields<T extends object>(before: T | null | undefined, after: T) {
  if (!before) return [];
  return (Object.keys(after) as Array<keyof T & string>).filter((key) => !IGNORED_FIELDS.has(key)).map((key) => ({ field: FIELD_LABELS[key] ?? key, before: display(before[key]), after: display(after[key]) })).filter((d) => d.before !== d.after);
}
export function logChange(entry: Omit<ChangeEntry, "id" | "at"> & { at?: string }) {
  if (typeof window === "undefined") return;
  const next: ChangeEntry = { ...entry, id: newId("log"), at: entry.at ?? new Date().toISOString() };
  try { window.localStorage.setItem(LOG_KEY, JSON.stringify([next, ...getChangelog()].slice(0, 400))); } catch { /* stockage indisponible */ }
  const session = readSession();
  if (firebaseConfigured && session?.organizationId && session.uid) {
    void saveAuditLog(requireFirebase().db, session.organizationId, {
      actorUid: session.uid,
      user: entry.user ?? session.name ?? "Utilisateur",
      scope: entry.scope,
      entityId: entry.entityId,
      entity: entry.entityLabel,
      action: entry.action,
      field: entry.fields.map((f) => f.field).join(", "),
      before: entry.fields.map((f) => f.before).join(" | "),
      after: entry.fields.map((f) => f.after).join(" | "),
      at: next.at,
      ip: "—",
    });
  }
}
export function newId(prefix: string) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; }

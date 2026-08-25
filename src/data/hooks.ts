import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDataset, todayKey } from "./demo";
import { buildPayroll, computeDay, recomputeRecord } from "./rules";
import { readSettings } from "@/lib/settings";
import { dataScope } from "@/lib/access";
import { readSession, type Role } from "@/lib/auth";
import { createInvitation, listInvitations, revokeInvitation, type Invitation } from "./accounts";
import {
  diffFields,
  getChangelog,
  getOverrides,
  logChange,
  overlay,
  removeDocument,
  removeEvent,
  removeLeave,
  removeTask,
  saveAttendance,
  saveAttendanceBatch,
  saveDocument,
  saveEmployee,
  saveEvent,
  saveLeave,
  saveProject,
  saveSite,
  saveTask,
  type ChangeEntry,
  type ChangeScope,
} from "./store";
import type {
  AttendanceRecord,
  AttendanceStatus,
  CalendarEvent,
  DocumentEntry,
  Employee,
  LeaveBalance,
  LeaveRequest,
  PayrollLine,
  Project,
  Site,
  Task,
} from "./types";


/**
 * Chaque hook simule un appel réseau (latence + états de chargement).
 * Remplacer le corps de `queryFn` par un vrai appel backend suffit.
 */
function delayed<T>(build: () => T, ms = 420) {
  return () =>
    new Promise<T>((resolve) => {
      setTimeout(() => resolve(build()), ms);
    });
}

/**
 * Cloisonnement des données personnelles : la Direction et les RH voient
 * tout le personnel, les autres rôles uniquement leur propre fiche.
 */
function scopeSuffix(): string {
  const session = readSession();
  if (dataScope(session?.role) === "all") return "all";
  return session?.employeeId ?? session?.email ?? "self";
}

function scopeEmployees(list: Employee[]): Employee[] {
  const session = readSession();
  if (dataScope(session?.role) === "all") return list;
  const email = session?.email?.toLowerCase();
  return list.filter((e) => e.id === session?.employeeId || (!!email && e.email.toLowerCase() === email));
}

function scopeAttendance(rows: AttendanceRecord[], employees: Employee[]): AttendanceRecord[] {
  const session = readSession();
  if (dataScope(session?.role) === "all") return rows;
  const allowed = new Set(scopeEmployees(employees).map((e) => e.id));
  return rows.filter((r) => allowed.has(r.employeeId));
}

export function useEmployees() {
  return useQuery({
    queryKey: ["employees", scopeSuffix()],
    queryFn: delayed(() => scopeEmployees(overlay(getDataset().employees, getOverrides().employees))),
  });
}

export function useEmployee(id: string) {
  return useQuery({
    queryKey: ["employee", id, scopeSuffix()],
    queryFn: delayed(
      () => scopeEmployees(overlay(getDataset().employees, getOverrides().employees)).find((e) => e.id === id) ?? null,
      320,
    ),
  });
}

export function useAttendance() {
  return useQuery({
    queryKey: ["attendance", scopeSuffix()],
    queryFn: delayed(() => {
      const settings = readSettings();
      const employees = overlay(getDataset().employees, getOverrides().employees);
      return scopeAttendance(overlay(getDataset().attendance, getOverrides().attendance), employees)
        .map((r) => recomputeRecord(r, settings))
        .sort((a, b) => b.date.localeCompare(a.date));
    }, 520),
  });
}

/** Anomalies détectées sur les pointages (règles horaires + géorepérage). */
export function useAnomalies() {
  return useQuery({
    queryKey: ["anomalies", scopeSuffix()],
    queryFn: delayed(() => {
      const settings = readSettings();
      const employees = overlay(getDataset().employees, getOverrides().employees);
      return scopeAttendance(overlay(getDataset().attendance, getOverrides().attendance), employees)
        .map((row) => ({ row, computed: computeDay(row, settings) }))
        .filter(({ computed }) => computed.anomaly !== null)
        .slice(0, 60);
    }, 400),
  });
}

/** Enregistre la correction d'une ligne de pointage (traçée côté RH). */
export function useSaveAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      next,
      previous,
      user,
      label,
    }: SavePayload<AttendanceRecord> & { label?: string | undefined }) =>
      new Promise<AttendanceRecord>((resolve) => {
        setTimeout(() => {
          const computed = recomputeRecord(next, readSettings());
          saveAttendance(computed);
          const fields = diffFields(previous ?? null, computed);
          logChange({
            scope: "rh",
            entityId: computed.id,
            entityLabel: `${label ?? computed.employeeId} · ${computed.date}`,
            action: previous ? "modification" : "création",
            user: user ?? "Utilisateur",
            fields,
          });
          resolve(computed);
        }, 280);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["attendance"] });
      void queryClient.invalidateQueries({ queryKey: ["anomalies"] });
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Intègre un lot de pointages importés dans le registre. */
export function useImportAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      records,
      user,
      fileName,
    }: {
      records: AttendanceRecord[];
      user?: string | undefined;
      fileName: string;
    }) =>
      new Promise<number>((resolve) => {
        setTimeout(() => {
          const settings = readSettings();
          saveAttendanceBatch(records.map((r) => recomputeRecord(r, settings)));
          logChange({
            scope: "rh",
            entityId: `import-${Date.now()}`,
            entityLabel: `Import ${fileName}`,
            action: "création",
            user: user ?? "Utilisateur",
            fields: [{ field: "Pointages intégrés", before: "0", after: String(records.length) }],
          });
          resolve(records.length);
        }, 420);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["attendance"] });
      void queryClient.invalidateQueries({ queryKey: ["anomalies"] });
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Paie simplifiée du mois demandé (format AAAA-MM). */
export function usePayroll(month: string) {
  return useQuery({
    queryKey: ["payroll", month, scopeSuffix()],
    queryFn: delayed<PayrollLine[]>(() => {
      const settings = readSettings();
      const employees = scopeEmployees(overlay(getDataset().employees, getOverrides().employees));
      const attendance = scopeAttendance(overlay(getDataset().attendance, getOverrides().attendance), employees);
      return buildPayroll(employees, attendance, settings, month);
    }, 460),
  });
}

export function useDocuments() {
  return useQuery({
    queryKey: ["documents"],
    queryFn: delayed(() => {
      const o = getOverrides();
      return o.documents
        .filter((d) => !o.removedDocuments.includes(d.id))
        .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    }, 300),
  });
}

export function useSaveDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: commit<DocumentEntry>(saveDocument, "document", (d) => d.name),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ document, user }: { document: DocumentEntry; user?: string | undefined }) =>
      new Promise<DocumentEntry>((resolve) => {
        setTimeout(() => {
          removeDocument(document.id);
          logChange({
            scope: "document",
            entityId: document.id,
            entityLabel: document.name,
            action: "suppression",
            user: user ?? "Utilisateur",
            fields: [{ field: "Catégorie", before: document.category, after: "supprimé" }],
          });
          resolve(document);
        }, 240);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Trace une modification des paramètres globaux. */
export function useLogSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      label,
      fields,
      user,
    }: {
      label: string;
      fields: Array<{ field: string; before: string; after: string }>;
      user?: string | undefined;
    }) =>
      new Promise<void>((resolve) => {
        setTimeout(() => {
          logChange({
            scope: "parametre",
            entityId: "parametres",
            entityLabel: label,
            action: "modification",
            user: user ?? "Utilisateur",
            fields,
          });
          resolve();
        }, 200);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
      void queryClient.invalidateQueries({ queryKey: ["attendance"] });
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
    },
  });
}

export function useSites() {
  return useQuery({
    queryKey: ["sites"],
    queryFn: delayed(() => overlay(getDataset().sites, getOverrides().sites)),
  });
}

export function useProjects() {
  return useQuery({
    queryKey: ["projects"],
    queryFn: delayed(() => overlay(getDataset().projects, getOverrides().projects)),
  });
}

/** Payload commun aux mutations : nouvelle version, version précédente, auteur. */
export interface SavePayload<T> {
  next: T;
  previous?: T | null | undefined;
  user?: string | undefined;
}

function commit<T extends { id: string }>(
  persist: (item: T) => void,
  scope: ChangeScope,
  label: (item: T) => string,
  extraScope?: (payload: SavePayload<T>) => ChangeScope | null,
) {
  return ({ next, previous, user }: SavePayload<T>) =>
    new Promise<T>((resolve) => {
      setTimeout(() => {
        persist(next);
        const fields = diffFields(previous ?? null, next);
        if (!previous || fields.length) {
          const entry = {
            scope,
            entityId: next.id,
            entityLabel: label(next),
            action: previous ? ("modification" as const) : ("création" as const),
            user: user ?? "Utilisateur",
            fields,
          };
          logChange(entry);
          const second = extraScope?.({ next, previous, user });
          if (second) logChange({ ...entry, scope: second });
        }
        resolve(next);
      }, 320);
    });
}

/** Enregistre (création ou modification) un projet dans la couche locale. */
export function useSaveProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: commit<Project>(saveProject, "projet", (p) => p.name),
    onSuccess: (project) => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Enregistre (création ou modification) un chantier dans la couche locale. */
export function useSaveSite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: commit<Site>(saveSite, "chantier", (s) => s.name),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sites"] });
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Enregistre (création ou modification) une tâche. */
export function useSaveTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: commit<Task>(saveTask, "tache", (t) => t.title),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Supprime une tâche et trace la suppression. */
export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ task, user }: { task: Task; user?: string | undefined }) =>
      new Promise<Task>((resolve) => {
        setTimeout(() => {
          removeTask(task.id);
          logChange({
            scope: "tache",
            entityId: task.id,
            entityLabel: task.title,
            action: "suppression",
            user: user ?? "Utilisateur",
            fields: [{ field: "Statut", before: task.column, after: "supprimée" }],
          });
          resolve(task);
        }, 280);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Enregistre un collaborateur ; les changements RH sont aussi tracés côté RH. */
export function useSaveEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: commit<Employee>(
      saveEmployee,
      "employe",
      (e) => `${e.firstName} ${e.lastName}`,
      ({ next, previous }) =>
        !previous ||
        previous.status !== next.status ||
        previous.contract !== next.contract ||
        previous.department !== next.department ||
        previous.site !== next.site
          ? "rh"
          : null,
    ),
    onSuccess: (employee) => {
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["employee", employee.id] });
      void queryClient.invalidateQueries({ queryKey: ["sites"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

const SCOPE_FROM_ENTITY: Record<string, ChangeScope> = {
  "Employé": "employe",
  "Présence": "rh",
  Pointages: "rh",
  "Rôle": "rh",
  "Paramètres": "rh",
  Rapport: "rh",
  "Tâche": "tache",
  Chantier: "chantier",
  Projet: "projet",
};

/**
 * Journal des modifications : entrées locales (réelles) + historique de
 * démonstration issu du jeu de données d'audit.
 */
export function useChangelog(scope?: ChangeScope, entityId?: string) {
  return useQuery({
    queryKey: ["changelog", scope ?? "all", entityId ?? "all"],
    queryFn: delayed<ChangeEntry[]>(() => {
      const seeded: ChangeEntry[] = getDataset().audit.map((a) => ({
        id: a.id,
        scope: SCOPE_FROM_ENTITY[a.entity] ?? "rh",
        entityId: a.entity.toLowerCase(),
        entityLabel: `${a.entity} · ${a.action}`,
        action:
          a.action === "Création" ? "création" : a.action === "Suppression" ? "suppression" : "modification",
        user: a.user,
        at: a.at,
        fields: [{ field: a.field, before: a.before, after: a.after }],
      }));
      return [...getChangelog(), ...seeded]
        .filter((e) => (scope ? e.scope === scope : true))
        .filter((e) => (entityId ? e.entityId === entityId : true))
        .sort((a, b) => b.at.localeCompare(a.at));
    }, 260),
  });
}

export function useTasks() {
  return useQuery({
    queryKey: ["tasks"],
    queryFn: delayed(() => {
      const o = getOverrides();
      return overlay(getDataset().tasks, o.tasks).filter((t) => !o.removedTasks.includes(t.id));
    }, 360),
  });
}

export function useAlerts() {
  return useQuery({ queryKey: ["alerts"], queryFn: delayed(() => getDataset().alerts, 300) });
}

export function useAudit() {
  return useQuery({ queryKey: ["audit"], queryFn: delayed(() => getDataset().audit) });
}

export function useEvents() {
  return useQuery({
    queryKey: ["events"],
    queryFn: delayed(() => {
      const o = getOverrides();
      return overlay(getDataset().events, o.events).filter((e) => !o.removedEvents.includes(e.id));
    }, 340),
  });
}

/** Enregistre (création ou modification) un évènement du calendrier. */
export function useSaveEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: commit<CalendarEvent>(saveEvent, "evenement", (e) => e.title),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Supprime un évènement et trace la suppression. */
export function useDeleteEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ event, user }: { event: CalendarEvent; user?: string | undefined }) =>
      new Promise<CalendarEvent>((resolve) => {
        setTimeout(() => {
          removeEvent(event.id);
          logChange({
            scope: "evenement",
            entityId: event.id,
            entityLabel: event.title,
            action: "suppression",
            user: user ?? "Utilisateur",
            fields: [{ field: "Date", before: event.date, after: "supprimé" }],
          });
          resolve(event);
        }, 280);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

export function usePunches() {
  return useQuery({ queryKey: ["punches"], queryFn: delayed(() => getDataset().punches, 300) });
}

export function useMonthlySheet() {
  return useQuery({
    queryKey: ["monthly-sheet", scopeSuffix()],
    queryFn: delayed(() => {
      const sheet = getDataset().monthlySheet;
      const allowed = new Set(scopeEmployees(getDataset().employees).map((e) => e.id));
      return { ...sheet, rows: sheet.rows.filter((r) => allowed.has(r.employeeId)) };
    }, 460),
  });
}

/* ----------------------------- Invitations ----------------------------- */

/** Invitations d'inscription émises pour les collaborateurs. */
export function useInvitations() {
  return useQuery({ queryKey: ["invitations"], queryFn: delayed(() => listInvitations(), 200) });
}

/** Émet une invitation (lien d'inscription) pour un collaborateur. */
export function useInviteEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ employee, role, user }: { employee: Employee; role: Role; user?: string | undefined }) =>
      new Promise<Invitation>((resolve) => {
        setTimeout(() => {
          const invitation = createInvitation({
            employeeId: employee.id,
            employeeName: `${employee.firstName} ${employee.lastName}`,
            email: employee.email,
            role,
            invitedBy: user ?? "Utilisateur",
          });
          logChange({
            scope: "rh",
            entityId: employee.id,
            entityLabel: `Invitation · ${employee.firstName} ${employee.lastName}`,
            action: "création",
            user: user ?? "Utilisateur",
            fields: [
              { field: "E-mail", before: "—", after: employee.email },
              { field: "Rôle", before: "—", after: role },
            ],
          });
          resolve(invitation);
        }, 240);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Révoque une invitation non utilisée. */
export function useRevokeInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ invitation, user }: { invitation: Invitation; user?: string | undefined }) =>
      new Promise<Invitation>((resolve) => {
        setTimeout(() => {
          revokeInvitation(invitation.token);
          logChange({
            scope: "rh",
            entityId: invitation.employeeId,
            entityLabel: `Invitation · ${invitation.employeeName}`,
            action: "suppression",
            user: user ?? "Utilisateur",
            fields: [{ field: "E-mail", before: invitation.email, after: "révoquée" }],
          });
          resolve(invitation);
        }, 200);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

export function useProject(id: string) {
  return useQuery({
    queryKey: ["project", id],
    queryFn: delayed(
      () => overlay(getDataset().projects, getOverrides().projects).find((p) => p.id === id) ?? null,
      300,
    ),
  });
}

export interface DashboardMetrics {
  present: number;
  absent: number;
  late: number;
  justified: number;
  monthHours: number;
  dailyAverage: number;
  attendanceRate: number;
  weekly: Array<{ label: string; heures: number; presents: number }>;
  byDepartment: Array<{ name: string; taux: number }>;
  statusSplit: Array<{ name: string; value: number; key: AttendanceStatus }>;
}

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: delayed<DashboardMetrics>(() => {
      const { attendance, employees } = getDataset();
      const today = todayKey();
      const todayRows = attendance.filter((a) => a.date === today);
      const rows = todayRows.length ? todayRows : attendance.slice(0, employees.length);
      const count = (s: AttendanceStatus) => rows.filter((r) => r.status === s).length;

      const monthRows = attendance.slice(0, employees.length * 21);
      const monthHours = Math.round(monthRows.reduce((sum, r) => sum + r.hours, 0));
      const days = new Set(monthRows.map((r) => r.date)).size || 1;

      const weekly = Array.from({ length: 8 }, (_, i) => {
        const slice = attendance.slice(i * employees.length * 2, (i + 1) * employees.length * 2);
        return {
          label: `S-${8 - i}`,
          heures: Math.round(slice.reduce((s, r) => s + r.hours, 0)),
          presents: slice.filter((r) => r.status === "present").length,
        };
      }).reverse();

      const departments = [...new Set(employees.map((e) => e.department))];
      const byDepartment = departments.map((name) => {
        const list = employees.filter((e) => e.department === name);
        return {
          name,
          taux: Math.round(list.reduce((s, e) => s + e.attendanceRate, 0) / list.length),
        };
      });

      const total = attendance.length || 1;
      const statusSplit: DashboardMetrics["statusSplit"] = [
        { name: "Présent", key: "present", value: attendance.filter((a) => a.status === "present").length },
        { name: "Retard", key: "late", value: attendance.filter((a) => a.status === "late").length },
        { name: "Justifié", key: "justified", value: attendance.filter((a) => a.status === "justified").length },
        { name: "Absent", key: "absent", value: attendance.filter((a) => a.status === "absent").length },
      ];

      return {
        present: count("present"),
        absent: count("absent"),
        late: count("late"),
        justified: count("justified"),
        monthHours,
        dailyAverage: Number((monthHours / days).toFixed(1)),
        attendanceRate: Math.round(
          ((attendance.filter((a) => a.status !== "absent").length / total) * 100 + Number.EPSILON) * 10,
        ) / 10,
        weekly,
        byDepartment,
        statusSplit,
      };
    }, 480),
  });
}
/* ------------------------------- Congés -------------------------------- */

/** Compte les jours ouvrables (hors vendredi/samedi, week-end algérien). */
export function workingDays(start: string, end: string): number {
  const from = new Date(start);
  const to = new Date(end);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) return 0;
  let count = 0;
  for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
    const day = d.getDay();
    if (day !== 5 && day !== 6) count += 1;
  }
  return count;
}

/**
 * Jeu de démonstration des congés : demandes déterministes construites
 * depuis l'annuaire, fusionnées avec les demandes réellement enregistrées.
 */
function demoLeaves(): LeaveRequest[] {
  const employees = overlay(getDataset().employees, getOverrides().employees);
  const types: LeaveRequest["type"][] = ["Congé annuel", "Maladie", "Récupération", "Congé annuel", "Sans solde"];
  const statuses: LeaveRequest["status"][] = ["en attente", "approuvé", "approuvé", "en attente", "refusé"];
  const year = new Date().getFullYear();
  return employees.slice(0, 6).map((e, i) => {
    const start = new Date(year, new Date().getMonth() - (i % 3), 4 + i * 3);
    const end = new Date(start);
    end.setDate(end.getDate() + 2 + (i % 4));
    const startDate = start.toISOString().slice(0, 10);
    const endDate = end.toISOString().slice(0, 10);
    const status = statuses[i % statuses.length]!;
    return {
      id: `demo-leave-${e.id}`,
      employeeId: e.id,
      employeeName: `${e.firstName} ${e.lastName}`,
      department: e.department,
      type: types[i % types.length]!,
      startDate,
      endDate,
      days: workingDays(startDate, endDate),
      reason: i % 2 === 0 ? "Congé planifié avec le chef de projet." : "Absence justifiée transmise aux RH.",
      status,
      createdAt: start.toISOString(),
      ...(status === "approuvé" || status === "refusé"
        ? { decidedBy: "Direction Archimed", decidedAt: start.toISOString() }
        : {}),
    } satisfies LeaveRequest;
  });
}

function allLeaves(): LeaveRequest[] {
  const o = getOverrides();
  return overlay(demoLeaves(), o.leaves).filter((l) => !o.removedLeaves.includes(l.id));
}

function scopeLeaves(list: LeaveRequest[]): LeaveRequest[] {
  const session = readSession();
  if (dataScope(session?.role) === "all") return list;
  const employees = scopeEmployees(overlay(getDataset().employees, getOverrides().employees));
  const allowed = new Set(employees.map((e) => e.id));
  return list.filter((l) => allowed.has(l.employeeId));
}

/** Demandes de congés et d'absences (périmètre selon le rôle). */
export function useLeaves() {
  return useQuery({
    queryKey: ["leaves", scopeSuffix()],
    queryFn: delayed<LeaveRequest[]>(() => {
      return scopeLeaves(allLeaves()).sort((a, b) => b.startDate.localeCompare(a.startDate));
    }, 320),
  });
}

/** Soldes de congés annuels calculés depuis les demandes approuvées. */
export function useLeaveBalances(year: string) {
  return useQuery({
    queryKey: ["leave-balances", year, scopeSuffix()],
    queryFn: delayed<LeaveBalance[]>(() => {
      const settings = readSettings();
      const o = getOverrides();
      const employees = scopeEmployees(overlay(getDataset().employees, getOverrides().employees));
      const leaves = allLeaves().filter((l) => l.startDate.startsWith(year) && l.type === "Congé annuel");
      return employees.map((e) => {
        const mine = leaves.filter((l) => l.employeeId === e.id);
        const taken = mine.filter((l) => l.status === "approuvé").reduce((s, l) => s + l.days, 0);
        const pending = mine.filter((l) => l.status === "en attente").reduce((s, l) => s + l.days, 0);
        return {
          employeeId: e.id,
          employeeName: `${e.firstName} ${e.lastName}`,
          department: e.department,
          quota: settings.annualLeaveDays,
          taken,
          pending,
          remaining: Math.max(0, settings.annualLeaveDays - taken - pending),
        };
      });
    }, 340),
  });
}

/** Dépose ou modifie une demande de congé. */
export function useSaveLeave() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: commit<LeaveRequest>(saveLeave, "conge", (l) => `${l.employeeName} · ${l.type}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leaves"] });
      void queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Approuve ou refuse une demande (Direction et RH uniquement). */
export function useDecideLeave() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      leave,
      status,
      note,
      user,
    }: {
      leave: LeaveRequest;
      status: LeaveRequest["status"];
      note?: string | undefined;
      user?: string | undefined;
    }) =>
      new Promise<LeaveRequest>((resolve) => {
        setTimeout(() => {
          const next: LeaveRequest = {
            ...leave,
            status,
            decidedBy: user ?? "Utilisateur",
            decidedAt: new Date().toISOString(),
            decisionNote: note,
          };
          saveLeave(next);
          logChange({
            scope: "conge",
            entityId: next.id,
            entityLabel: `${next.employeeName} · ${next.type}`,
            action: "modification",
            user: user ?? "Utilisateur",
            fields: [{ field: "Statut", before: leave.status, after: status }],
          });
          resolve(next);
        }, 260);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leaves"] });
      void queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

/** Supprime une demande de congé. */
export function useDeleteLeave() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ leave, user }: { leave: LeaveRequest; user?: string | undefined }) =>
      new Promise<LeaveRequest>((resolve) => {
        setTimeout(() => {
          removeLeave(leave.id);
          logChange({
            scope: "conge",
            entityId: leave.id,
            entityLabel: `${leave.employeeName} · ${leave.type}`,
            action: "suppression",
            user: user ?? "Utilisateur",
            fields: [{ field: "Statut", before: leave.status, after: "supprimée" }],
          });
          resolve(leave);
        }, 240);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leaves"] });
      void queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

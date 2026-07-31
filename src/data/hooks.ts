import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDataset, todayKey } from "./demo";
import {
  diffFields,
  getChangelog,
  getOverrides,
  logChange,
  overlay,
  removeEvent,
  removeTask,
  saveEmployee,
  saveEvent,
  saveProject,
  saveSite,
  saveTask,
  type ChangeEntry,
  type ChangeScope,
} from "./store";
import type { AttendanceStatus, CalendarEvent, Employee, Project, Site, Task } from "./types";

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

export function useEmployees() {
  return useQuery({
    queryKey: ["employees"],
    queryFn: delayed(() => overlay(getDataset().employees, getOverrides().employees)),
  });
}

export function useEmployee(id: string) {
  return useQuery({
    queryKey: ["employee", id],
    queryFn: delayed(
      () => overlay(getDataset().employees, getOverrides().employees).find((e) => e.id === id) ?? null,
      320,
    ),
  });
}

export function useAttendance() {
  return useQuery({
    queryKey: ["attendance"],
    queryFn: delayed(() => getDataset().attendance, 520),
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
  return useQuery({ queryKey: ["monthly-sheet"], queryFn: delayed(() => getDataset().monthlySheet, 460) });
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
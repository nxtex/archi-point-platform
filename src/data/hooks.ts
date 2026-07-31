import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDataset, todayKey } from "./demo";
import { getOverrides, overlay, saveProject, saveSite } from "./store";
import type { AttendanceStatus, Project, Site } from "./types";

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
    queryFn: delayed(() => getDataset().employees),
  });
}

export function useEmployee(id: string) {
  return useQuery({
    queryKey: ["employee", id],
    queryFn: delayed(() => getDataset().employees.find((e) => e.id === id) ?? null, 320),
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

/** Enregistre (création ou modification) un projet dans la couche locale. */
export function useSaveProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (project: Project) =>
      new Promise<Project>((resolve) => {
        setTimeout(() => {
          saveProject(project);
          resolve(project);
        }, 350);
      }),
    onSuccess: (project) => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["project", project.id] });
    },
  });
}

/** Enregistre (création ou modification) un chantier dans la couche locale. */
export function useSaveSite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (site: Site) =>
      new Promise<Site>((resolve) => {
        setTimeout(() => {
          saveSite(site);
          resolve(site);
        }, 350);
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sites"] });
    },
  });
}

export function useTasks() {
  return useQuery({ queryKey: ["tasks"], queryFn: delayed(() => getDataset().tasks, 360) });
}

export function useAlerts() {
  return useQuery({ queryKey: ["alerts"], queryFn: delayed(() => getDataset().alerts, 300) });
}

export function useAudit() {
  return useQuery({ queryKey: ["audit"], queryFn: delayed(() => getDataset().audit) });
}

export function useEvents() {
  return useQuery({ queryKey: ["events"], queryFn: delayed(() => getDataset().events, 340) });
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
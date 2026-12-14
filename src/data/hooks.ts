import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDataset, todayKey } from "./demo";
import { buildPayroll, computeDay, recomputeRecord } from "./rules";
import { readSettings } from "@/lib/settings";
import { canInvite, dataScope } from "@/lib/access";
import { readSession, type Role } from "@/lib/auth";
import { diffFields, getChangelog, getOverrides, logChange, overlay, removeDocument, removeEvent, removeLeave, saveAttendance, saveAttendanceBatch, saveDocument, saveEmployee, saveLeave, saveEvent, saveProject, saveSite, saveTask, type ChangeEntry, type ChangeScope } from "./store";
import { createFirebaseInvitation, listFirebaseInvitations, revokeFirebaseInvitation, toLegacyInvitation, type FirebaseInvitation } from "@/lib/firebase-invitations";
import { requireFirebase, firebaseConfigured } from "@/lib/firebase";
import { deleteStorageObject, uploadDocumentFile } from "@/lib/firebase-storage";
import { workedHours } from "@/lib/time";
import { markNotificationsRead, notifyEmployee, notifyHr, sendNotifications } from "@/lib/notifications";
import { listProjects, listSites, listTasks, listEmployees, listEvents, listLeaves, listAttendances, listNotifications, listSettings, listAuditLogs, listDocuments, saveDocumentRemote, deleteDocumentRemote, saveAttendanceRemote, saveProject as saveProjectRemote, saveSite as saveSiteRemote, saveTask as saveTaskRemote, saveEmployeeRemote, saveEventRemote, saveLeaveRemote, saveSettingsRemote, deleteTaskRemote, deleteProject as deleteProjectRemote, deleteSite as deleteSiteRemote, deleteEmployeeRemote, deleteEventRemote, deleteLeaveRemote } from "@/lib/firestoreData";
import type { Alert, AttendanceRecord, AttendanceStatus, CalendarEvent, DocumentEntry, Employee, LeaveBalance, LeaveRequest, PayrollLine, Project, Site, Task } from "./types";

function delayed<T>(build: () => T, ms = 420) { return () => new Promise<T>((resolve) => { setTimeout(() => resolve(build()), ms); }); }
function scopeSuffix(): string { const session = readSession(); if (dataScope(session?.role) === "all") return "all"; return session?.employeeId ?? session?.email ?? "self"; }
function scopeEmployees(list: Employee[]): Employee[] { const session = readSession(); if (dataScope(session?.role) === "all") return list; const email = session?.email?.toLowerCase(); return list.filter((e) => e.id === session?.employeeId || (!!email && e.email.toLowerCase() === email)); }
function scopeAttendance(rows: AttendanceRecord[], employees: Employee[]): AttendanceRecord[] { const session = readSession(); if (dataScope(session?.role) === "all") return rows; const allowed = new Set(scopeEmployees(employees).map((e) => e.id)); return rows.filter((r) => allowed.has(r.employeeId)); }
function orgId(): string | null { return readSession()?.organizationId ?? null; }
function useRemoteData() { return firebaseConfigured && !!orgId(); }

export function useEmployees() { return useQuery({ queryKey: ["employees", orgId(), scopeSuffix()], queryFn: async () => useRemoteData() ? scopeEmployees(await listEmployees(requireFirebase().db, orgId()!)) : scopeEmployees(overlay(getDataset().employees, getOverrides().employees)) }); }
export function useEmployee(id: string) { return useQuery({ queryKey: ["employee", id, orgId(), scopeSuffix()], queryFn: async () => (useRemoteData() ? scopeEmployees(await listEmployees(requireFirebase().db, orgId()!)) : scopeEmployees(overlay(getDataset().employees, getOverrides().employees))).find((e) => e.id === id) ?? null }); }
export function useAttendance() {
  const session = readSession();
  return useQuery({
    queryKey: ["attendance", orgId(), scopeSuffix()],
    queryFn: async () => {
      const employees = useRemoteData()
        ? scopeEmployees(await listEmployees(requireFirebase().db, orgId()!))
        : scopeEmployees(overlay(getDataset().employees, getOverrides().employees));
      if (useRemoteData() && session?.organizationId && session.uid) {
        const canManage = dataScope(session.role) === "all";
        const rows = await listAttendances(requireFirebase().db, session.organizationId, session.uid, canManage);
        return rows.map((r) => {
          const checkIn = typeof r["checkIn"] === "string" ? r["checkIn"] : null;
          const checkOut = typeof r["checkOut"] === "string" ? r["checkOut"] : null;
          const hours = Number(workedHours(checkIn, checkOut).toFixed(2));
          const state = String(r["state"] ?? "present");
          const status: AttendanceStatus = state === "absent" ? "absent" : state === "leave" ? "justified" : state === "refused" ? "absent" : "present";
          return { id: r.id, employeeId: String(r["employeeId"] ?? ""), date: String(r["date"] ?? ""), checkIn, checkOut, hours, status, site: String(r["siteName"] ?? ""), latitude: typeof r["latitude"] === "number" ? r["latitude"] : null, longitude: typeof r["longitude"] === "number" ? r["longitude"] : null, accuracy: typeof r["accuracy"] === "number" ? r["accuracy"] : null, geolocationUsed: Boolean(r["geolocationUsed"]) };
        }).sort((a, b) => b.date.localeCompare(a.date));
      }
      const settings = readSettings();
      return scopeAttendance(overlay(getDataset().attendance, getOverrides().attendance), employees).map((r) => recomputeRecord(r, settings)).sort((a, b) => b.date.localeCompare(a.date));
    },
    enabled: !!session,
  });
}
export function useAnomalies() {
  const session = readSession();
  return useQuery({
    queryKey: ["anomalies", orgId(), scopeSuffix()],
    queryFn: async () => {
      if (useRemoteData() && session?.organizationId && session.uid) {
        const rows = await listAttendances(requireFirebase().db, session.organizationId, session.uid, dataScope(session.role) === "all");
        const settings = (await listSettings(requireFirebase().db, session.organizationId)) ?? readSettings();
        return rows.map((r) => {
          const row: AttendanceRecord = {
            id: r.id,
            employeeId: String(r["employeeId"] ?? ""),
            date: String(r["date"] ?? ""),
            checkIn: typeof r["checkIn"] === "string" ? r["checkIn"] : null,
            checkOut: typeof r["checkOut"] === "string" ? r["checkOut"] : null,
            hours: 0,
            status: String(r["state"] ?? "present") === "absent" ? "absent" : String(r["state"] ?? "present") === "leave" ? "justified" : "present",
            site: String(r["siteName"] ?? ""),
            comment: typeof r["comment"] === "string" ? r["comment"] : undefined,
          };
          return { row, computed: computeDay(row, settings) };
        }).filter(({ computed }) => computed.anomaly !== null).slice(0, 60);
      }
      const settings = readSettings();
      const employees = overlay(getDataset().employees, getOverrides().employees);
      return scopeAttendance(overlay(getDataset().attendance, getOverrides().attendance), employees).map((row) => ({ row, computed: computeDay(row, settings) })).filter(({ computed }) => computed.anomaly !== null).slice(0, 60);
    },
  });
}
export interface SavePayload<T> { next: T; previous?: T | null | undefined; user?: string | undefined; }
export function useSaveAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ next, previous, user, label }: SavePayload<AttendanceRecord> & { label?: string }) => {
      const session = readSession();
      const activeSettings = useRemoteData() && session?.organizationId ? ((await listSettings(requireFirebase().db, session.organizationId)) ?? readSettings()) : readSettings();
      const computed = recomputeRecord(next, activeSettings);
      if (useRemoteData() && session?.organizationId && session.uid) await saveAttendanceRemote(requireFirebase().db, session.organizationId, computed as unknown as Record<string, unknown>, session.uid);
      else saveAttendance(computed);
      const fields = diffFields(previous ?? null, computed);
      logChange({ scope: "rh", entityId: computed.id, entityLabel: `${label ?? computed.employeeId} · ${computed.date}`, action: previous ? "modification" : "création", user: user ?? "Utilisateur", fields });
      return computed;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["attendance"] });
      void queryClient.invalidateQueries({ queryKey: ["anomalies"] });
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}
export function useImportAttendance() {
  return useMutation({
    mutationFn: async ({ records, user, fileName }: { records: AttendanceRecord[]; user?: string | undefined; fileName: string }) => {
      const session = readSession();
      const activeSettings = useRemoteData() && session?.organizationId ? ((await listSettings(requireFirebase().db, session.organizationId)) ?? readSettings()) : readSettings();
      const computed = records.map((r) => recomputeRecord(r, activeSettings));
      if (useRemoteData() && session?.organizationId && session.uid) {
        for (const record of computed) await saveAttendanceRemote(requireFirebase().db, session.organizationId, record as unknown as Record<string, unknown>, session.uid);
      } else saveAttendanceBatch(computed);
      if (useRemoteData() && session?.organizationId && session.uid) void sendNotifications(requireFirebase().db, session.organizationId, session.uid, [session.uid], { type: "import", severity: "success", title: "Import terminé", detail: `${records.length} pointage(s) intégré(s) depuis ${fileName}.`, entityType: "attendances" });
      logChange({ scope: "rh", entityId: `import-${Date.now()}`, entityLabel: `Import ${fileName}`, action: "création", user: user ?? "Utilisateur", fields: [{ field: "Pointages intégrés", before: "0", after: String(records.length) }] });
      return records.length;
    },
  });
}
export function usePayroll(month: string) {
  return useQuery({
    queryKey: ["payroll", month, orgId(), scopeSuffix()],
    queryFn: async () => {
      const session = readSession();
      const settings = useRemoteData() && session?.organizationId ? ((await listSettings(requireFirebase().db, session.organizationId)) ?? readSettings()) : readSettings();
      const employees = useRemoteData() && session?.organizationId
        ? scopeEmployees(await listEmployees(requireFirebase().db, session.organizationId))
        : scopeEmployees(overlay(getDataset().employees, getOverrides().employees));
      const attendance: AttendanceRecord[] = useRemoteData() && session?.organizationId && session.uid
        ? (await listAttendances(requireFirebase().db, session.organizationId, session.uid, dataScope(session.role) === "all"))
            .map((r) => ({
              id: String(r.id),
              employeeId: String(r["employeeId"] ?? ""),
              date: String(r["date"] ?? ""),
              checkIn: typeof r["checkIn"] === "string" ? r["checkIn"] : null,
              checkOut: typeof r["checkOut"] === "string" ? r["checkOut"] : null,
              hours: 0,
              status: String(r["state"] ?? "present") === "absent" ? "absent" : String(r["state"] ?? "present") === "leave" ? "justified" : "present",
              site: String(r["siteName"] ?? ""),
              comment: typeof r["comment"] === "string" ? r["comment"] : undefined,
            }))
        : scopeAttendance(overlay(getDataset().attendance, getOverrides().attendance), employees);
      return buildPayroll(employees, attendance, settings, month);
    },
  });
}
export function useDocuments() {
  return useQuery({
    queryKey: ["documents", orgId()],
    queryFn: async (): Promise<DocumentEntry[]> => {
      if (useRemoteData()) {
        const session = readSession();
        const viewer = session ? { uid: session.uid, canViewAll: session.role === "Direction" || session.role === "RH" } : undefined;
        return (await listDocuments(requireFirebase().db, orgId()!, viewer)).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
      }
      const o = getOverrides();
      return o.documents.filter((d) => !o.removedDocuments.includes(d.id)).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    },
  });
}
export function useLogSettings() { const queryClient = useQueryClient(); return useMutation({ mutationFn: ({ label, fields, user }: { label: string; fields: Array<{ field: string; before: string; after: string }>; user?: string | undefined }) => new Promise<void>((resolve) => { setTimeout(() => { logChange({ scope: "parametre", entityId: "parametres", entityLabel: label, action: "modification", user: user ?? "Utilisateur", fields }); resolve(); }, 200); }), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["changelog"] }); void queryClient.invalidateQueries({ queryKey: ["attendance"] }); void queryClient.invalidateQueries({ queryKey: ["payroll"] }); } }); }
export function useSaveDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ next, previous, user, file }: SavePayload<DocumentEntry> & { file?: File | null | undefined }) => {
      const session = readSession();
      if (useRemoteData() && session?.organizationId && session.uid) {
        let entry = next;
        if (file) {
          const uploaded = await uploadDocumentFile(file, next.id, session.organizationId);
          entry = { ...next, storagePath: uploaded.storagePath, downloadUrl: uploaded.downloadUrl, mime: uploaded.mime };
          // Remplacement du fichier : l'ancien objet n'est plus référencé.
          if (previous?.storagePath && previous.storagePath !== uploaded.storagePath) await deleteStorageObject(previous.storagePath).catch(() => undefined);
        }
        const saved = await saveDocumentRemote(requireFirebase().db, session.organizationId, entry, session.uid);
        logChange({ scope: "document", entityId: entry.id, entityLabel: entry.name, action: previous ? "modification" : "création", user: user ?? session.name ?? "Utilisateur", fields: diffFields(previous ?? null, entry) });
        return saved;
      }
      saveDocument(next);
      return next;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}
export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ document, user }: { document: DocumentEntry; user?: string | undefined }) => {
      const session = readSession();
      if (useRemoteData() && session?.organizationId) {
        await deleteDocumentRemote(requireFirebase().db, document.id);
        if (document.storagePath) await deleteStorageObject(document.storagePath).catch((error) => console.error("ArchiPoint Storage: suppression du fichier impossible.", error));
      } else removeDocument(document.id);
      logChange({ scope: "document", entityId: document.id, entityLabel: document.name, action: "suppression", user: user ?? session?.name ?? "Utilisateur", fields: [{ field: "Catégorie", before: document.category, after: "supprimé" }] });
      return document;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}
export function useSites() { return useQuery({ queryKey: ["sites", orgId()], queryFn: async () => useRemoteData() ? listSites(requireFirebase().db, orgId()!) : overlay(getDataset().sites, getOverrides().sites) }); }
export function useProjects() { return useQuery({ queryKey: ["projects", orgId()], queryFn: async () => useRemoteData() ? listProjects(requireFirebase().db, orgId()!) : overlay(getDataset().projects, getOverrides().projects) }); }
function commit<T extends { id: string }>(persist: (item: T) => void, scope: ChangeScope, label: (item: T) => string, extraScope?: (payload: SavePayload<T>) => ChangeScope | null) { return ({ next, previous, user }: SavePayload<T>) => new Promise<T>((resolve) => { setTimeout(() => { persist(next); const fields = diffFields(previous ?? null, next); if (!previous || fields.length) { const entry = { scope, entityId: next.id, entityLabel: label(next), action: previous ? ("modification" as const) : ("création" as const), user: user ?? "Utilisateur", fields }; logChange(entry); const second = extraScope?.({ next, previous, user }); if (second) logChange({ ...entry, scope: second }); } resolve(next); }, 320); }); }
export function useSaveEmployee() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ next, previous, user }: SavePayload<Employee>) => { const saved = useRemoteData() ? await saveEmployeeRemote(requireFirebase().db, orgId()!, next) : await commit<Employee>(saveEmployee, "employe", (e) => `${e.firstName} ${e.lastName}`, ({ next, previous }) => !previous || previous.status !== next.status || previous.contract !== next.contract || previous.department !== next.department || previous.site !== next.site ? "rh" : null)({ next, previous, user }); if (useRemoteData()) logChange({ scope: "employe", entityId: next.id, entityLabel: `${next.firstName} ${next.lastName}`, action: previous ? "modification" : "création", user: user ?? readSession()?.name ?? "Utilisateur", fields: diffFields(previous ?? null, next) }); return saved; }, onSuccess: (employee) => { void queryClient.invalidateQueries({ queryKey: ["employees"] }); void queryClient.invalidateQueries({ queryKey: ["employee", employee.id] }); void queryClient.invalidateQueries({ queryKey: ["sites"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useSaveProject() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ next, previous, user }: SavePayload<Project>) => { const saved = useRemoteData() ? await saveProjectRemote(requireFirebase().db, orgId()!, next) : await commit<Project>(saveProject, "projet", (p) => p.name)({ next, previous, user }); if (useRemoteData()) logChange({ scope: "projet", entityId: next.id, entityLabel: next.name, action: previous ? "modification" : "création", user: user ?? readSession()?.name ?? "Utilisateur", fields: diffFields(previous ?? null, next) }); return saved; }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["projects"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useDeleteProject() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ project, user }: { project: Project; user?: string | undefined }) => { if (!useRemoteData()) throw new Error("Suppression locale non prise en charge"); await deleteProjectRemote(requireFirebase().db, project.id); logChange({ scope: "projet", entityId: project.id, entityLabel: project.name, action: "suppression", user: user ?? readSession()?.name ?? "Utilisateur", fields: [{ field: "Projet", before: project.name, after: "supprimé" }] }); return project; }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["projects"] }); void queryClient.invalidateQueries({ queryKey: ["project"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useSaveSite() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ next, previous, user }: SavePayload<Site>) => { const saved = useRemoteData() ? await saveSiteRemote(requireFirebase().db, orgId()!, next) : await commit<Site>(saveSite, "chantier", (s) => s.name)({ next, previous, user }); if (useRemoteData()) logChange({ scope: "chantier", entityId: next.id, entityLabel: next.name, action: previous ? "modification" : "création", user: user ?? readSession()?.name ?? "Utilisateur", fields: diffFields(previous ?? null, next) }); return saved; }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["sites"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useSaveTask() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ next, previous, user }: SavePayload<Task>) => { const saved = useRemoteData() ? await saveTaskRemote(requireFirebase().db, orgId()!, next, readSession()?.uid ?? "") : await commit<Task>(saveTask, "tache", (t) => t.title)({ next, previous, user }); if (useRemoteData()) logChange({ scope: "tache", entityId: next.id, entityLabel: next.title, action: previous ? "modification" : "création", user: user ?? readSession()?.name ?? "Utilisateur", fields: diffFields(previous ?? null, next) }); return saved; }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["tasks"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useDeleteTask() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ task, user }: { task: Task; user?: string | undefined }) => { if (useRemoteData()) { await deleteTaskRemote(requireFirebase().db, task.id); logChange({ scope: "tache", entityId: task.id, entityLabel: task.title, action: "suppression", user: user ?? readSession()?.name ?? "Utilisateur", fields: [{ field: "Statut", before: task.column, after: "supprimé" }] }); return task; } throw new Error("Suppression locale non prise en charge"); }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["tasks"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useTasks() { return useQuery({ queryKey: ["tasks", orgId()], queryFn: async () => useRemoteData() ? listTasks(requireFirebase().db, orgId()!) : (() => { const o = getOverrides(); return overlay(getDataset().tasks, o.tasks).filter((t) => !o.removedTasks.includes(t.id)); })() }); }
export function useAlerts() {
  const session = readSession();
  return useQuery({
    queryKey: ["alerts", orgId(), session?.uid],
    queryFn: async () => {
      if (useRemoteData() && session?.organizationId && session.uid) {
        const rows = await listNotifications(requireFirebase().db, session.organizationId, session.uid);
        return rows.map((r) => ({
          id: r.id,
          type: String(r["type"] ?? "anomalie") as Alert["type"],
          severity: String(r["severity"] ?? "info") as "info" | "warning" | "critical" | "success",
          title: String(r["title"] ?? "Notification"),
          detail: String(r["detail"] ?? ""),
          at: typeof r["createdAt"] === "string" ? r["createdAt"] : "",
          read: r["readAt"] != null,
        })).sort((a, b) => b.at.localeCompare(a.at));
      }
      return getDataset().alerts;
    },
    enabled: !!session,
    refetchInterval: 60_000,
  });
}
export function useMarkAlerts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, read }: { ids: string[]; read: boolean }) => {
      if (useRemoteData() && ids.length) await markNotificationsRead(requireFirebase().db, ids, read);
    },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: ["alerts"] }); },
  });
}
export function useAudit() {
  return useQuery({
    queryKey: ["audit", orgId(), scopeSuffix()],
    queryFn: async () => {
      const session = readSession();
      if (useRemoteData() && session?.organizationId && ["Direction", "RH", "Chef de projet", "Conducteur de travaux"].includes(session.role)) {
        const rows = await listAuditLogs(requireFirebase().db, session.organizationId);
        return rows
          .map((a) => ({
            id: String(a.id),
            user: String(a["user"] ?? a["actorUid"] ?? ""),
            action: String(a["action"] ?? "modification"),
            entity: String(a["entity"] ?? ""),
            field: String(a["field"] ?? ""),
            before: String(a["before"] ?? ""),
            after: String(a["after"] ?? ""),
            at: String(a["at"] ?? ""),
            ip: String(a["ip"] ?? "—"),
          }))
          .sort((a, b) => b.at.localeCompare(a.at));
      }
      return getChangelog().map((a) => ({
        id: a.id,
        user: a.user,
        action: a.action,
        entity: a.entityLabel,
        field: a.fields.map((f) => f.field).join(", "),
        before: a.fields.map((f) => f.before).join(" | "),
        after: a.fields.map((f) => f.after).join(" | "),
        at: a.at,
        ip: "—",
      }));
    },
  });
}
export function useEvents() { const session = readSession(); const canManage = !!session && ["Direction", "RH", "Chef de projet", "Conducteur de travaux"].includes(session.role); return useQuery({ queryKey: ["events", orgId(), session?.uid], queryFn: async () => useRemoteData() ? listEvents(requireFirebase().db, orgId()!, session?.uid ?? "", canManage) : (() => { const o = getOverrides(); return overlay(getDataset().events, o.events).filter((e) => !o.removedEvents.includes(e.id)); })() }); }
export function useSaveEvent() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ next, previous, user }: SavePayload<CalendarEvent>) => { const saved = useRemoteData() ? await saveEventRemote(requireFirebase().db, orgId()!, next) : await commit<CalendarEvent>(saveEvent, "evenement", (e) => e.title)({ next, previous, user }); if (useRemoteData()) logChange({ scope: "evenement", entityId: next.id, entityLabel: next.title, action: previous ? "modification" : "création", user: user ?? readSession()?.name ?? "Utilisateur", fields: diffFields(previous ?? null, next) }); return saved; }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["events"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useDeleteEvent() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ event, user }: { event: CalendarEvent; user?: string | undefined }) => { if (useRemoteData()) { await deleteEventRemote(requireFirebase().db, event.id); logChange({ scope: "evenement", entityId: event.id, entityLabel: event.title, action: "suppression", user: user ?? readSession()?.name ?? "Utilisateur", fields: [{ field: "Intitulé", before: event.title, after: "supprimé" }] }); return event; } removeEvent(event.id); return event; }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["events"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
const SCOPE_FROM_ENTITY: Record<string, ChangeScope> = { "Employé": "employe", "Présence": "rh", Pointages: "rh", "Rôle": "rh", "Paramètres": "rh", Rapport: "rh", "Tâche": "tache", Chantier: "chantier", Projet: "projet" };
export function useChangelog(scope?: ChangeScope, entityId?: string) {
  const session = readSession();
  return useQuery({
    queryKey: ["changelog", scope ?? "all", entityId ?? "all", orgId()],
    queryFn: async () => {
      if (useRemoteData() && session?.organizationId && session.role && ["Direction", "RH", "Chef de projet", "Conducteur de travaux"].includes(session.role)) {
        const rows = await listAuditLogs(requireFirebase().db, session.organizationId);
        return rows.map((a) => ({
          id: String(a.id),
          scope: String(a["scope"] ?? "rh") as ChangeScope,
          entityId: String(a["entityId"] ?? ""),
          entityLabel: String(a["entity"] ?? ""),
          action: String(a["action"] ?? "modification") as ChangeEntry["action"],
          user: String(a["user"] ?? a["actorUid"] ?? ""),
          at: String(a["at"] ?? ""),
          fields: [{ field: String(a["field"] ?? ""), before: String(a["before"] ?? ""), after: String(a["after"] ?? "") }],
        })).filter((e) => (scope ? e.scope === scope : true)).filter((e) => (entityId ? e.entityId === entityId : true)).sort((a, b) => b.at.localeCompare(a.at));
      }
      return getChangelog()
        .filter((e) => (scope ? e.scope === scope : true))
        .filter((e) => (entityId ? e.entityId === entityId : true))
        .sort((a, b) => b.at.localeCompare(a.at));
    },
  });
}
export function usePunches() { return useQuery({ queryKey: ["punches", scopeSuffix()], queryFn: delayed(() => getDataset().punches, 300) }); }
export function useMonthlySheet() {
  const session = readSession();
  return useQuery({
    queryKey: ["monthly-sheet", orgId(), scopeSuffix()],
    queryFn: async () => {
      if (useRemoteData() && session?.organizationId && session.uid) {
        const employees = scopeEmployees(await listEmployees(requireFirebase().db, session.organizationId));
        const rows = await listAttendances(requireFirebase().db, session.organizationId, session.uid, dataScope(session.role) === "all");
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const daysInMonth = new Date(year, now.getMonth() + 1, 0).getDate();
        return {
          month: `${year}-${month}`,
          label: now.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
          daysInMonth,
          rows: employees.map((employee) => {
            const employeeRows = rows.filter((row) => String(row["employeeId"] ?? "") === employee.id);
            const days = Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const date = `${year}-${month}-${String(day).padStart(2, "0")}`;
              const row = employeeRows.find((item) => String(item["date"] ?? "") === date);
              const weekday = new Date(`${date}T12:00:00`).getDay();
              const weekend = weekday === 0 || weekday === 6;
              const state = String(row?.["state"] ?? "");
              return { day, in: typeof row?.["checkIn"] === "string" ? row["checkIn"] : null, out: typeof row?.["checkOut"] === "string" ? row["checkOut"] : null, kind: weekend ? "weekend" as const : state === "leave" ? "congé" as const : state === "absent" ? "absent" as const : row?.["checkIn"] && row?.["checkOut"] ? "complet" as const : row?.["checkIn"] ? "partiel" as const : "absent" as const };
            });
            return { employeeId: employee.id, employeeNumber: employee.employeeNumber, name: `${employee.firstName} ${employee.lastName}`, department: employee.department, days, regularHours: 0, lateMinutes: 0, earlyLeaveMinutes: 0, absenceHours: 0, overtimeHours: 0, annualLeaveHours: 0, sickLeaveHours: 0 };
          }),
        };
      }
      const sheet = getDataset().monthlySheet;
      const allowed = new Set(scopeEmployees(getDataset().employees).map((e) => e.id));
      return { ...sheet, rows: sheet.rows.filter((r) => allowed.has(r.employeeId)) };
    },
  });
}
export function workingDays(start: string, end: string): number { const from = new Date(start); const to = new Date(end); if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) return 0; let days = 0; const cursor = new Date(from); while (cursor <= to) { const day = cursor.getDay(); if (day !== 5 && day !== 6) days += 1; cursor.setDate(cursor.getDate() + 1); } return days; }
export function useLeaves() {
  return useQuery({
    queryKey: ["leaves", orgId(), scopeSuffix()],
    queryFn: async () => {
      if (useRemoteData()) {
        const session = readSession();
        if (!session?.uid || !session.organizationId) return [];
        return listLeaves(requireFirebase().db, session.organizationId, session.uid, dataScope(session.role) === "all");
      }
      return getOverrides().leaves
        .filter((l) => !getOverrides().removedLeaves.includes(l.id))
        .sort((a, b) => b.startDate.localeCompare(a.startDate));
    },
  });
}

export function useLeaveBalances(year: string) {
  return useQuery({
    queryKey: ["leave-balances", year, orgId(), scopeSuffix()],
    queryFn: async (): Promise<LeaveBalance[]> => {
      const session = readSession();
      const employees = useRemoteData() && session?.organizationId
        ? scopeEmployees(await listEmployees(requireFirebase().db, session.organizationId))
        : scopeEmployees(overlay(getDataset().employees, getOverrides().employees));
      const leaves = useRemoteData() && session?.organizationId
        ? await listLeaves(requireFirebase().db, session.organizationId, session.uid, dataScope(session.role) === "all")
        : getOverrides().leaves.filter((l) => !getOverrides().removedLeaves.includes(l.id));

      return employees.map((employee) => {
        const employeeLeaves = leaves.filter((leave) => leave.employeeId === employee.id && leave.startDate.startsWith(year));
        const taken = employeeLeaves.filter((leave) => leave.status === "approuvé").reduce((sum, leave) => sum + leave.days, 0);
        const pending = employeeLeaves.filter((leave) => leave.status === "en attente").reduce((sum, leave) => sum + leave.days, 0);
        const quota = employee.leaveBalance ?? readSettings().annualLeaveDays;
        return {
          employeeId: employee.id,
          employeeName: `${employee.firstName} ${employee.lastName}`,
          department: employee.department,
          quota,
          taken,
          pending,
          remaining: Math.max(quota - taken, 0),
        };
      });
    },
  });
}

export function useDecideLeave() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ leave, status, user }: { leave: LeaveRequest; status: LeaveRequest["status"]; user?: string | undefined }) => {
      const session = readSession();
      if (!session) throw new Error("Session introuvable.");
      const canManage = dataScope(session.role) === "all";
      if (!canManage && leave.employeeId !== session.employeeId) {
        throw new Error("Vous ne pouvez modifier que vos propres demandes.");
      }
      if (!canManage && status !== "annulé") {
        throw new Error("Seule l'annulation de votre demande est autorisée.");
      }
      const next = {
        ...leave,
        status,
        ...(status === "annulé"
          ? {}
          : {
              decidedBy: user ?? session?.name,
              decidedAt: new Date().toISOString(),
            }),
      };
      if (useRemoteData() && session?.organizationId && session.uid) {
        await saveLeaveRemote(requireFirebase().db, session.organizationId, next, session.uid, session.employeeId);
        const db = requireFirebase().db;
        const period = `${leave.type} du ${leave.startDate} au ${leave.endDate}`;
        if (canManage && (status === "approuvé" || status === "refusé")) {
          const note = (next as LeaveRequest).decisionNote;
          void notifyEmployee(db, session.organizationId, session.uid, leave.employeeId, (leave as LeaveRequest & { userId?: string }).userId, { type: "conge", severity: status === "approuvé" ? "success" : "warning", title: status === "approuvé" ? "Congé approuvé" : "Congé refusé", detail: note ? `${period}. ${note}` : `${period}.`, entityType: "leaveRequests", entityId: leave.id });
        } else if (!canManage && status === "annulé") {
          void notifyHr(db, session.organizationId, session.uid, { type: "conge", severity: "info", title: "Demande de congé annulée", detail: `${leave.employeeName || leave.employeeId} a annulé : ${period}.`, entityType: "leaveRequests", entityId: leave.id });
        }
      } else {
        saveLeave(next);
      }
      logChange({
        scope: "rh",
        entityId: leave.id,
        entityLabel: `Congé · ${leave.employeeId}`,
        action: "modification",
        user: user ?? session?.name ?? "Utilisateur",
        fields: [{ field: "Statut", before: leave.status, after: status }],
      });
      return next;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leaves"] });
      void queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

export function useSaveLeave() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ next, previous, user }: SavePayload<LeaveRequest>) => {
      const session = readSession();
      const saved = useRemoteData() && session?.organizationId && session.uid
        ? await saveLeaveRemote(requireFirebase().db, session.organizationId, next, session.uid, session.employeeId)
        : (saveLeave(next), next);
      if (!previous && next.status === "en attente" && useRemoteData() && session?.organizationId && session.uid) {
        void notifyHr(requireFirebase().db, session.organizationId, session.uid, { type: "conge", severity: "info", title: "Nouvelle demande de congé", detail: `${next.employeeName || next.employeeId} · ${next.type} du ${next.startDate} au ${next.endDate} (${next.days} j).`, entityType: "leaveRequests", entityId: next.id });
      }
      logChange({
        scope: "rh",
        entityId: next.id,
        entityLabel: `Congé · ${next.employeeId}`,
        action: previous ? "modification" : "création",
        user: user ?? session?.name ?? "Utilisateur",
        fields: diffFields(previous ?? null, next),
      });
      return saved;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leaves"] });
      void queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}

export function useDeleteLeave() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ leave, user }: { leave: LeaveRequest; user?: string | undefined }) => {
      const session = readSession();
      if (useRemoteData() && session?.organizationId) {
        await deleteLeaveRemote(requireFirebase().db, leave.id);
      } else {
        removeLeave(leave.id);
      }
      logChange({
        scope: "rh",
        entityId: leave.id,
        entityLabel: `Congé · ${leave.employeeId}`,
        action: "suppression",
        user: user ?? session?.name ?? "Utilisateur",
        fields: [{ field: "Statut", before: leave.status, after: "supprimé" }],
      });
      return leave;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leaves"] });
      void queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      void queryClient.invalidateQueries({ queryKey: ["changelog"] });
    },
  });
}
export function useInvitations() { return useQuery({ queryKey: ["invitations"], enabled: !useRemoteData() || canInvite(readSession()?.role), queryFn: async () => { if (useRemoteData()) return (await listFirebaseInvitations(requireFirebase().db, orgId()!)).map(toLegacyInvitation); return []; } }); }
export function useCreateInvitation() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async (invitation: FirebaseInvitation) => { if (useRemoteData()) return toLegacyInvitation(await createFirebaseInvitation({ employeeId: invitation.employeeId, employeeName: invitation.employeeName, email: invitation.email, role: invitation.role, organizationId: orgId()!, invitedBy: readSession()?.uid ?? "" })); return invitation; }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["invitations"] }); } }); }
export function useInviteEmployee() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ employee, role, user }: { employee: Employee; role: Role; user?: string | undefined }) => { const session = readSession(); if (!session?.organizationId || !session.uid) throw new Error("Votre compte n'est pas rattaché à une organisation."); const invitation = await createFirebaseInvitation({ employeeId: employee.id, employeeName: `${employee.firstName} ${employee.lastName}`, email: employee.email, role, organizationId: session.organizationId, invitedBy: session.uid }); logChange({ scope: "rh", entityId: employee.id, entityLabel: `Invitation · ${employee.firstName} ${employee.lastName}`, action: "création", user: user ?? session.name, fields: [{ field: "E-mail", before: "—", after: employee.email }, { field: "Rôle", before: "—", after: role }] }); return toLegacyInvitation(invitation); }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["invitations"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useRevokeInvitation() { const queryClient = useQueryClient(); return useMutation({ mutationFn: async ({ invitation, user }: { invitation: { id?: string | undefined; employeeId: string; employeeName: string; email: string }; user?: string | undefined }) => { await revokeFirebaseInvitation(invitation as unknown as FirebaseInvitation); logChange({ scope: "rh", entityId: invitation.employeeId, entityLabel: `Invitation · ${invitation.employeeName}`, action: "suppression", user: user ?? "Utilisateur", fields: [{ field: "E-mail", before: invitation.email, after: "révoquée" }] }); return invitation; }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["invitations"] }); void queryClient.invalidateQueries({ queryKey: ["changelog"] }); } }); }
export function useRole() { const session = readSession(); return (session?.role ?? "employee") as Role; }
export interface DashboardMetrics {
  present: number; absent: number; late: number; justified: number; monthHours: number; dailyAverage: number; attendanceRate: number;
  weekly: Array<{ label: string; heures: number; presents: number }>;
  byDepartment: Array<{ name: string; taux: number }>;
  employeeRates: Array<{ employeeId: string; rate: number | null; presentDays: number; observedDays: number }>;
  statusSplit: Array<{ name: string; value: number; key: AttendanceStatus }>;
  activeEmployees: number; activeSites: number; activeProjects: number; openTasks: number; overdueTasks: number; pendingLeaves: number;
}
export function useDashboard() {
  const session = readSession();
  return useQuery({
    queryKey: ["dashboard", orgId(), scopeSuffix()],
    queryFn: async () => {
      const remote = useRemoteData() && !!session?.organizationId && !!session.uid;
      const db = remote ? requireFirebase().db : null;
      const canManage = !!session && dataScope(session.role) === "all";
      const [employees, attendance, projects, sites, tasks, leaves, settings] = remote
        ? await Promise.all([
            listEmployees(db!, session!.organizationId!),
            listAttendances(db!, session!.organizationId!, session!.uid, canManage),
            listProjects(db!, session!.organizationId!),
            listSites(db!, session!.organizationId!),
            listTasks(db!, session!.organizationId!),
            listLeaves(db!, session!.organizationId!, session!.uid, canManage),
            listSettings(db!, session!.organizationId!),
          ])
        : [
            overlay(getDataset().employees, getOverrides().employees),
            overlay(getDataset().attendance, getOverrides().attendance),
            overlay(getDataset().projects, getOverrides().projects),
            overlay(getDataset().sites, getOverrides().sites),
            overlay(getDataset().tasks, getOverrides().tasks),
            overlay<LeaveRequest>([], getOverrides().leaves),
            null,
          ];

      const scopedEmployees = scopeEmployees(employees as Employee[]);
      const activeEmployees = scopedEmployees.filter((employee) => employee.status === "active");
      const activeEmployeeIds = new Set(activeEmployees.map((employee) => employee.id));
      const rawAttendance = (attendance as Array<Record<string, unknown>>).filter(
        (row) => activeEmployeeIds.has(String(row["employeeId"] ?? "")),
      );
      const activeSettings = (settings as ReturnType<typeof readSettings> | null) ?? readSettings();
      const attendanceByDay = new Map<string, {
        employeeId: string;
        date: string;
        checkIn: string | null;
        checkOut: string | null;
        state: string;
        hours: number;
        late: boolean;
      }>();

      for (const raw of rawAttendance) {
        const employeeId = String(raw["employeeId"] ?? "");
        const date = String(raw["date"] ?? "");
        if (!employeeId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const checkIn = typeof raw["checkIn"] === "string" && raw["checkIn"] ? raw["checkIn"] : null;
        const checkOut = typeof raw["checkOut"] === "string" && raw["checkOut"] ? raw["checkOut"] : null;
        const state = String(raw["state"] ?? raw["status"] ?? "present").toLowerCase();
        const key = `${employeeId}:${date}`;
        const previous = attendanceByDay.get(key);
        const startMinutes = Number(activeSettings.startAt?.slice(0, 2)) * 60 + Number(activeSettings.startAt?.slice(3, 5));
        const inMinutes = checkIn && /^\d{2}:\d{2}$/.test(checkIn)
          ? Number(checkIn.slice(0, 2)) * 60 + Number(checkIn.slice(3, 5))
          : null;
        const late = !!checkIn && inMinutes !== null && inMinutes - startMinutes > activeSettings.toleranceMinutes;
        const hours = checkIn && checkOut ? workedHours(checkIn, checkOut) : 0;
        const next = { employeeId, date, checkIn, checkOut, state, hours, late };
        if (!previous || (checkIn && !previous.checkIn) || (checkOut && !previous.checkOut)) {
          attendanceByDay.set(key, { ...previous, ...next, hours: Math.max(previous?.hours ?? 0, hours), late: previous?.late || late });
        }
      }

      const approvedLeaves = (leaves as LeaveRequest[]).filter((leave) => leave.status === "approuvé");
      const isApprovedLeave = (employeeId: string, date: string) =>
        approvedLeaves.some((leave) => leave.employeeId === employeeId && leave.startDate <= date && date <= leave.endDate);
      const isPresent = (row: { checkIn: string | null; state: string }) =>
        !!row.checkIn && !["absent", "refused", "leave", "justified"].includes(row.state);
      const isJustified = (row: { employeeId: string; date: string; state: string }) =>
        ["leave", "justified"].includes(row.state) || isApprovedLeave(row.employeeId, row.date);

      const today = todayKey();
      const todayRows = activeEmployees.map((employee) => attendanceByDay.get(`${employee.id}:${today}`)).filter(Boolean);
      const present = todayRows.filter((row) => row && isPresent(row)).length;
      const late = todayRows.filter((row) => row && isPresent(row) && row.late).length;
      const justified = activeEmployees.filter((employee) => {
        const row = attendanceByDay.get(`${employee.id}:${today}`);
        return row ? isJustified(row) && !isPresent(row) : isApprovedLeave(employee.id, today);
      }).length;
      const absent = Math.max(0, activeEmployees.length - present - justified);

      const month = today.slice(0, 7);
      const monthRows = [...attendanceByDay.values()].filter((row) => row.date.startsWith(month));
      const monthHours = Math.round(monthRows.reduce((sum, row) => sum + row.hours, 0));
      const monthDates = new Set(monthRows.map((row) => row.date));
      const dailyAverage = Number((monthHours / Math.max(monthDates.size, 1)).toFixed(1));

      const observedDates = [...new Set([...attendanceByDay.values()].filter((row) => {
        const age = Math.floor((new Date(today + "T12:00:00").getTime() - new Date(row.date + "T12:00:00").getTime()) / 86400000);
        return age >= 0 && age < 30;
      }).map((row) => row.date))].sort();

      const employeeRates = activeEmployees.map((employee) => {
        const eligibleDates = observedDates.filter((date) => !isApprovedLeave(employee.id, date)
          && !["leave", "justified"].includes(attendanceByDay.get(`${employee.id}:${date}`)?.state ?? ""));
        const presentDates = eligibleDates.filter((date) => {
          const row = attendanceByDay.get(`${employee.id}:${date}`);
          return !!row && isPresent(row);
        });
        return {
          employeeId: employee.id,
          rate: eligibleDates.length ? Math.round((presentDates.length / eligibleDates.length) * 100) : null,
          presentDays: presentDates.length,
          observedDays: eligibleDates.length,
        };
      });

      const weekly = Array.from({ length: 8 }, (_, index) => {
        const weekStart = new Date();
        weekStart.setHours(12, 0, 0, 0);
        weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7) - (7 - index) * 7);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 6);
        const startKey = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;
        const endKey = `${weekEnd.getFullYear()}-${String(weekEnd.getMonth() + 1).padStart(2, "0")}-${String(weekEnd.getDate()).padStart(2, "0")}`;
        const rows = [...attendanceByDay.values()].filter((row) => row.date >= startKey && row.date <= endKey);
        return {
          label: `S-${8 - index}`,
          heures: Math.round(rows.reduce((sum, row) => sum + row.hours, 0) * 10) / 10,
          presents: rows.filter((row) => isPresent(row)).length,
        };
      });

      const departments = [...new Set(scopedEmployees.map((employee) => employee.department))];
      const byDepartment = departments.map((name) => {
        const members = activeEmployees.filter((employee) => employee.department === name);
        let eligibleSlots = 0;
        let presentSlots = 0;
        for (const employee of members) {
          for (const date of observedDates) {
            const row = attendanceByDay.get(`${employee.id}:${date}`);
            if (isApprovedLeave(employee.id, date) || ["leave", "justified"].includes(row?.state ?? "")) continue;
            eligibleSlots += 1;
            if (row && isPresent(row)) presentSlots += 1;
          }
        }
        return { name, taux: eligibleSlots ? Math.round((presentSlots / eligibleSlots) * 100) : 0 };
      });

      let expectedSlots = 0;
      let recentPresent = 0;
      let recentLate = 0;
      let recentJustified = 0;
      for (const employee of activeEmployees) {
        for (const date of observedDates) {
          const row = attendanceByDay.get(`${employee.id}:${date}`);
          if (isApprovedLeave(employee.id, date) || ["leave", "justified"].includes(row?.state ?? "")) {
            recentJustified += 1;
            continue;
          }
          expectedSlots += 1;
          if (row && isPresent(row)) {
            if (row.late) recentLate += 1;
            else recentPresent += 1;
          }
        }
      }
      const inferredAbsent = Math.max(0, expectedSlots - recentPresent - recentLate);
      const statusSplit = [
        { name: "Présent", key: "present" as AttendanceStatus, value: recentPresent },
        { name: "Retard", key: "late" as AttendanceStatus, value: recentLate },
        { name: "Justifié", key: "justified" as AttendanceStatus, value: recentJustified },
        { name: "Absent", key: "absent" as AttendanceStatus, value: inferredAbsent },
      ];

      const taskRows = (tasks as Task[]).filter((task) => task.column !== "done");
      const pendingLeaveRows = (leaves as LeaveRequest[]).filter((leave) => leave.status === "en attente");
      const activeSites = (sites as Site[]).filter((site) => site.status === "active").length;
      const activeProjects = (projects as Project[]).filter((project) => project.status !== "livré").length;
      return {
        present,
        absent,
        late,
        justified,
        monthHours,
        dailyAverage,
        attendanceRate: activeEmployees.length - justified > 0
          ? Math.round(((present / (activeEmployees.length - justified)) * 1000)) / 10
          : 0,
        employeeRates,
        weekly,
        byDepartment,
        statusSplit,
        activeEmployees: activeEmployees.length,
        activeSites,
        activeProjects,
        openTasks: taskRows.length,
        overdueTasks: taskRows.filter((task) => task.dueAt < today).length,
        pendingLeaves: pendingLeaveRows.length,
      };
    },
    enabled: !!session,
  });
}
export function useProject(id: string) { return useQuery({ queryKey: ["project", id, orgId()], queryFn: async () => useRemoteData() && orgId() ? (await listProjects(requireFirebase().db, orgId()!)).find((p) => p.id === id) ?? null : overlay(getDataset().projects, getOverrides().projects).find((p) => p.id === id) ?? null }); }

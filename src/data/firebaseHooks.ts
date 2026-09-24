import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requireFirebase, firebaseConfigured } from "@/lib/firebase";
import { readSession } from "@/lib/auth";
import { listProjects, listSites, listTasks, listEvents, saveProject, saveSite, saveTask, saveEventRemote, deleteProject, deleteSite, deleteTaskRemote, deleteEventRemote } from "@/lib/firestoreData";
import type { CalendarEvent, Project, Site, Task } from "@/data/types";

function organizationId(): string | null {
  return readSession()?.organizationId ?? null;
}

function enabled() {
  return firebaseConfigured && !!organizationId();
}

export function useFirestoreProjects() {
  return useQuery({ queryKey: ["firestore-projects", organizationId()], enabled: enabled(), queryFn: async () => listProjects(requireFirebase().db, organizationId()!) });
}
export function useFirestoreSites() {
  return useQuery({ queryKey: ["firestore-sites", organizationId()], enabled: enabled(), queryFn: async () => listSites(requireFirebase().db, organizationId()!) });
}
export function useFirestoreTasks() {
  return useQuery({ queryKey: ["firestore-tasks", organizationId()], enabled: enabled(), queryFn: async () => listTasks(requireFirebase().db, organizationId()!) });
}
export function useFirestoreEvents() {
  const session = readSession();
  const canManage = !!session && ["Direction", "RH", "Chef de projet", "Conducteur de travaux"].includes(session.role);
  return useQuery({ queryKey: ["firestore-events", organizationId(), session?.uid], enabled: enabled(), queryFn: async () => listEvents(requireFirebase().db, organizationId()!, session?.uid ?? "", canManage) });
}

export function useSaveFirestoreProject() { const qc = useQueryClient(); return useMutation({ mutationFn: (project: Project) => saveProject(requireFirebase().db, organizationId()!, project), onSuccess: () => qc.invalidateQueries({ queryKey: ["firestore-projects"] }) }); }
export function useSaveFirestoreSite() { const qc = useQueryClient(); return useMutation({ mutationFn: (site: Site) => saveSite(requireFirebase().db, organizationId()!, site), onSuccess: () => qc.invalidateQueries({ queryKey: ["firestore-sites"] }) }); }
export function useSaveFirestoreTask() { const qc = useQueryClient(); return useMutation({ mutationFn: (task: Task) => saveTask(requireFirebase().db, organizationId()!, task, readSession()?.uid ?? ""), onSuccess: () => qc.invalidateQueries({ queryKey: ["firestore-tasks"] }) }); }
export function useSaveFirestoreEvent() { const qc = useQueryClient(); return useMutation({ mutationFn: (event: CalendarEvent) => saveEventRemote(requireFirebase().db, organizationId()!, event), onSuccess: () => qc.invalidateQueries({ queryKey: ["firestore-events"] }) }); }
export function useDeleteFirestoreProject() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => deleteProject(requireFirebase().db, id), onSuccess: () => qc.invalidateQueries({ queryKey: ["firestore-projects"] }) }); }
export function useDeleteFirestoreSite() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => deleteSite(requireFirebase().db, id), onSuccess: () => qc.invalidateQueries({ queryKey: ["firestore-sites"] }) }); }
export function useDeleteFirestoreTask() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => deleteTaskRemote(requireFirebase().db, id), onSuccess: () => qc.invalidateQueries({ queryKey: ["firestore-tasks"] }) }); }
export function useDeleteFirestoreEvent() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => deleteEventRemote(requireFirebase().db, id), onSuccess: () => qc.invalidateQueries({ queryKey: ["firestore-events"] }) }); }

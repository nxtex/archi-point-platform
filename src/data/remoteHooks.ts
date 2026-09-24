import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requireFirebase, firebaseConfigured } from "@/lib/firebase";
import { readSession } from "@/lib/auth";
import { listProjects, listSites, listTasks, listEvents, saveProject, saveSite, saveTask, saveEventRemote, deleteProject, deleteSite, deleteTaskRemote, deleteEventRemote } from "@/lib/firestoreData";
import type { CalendarEvent, Project, Site, Task } from "@/data/types";

function orgId() { return readSession()?.organizationId ?? null; }
function ready() { return firebaseConfigured && !!orgId(); }

export function useRemoteProjects() { return useQuery({ queryKey: ["remote-projects", orgId()], enabled: ready(), queryFn: () => listProjects(requireFirebase().db, orgId()!) }); }
export function useRemoteSites() { return useQuery({ queryKey: ["remote-sites", orgId()], enabled: ready(), queryFn: () => listSites(requireFirebase().db, orgId()!) }); }
export function useRemoteTasks() { return useQuery({ queryKey: ["remote-tasks", orgId()], enabled: ready(), queryFn: () => listTasks(requireFirebase().db, orgId()!) }); }
export function useRemoteEvents() { const session = readSession(); const canManage = !!session && ["Direction", "RH", "Chef de projet", "Conducteur de travaux"].includes(session.role); return useQuery({ queryKey: ["remote-events", orgId(), session?.uid], enabled: ready(), queryFn: () => listEvents(requireFirebase().db, orgId()!, session?.uid ?? "", canManage) }); }

export function useSaveRemoteProject() { const qc = useQueryClient(); return useMutation({ mutationFn: (x: Project) => saveProject(requireFirebase().db, orgId()!, x), onSuccess: () => qc.invalidateQueries({ queryKey: ["remote-projects"] }) }); }
export function useSaveRemoteSite() { const qc = useQueryClient(); return useMutation({ mutationFn: (x: Site) => saveSite(requireFirebase().db, orgId()!, x), onSuccess: () => qc.invalidateQueries({ queryKey: ["remote-sites"] }) }); }
export function useSaveRemoteTask() { const qc = useQueryClient(); return useMutation({ mutationFn: (x: Task) => saveTask(requireFirebase().db, orgId()!, x, readSession()?.uid ?? ""), onSuccess: () => qc.invalidateQueries({ queryKey: ["remote-tasks"] }) }); }
export function useSaveRemoteEvent() { const qc = useQueryClient(); return useMutation({ mutationFn: (x: CalendarEvent) => saveEventRemote(requireFirebase().db, orgId()!, x), onSuccess: () => qc.invalidateQueries({ queryKey: ["remote-events"] }) }); }

export function useDeleteRemoteProject() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => deleteProject(requireFirebase().db, id), onSuccess: () => qc.invalidateQueries({ queryKey: ["remote-projects"] }) }); }
export function useDeleteRemoteSite() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => deleteSite(requireFirebase().db, id), onSuccess: () => qc.invalidateQueries({ queryKey: ["remote-sites"] }) }); }
export function useDeleteRemoteTask() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => deleteTaskRemote(requireFirebase().db, id), onSuccess: () => qc.invalidateQueries({ queryKey: ["remote-tasks"] }) }); }
export function useDeleteRemoteEvent() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => deleteEventRemote(requireFirebase().db, id), onSuccess: () => qc.invalidateQueries({ queryKey: ["remote-events"] }) }); }

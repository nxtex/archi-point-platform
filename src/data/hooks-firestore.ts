/**
 * Hooks React Query connectés aux services Firestore (src/data/firestore/services.ts)
 *
 * Ces hooks remplacent progressivement ceux de src/data/hooks.ts qui lisaient
 * depuis le store en mémoire (src/data/store.ts). Migration incrémentale :
 * importer depuis ce fichier dans les nouveaux composants, puis basculer les
 * anciens un à un.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import {
  employees,
  projects,
  tasks,
  presences,
  conges,
  paie,
  documents,
  notifications,
  type Employee,
  type Project,
  type Task,
  type Presence,
  type Conge,
  type Paie,
  type Document,
  type Notification,
} from "./firestore";

// ============================================================================
// Employés
// ============================================================================

export function useEmployees(): UseQueryResult<Employee[]> {
  return useQuery({
    queryKey: ["employees"],
    queryFn: employees.getAll,
  });
}

export function useEmployee(id: string | undefined): UseQueryResult<Employee | null> {
  return useQuery({
    queryKey: ["employees", id],
    queryFn: () => employees.getById(id as string),
    enabled: Boolean(id),
  });
}

export function useCreateEmployee(): UseMutationResult<
  Employee,
  Error,
  Parameters<typeof employees.create>[0]
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: employees.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useUpdateEmployee(): UseMutationResult<
  void,
  Error,
  { id: string; data: Partial<Employee> }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => employees.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useDeleteEmployee(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: employees.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["employees"] }),
  });
}

// ============================================================================
// Projets / chantiers
// ============================================================================

export function useProjects(): UseQueryResult<Project[]> {
  return useQuery({
    queryKey: ["projects"],
    queryFn: projects.getAll,
  });
}

export function useProject(id: string | undefined): UseQueryResult<Project | null> {
  return useQuery({
    queryKey: ["projects", id],
    queryFn: () => projects.getById(id as string),
    enabled: Boolean(id),
  });
}

export function useProjectsByStatus(status: Project["status"]): UseQueryResult<Project[]> {
  return useQuery({
    queryKey: ["projects", "status", status],
    queryFn: () => projects.getByStatus(status),
  });
}

export function useCreateProject(): UseMutationResult<
  Project,
  Error,
  Parameters<typeof projects.create>[0]
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: projects.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useUpdateProject(): UseMutationResult<
  void,
  Error,
  { id: string; data: Partial<Project> }
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => projects.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useDeleteProject(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: projects.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}

// ============================================================================
// Tâches
// ============================================================================

export function useTasks(): UseQueryResult<Task[]> {
  return useQuery({
    queryKey: ["tasks"],
    queryFn: tasks.getAll,
  });
}

export function useTasksByProject(projectId: string | undefined): UseQueryResult<Task[]> {
  return useQuery({
    queryKey: ["tasks", "project", projectId],
    queryFn: () => tasks.getByProject(projectId as string),
    enabled: Boolean(projectId),
  });
}

export function useCreateTask(): UseMutationResult<Task, Error, Parameters<typeof tasks.create>[0]> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: tasks.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });
}

export function useUpdateTask(): UseMutationResult<void, Error, { id: string; data: Partial<Task> }> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => tasks.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });
}

export function useDeleteTask(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: tasks.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });
}

// ============================================================================
// Présences / pointeuse
// ============================================================================

export function usePresences(): UseQueryResult<Presence[]> {
  return useQuery({
    queryKey: ["presences"],
    queryFn: presences.getAll,
  });
}

export function usePresencesByUser(userId: string | undefined): UseQueryResult<Presence[]> {
  return useQuery({
    queryKey: ["presences", "user", userId],
    queryFn: () => presences.getByUser(userId as string),
    enabled: Boolean(userId),
  });
}

export function useCreatePresence(): UseMutationResult<
  Presence,
  Error,
  Parameters<typeof presences.create>[0]
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: presences.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["presences"] }),
  });
}

// ============================================================================
// Congés
// ============================================================================

export function useConges(): UseQueryResult<Conge[]> {
  return useQuery({
    queryKey: ["conges"],
    queryFn: conges.getAll,
  });
}

export function useCongesByUser(userId: string | undefined): UseQueryResult<Conge[]> {
  return useQuery({
    queryKey: ["conges", "user", userId],
    queryFn: () => conges.getByUser(userId as string),
    enabled: Boolean(userId),
  });
}

export function useCreateConge(): UseMutationResult<Conge, Error, Parameters<typeof conges.create>[0]> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: conges.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["conges"] }),
  });
}

export function useUpdateConge(): UseMutationResult<void, Error, { id: string; data: Partial<Conge> }> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => conges.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["conges"] }),
  });
}

// ============================================================================
// Paie
// ============================================================================

export function usePaie(): UseQueryResult<Paie[]> {
  return useQuery({
    queryKey: ["paie"],
    queryFn: paie.getAll,
  });
}

export function usePaieByUser(userId: string | undefined): UseQueryResult<Paie[]> {
  return useQuery({
    queryKey: ["paie", "user", userId],
    queryFn: () => paie.getByUser(userId as string),
    enabled: Boolean(userId),
  });
}

export function useCreatePaie(): UseMutationResult<Paie, Error, Parameters<typeof paie.create>[0]> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: paie.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["paie"] }),
  });
}

// ============================================================================
// Documents
// ============================================================================

export function useDocuments(): UseQueryResult<Document[]> {
  return useQuery({
    queryKey: ["documents"],
    queryFn: documents.getAll,
  });
}

export function useCreateDocument(): UseMutationResult<
  Document,
  Error,
  Parameters<typeof documents.create>[0]
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: documents.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["documents"] }),
  });
}

// ============================================================================
// Notifications
// ============================================================================

export function useNotificationsByUser(userId: string | undefined): UseQueryResult<Notification[]> {
  return useQuery({
    queryKey: ["notifications", "user", userId],
    queryFn: () => notifications.getByUser(userId as string),
    enabled: Boolean(userId),
  });
}

export function useCreateNotification(): UseMutationResult<
  Notification,
  Error,
  Parameters<typeof notifications.create>[0]
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notifications.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

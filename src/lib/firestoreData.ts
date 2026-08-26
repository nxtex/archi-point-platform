import { collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, setDoc, updateDoc, where, type DocumentData, type Firestore } from "firebase/firestore";
import type { CalendarEvent, Employee, Project, Site, Task } from "@/data/types";

function clean<T extends Record<string, unknown>>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withOrg<T extends Record<string, unknown>>(data: T, organizationId: string) {
  return clean({ ...data, organizationId });
}

function fromDoc<T>(snapshot: { id: string; data: () => DocumentData }): T & { id: string } {
  return { ...(snapshot.data() as T), id: snapshot.id };
}

export async function listCollection<T>(db: Firestore, collectionName: string, organizationId: string): Promise<Array<T & { id: string }>> {
  const ref = collection(db, collectionName);
  const snap = await getDocs(query(ref, where("organizationId", "==", organizationId)));
  return snap.docs.map((d) => fromDoc<T>(d));
}

export async function getOrganizationScoped<T>(db: Firestore, collectionName: string, organizationId: string, id: string): Promise<(T & { id: string }) | null> {
  const rows = await listCollection<T>(db, collectionName, organizationId);
  return rows.find((row) => row.id === id) ?? null;
}

export async function upsertOrganizationDoc<T extends Record<string, unknown>>(db: Firestore, collectionName: string, item: T & { id: string }, organizationId: string) {
  const { id, ...rest } = item;
  await setDoc(doc(db, collectionName, id), withOrg(rest, organizationId), { merge: true });
  return item;
}

export async function removeOrganizationDoc(db: Firestore, collectionName: string, id: string) {
  await deleteDoc(doc(db, collectionName, id));
}

export async function listProjects(db: Firestore, organizationId: string) { return listCollection<Project>(db, "projects", organizationId); }
export async function listSites(db: Firestore, organizationId: string) { return listCollection<Site>(db, "sites", organizationId); }
export async function listTasks(db: Firestore, organizationId: string) { return listCollection<Task>(db, "tasks", organizationId); }
export async function listEmployees(db: Firestore, organizationId: string) { return listCollection<Employee>(db, "employees", organizationId); }
export async function listEvents(db: Firestore, organizationId: string) { return listCollection<CalendarEvent>(db, "events", organizationId); }

export async function saveProject(db: Firestore, organizationId: string, project: Project) { return upsertOrganizationDoc(db, "projects", project as unknown as Project & Record<string, unknown>, organizationId); }
export async function saveSite(db: Firestore, organizationId: string, site: Site) { return upsertOrganizationDoc(db, "sites", site as unknown as Site & Record<string, unknown>, organizationId); }
export async function saveTask(db: Firestore, organizationId: string, task: Task) { return upsertOrganizationDoc(db, "tasks", task as unknown as Task & Record<string, unknown>, organizationId); }
export async function saveEmployeeRemote(db: Firestore, organizationId: string, employee: Employee) { return upsertOrganizationDoc(db, "employees", employee as unknown as Employee & Record<string, unknown>, organizationId); }
export async function saveEventRemote(db: Firestore, organizationId: string, event: CalendarEvent) { return upsertOrganizationDoc(db, "events", event as unknown as CalendarEvent & Record<string, unknown>, organizationId); }

export async function deleteProject(db: Firestore, id: string) { return removeOrganizationDoc(db, "projects", id); }
export async function deleteSite(db: Firestore, id: string) { return removeOrganizationDoc(db, "sites", id); }
export async function deleteTaskRemote(db: Firestore, id: string) { return removeOrganizationDoc(db, "tasks", id); }
export async function deleteEmployeeRemote(db: Firestore, id: string) { return removeOrganizationDoc(db, "employees", id); }
export async function deleteEventRemote(db: Firestore, id: string) { return removeOrganizationDoc(db, "events", id); }

export function docTimestamp() { return serverTimestamp(); }

import { collection, deleteDoc, doc, getDocs, query, setDoc, where, type DocumentData, type Firestore } from "firebase/firestore";
import type { CalendarEvent, Employee, Project, Site, Task } from "@/data/types";

function fromDoc<T>(snapshot: { id: string; data: () => DocumentData }): T & { id: string } {
  return { ...(snapshot.data() as T), id: snapshot.id };
}

export async function listCollection<T>(db: Firestore, collectionName: string, organizationId: string): Promise<Array<T & { id: string }>> {
  const snap = await getDocs(query(collection(db, collectionName), where("organizationId", "==", organizationId)));
  return snap.docs.map((item) => fromDoc<T>(item));
}

export async function upsertOrganizationDoc<T extends { id: string }>(db: Firestore, collectionName: string, organizationId: string, item: T) {
  const { id, ...data } = item;
  await setDoc(doc(db, collectionName, id), { ...data, organizationId }, { merge: true });
  return item;
}

export async function removeOrganizationDoc(db: Firestore, collectionName: string, id: string) {
  await deleteDoc(doc(db, collectionName, id));
}

export const listProjects = (db: Firestore, organizationId: string) => listCollection<Project>(db, "projects", organizationId);
export const listSites = (db: Firestore, organizationId: string) => listCollection<Site>(db, "sites", organizationId);
export const listTasks = (db: Firestore, organizationId: string) => listCollection<Task>(db, "tasks", organizationId);
export const listEmployees = (db: Firestore, organizationId: string) => listCollection<Employee>(db, "employees", organizationId);
export const listEvents = (db: Firestore, organizationId: string) => listCollection<CalendarEvent>(db, "events", organizationId);

export const saveProject = (db: Firestore, organizationId: string, item: Project) => upsertOrganizationDoc(db, "projects", organizationId, item);
export const saveSite = (db: Firestore, organizationId: string, item: Site) => upsertOrganizationDoc(db, "sites", organizationId, item);
export const saveTask = (db: Firestore, organizationId: string, item: Task) => upsertOrganizationDoc(db, "tasks", organizationId, item);
export const saveEmployeeRemote = (db: Firestore, organizationId: string, item: Employee) => upsertOrganizationDoc(db, "employees", organizationId, item);
export const saveEventRemote = (db: Firestore, organizationId: string, item: CalendarEvent) => upsertOrganizationDoc(db, "events", organizationId, item);

export const deleteProject = (db: Firestore, id: string) => removeOrganizationDoc(db, "projects", id);
export const deleteSite = (db: Firestore, id: string) => removeOrganizationDoc(db, "sites", id);
export const deleteTaskRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "tasks", id);
export const deleteEmployeeRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "employees", id);
export const deleteEventRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "events", id);

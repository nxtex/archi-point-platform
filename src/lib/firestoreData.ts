import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where, type DocumentData, type Firestore } from "firebase/firestore";
import type { AppSettings, CalendarEvent, DocumentEntry, Employee, LeaveRequest, OrganizationUser, Project, Site, Task } from "@/data/types";

function fromDoc<T>(snapshot: { id: string; data: () => DocumentData }): T & { id: string } {
  return { ...(snapshot.data() as T), id: snapshot.id };
}

export async function listCollection<T>(db: Firestore, collectionName: string, organizationId: string): Promise<Array<T & { id: string }>> {
  const snap = await getDocs(query(collection(db, collectionName), where("organizationId", "==", organizationId)));
  return snap.docs.map((item) => fromDoc<T>(item));
}

function queueFirestoreWrite(operation: Promise<void>, action: string) {
  // Firestore applies writes to its local persistent cache immediately. Do not await the
  // remote acknowledgement here: while offline, that promise intentionally waits for the
  // network to return and would otherwise leave React Query mutations stuck in "pending".
  void operation.catch((error) => {
    console.error(`ArchiPoint Firestore ${action} failed after local write:`, error);
  });
}

export function upsertOrganizationDoc<T extends { id: string }>(db: Firestore, collectionName: string, organizationId: string, item: T) {
  const { id, ...data } = item;
  queueFirestoreWrite(setDoc(doc(db, collectionName, id), { ...data, organizationId }, { merge: true }), `upsert ${collectionName}/${id}`);
  return item;
}

export function removeOrganizationDoc(db: Firestore, collectionName: string, id: string) {
  queueFirestoreWrite(deleteDoc(doc(db, collectionName, id)), `delete ${collectionName}/${id}`);
}

export async function listAttendances(db: Firestore, organizationId: string, uid: string, canManage: boolean): Promise<Array<Record<string, unknown> & { id: string }>> {
  const attendances = collection(db, "attendances");
  const snap = canManage
    ? await getDocs(query(attendances, where("organizationId", "==", organizationId)))
    : await getDocs(query(attendances, where("organizationId", "==", organizationId), where("userId", "==", uid)));
  return snap.docs.map((item) => fromDoc<Record<string, unknown>>(item));
}

export async function listNotifications(db: Firestore, organizationId: string, uid: string): Promise<Array<Record<string, unknown> & { id: string }>> {
  const snap = await getDocs(query(collection(db, "notifications"), where("organizationId", "==", organizationId), where("recipientUid", "==", uid)));
  return snap.docs.map((item) => fromDoc<Record<string, unknown>>(item));
}

export async function listLeaves(db: Firestore, organizationId: string, uid: string, canManage: boolean): Promise<LeaveRequest[]> {
  const leaves = collection(db, "leaveRequests");
  const snap = canManage
    ? await getDocs(query(leaves, where("organizationId", "==", organizationId)))
    : await getDocs(query(leaves, where("organizationId", "==", organizationId), where("userId", "==", uid)));
  return snap.docs.map((item) => fromDoc<LeaveRequest>(item));
}

export async function saveLeaveRemote(
  db: Firestore,
  organizationId: string,
  leave: LeaveRequest,
  actorUid: string,
): Promise<LeaveRequest> {
  const users = await getDocs(
    query(
      collection(db, "users"),
      where("organizationId", "==", organizationId),
      where("employeeId", "==", leave.employeeId),
    ),
  );
  const employeeUid = users.docs[0]?.id ?? actorUid;
  const payload = {
    ...leave,
    organizationId,
    userId: employeeUid,
    createdAt: leave.createdAt,
    updatedAt: new Date().toISOString(),
    decidedBy: leave.decidedBy ?? null,
    decidedAt: leave.decidedAt ?? null,
    decisionNote: leave.decisionNote ?? null,
  };
  queueFirestoreWrite(setDoc(doc(db, "leaveRequests", leave.id), payload, { merge: true }), `upsert leaveRequests/${leave.id}`);
  return leave;
}

export const deleteLeaveRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "leaveRequests", id);

export const listProjects = (db: Firestore, organizationId: string) => listCollection<Project>(db, "projects", organizationId);

export async function listDocuments(db: Firestore, organizationId: string): Promise<DocumentEntry[]> {
  const rows = await listCollection<Record<string, unknown>>(db, "documents", organizationId);
  return rows.map((data) => ({
    id: String(data.id),
    name: String(data.name ?? ""),
    category: String(data.category ?? "Administratif") as DocumentEntry["category"],
    linkedTo: String(data.linkedTo ?? "Général"),
    size: Number(data.size ?? 0),
    mime: String(data.mime ?? "application/octet-stream"),
    addedBy: String(data.addedBy ?? data.addedByUid ?? ""),
    addedAt: String(data.addedAt ?? ""),
    note: typeof data.note === "string" ? data.note : undefined,
  }));
}

export async function saveDocumentRemote(db: Firestore, organizationId: string, item: DocumentEntry, actorUid: string): Promise<DocumentEntry> {
  const payload = {
    organizationId,
    name: item.name,
    category: item.category,
    employeeId: null,
    projectId: null,
    storagePath: `documents/${organizationId}/${item.id}`,
    downloadUrl: null,
    size: item.size,
    mime: item.mime,
    addedByUid: actorUid,
    addedAt: item.addedAt,
    note: item.note ?? "",
    linkedTo: item.linkedTo,
  };
  await setDoc(doc(db, "documents", item.id), payload, { merge: true });
  return item;
}

export const deleteDocumentRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "documents", id);

export async function listSettings(db: Firestore, organizationId: string): Promise<AppSettings | null> {
  const snap = await getDoc(doc(db, "settings", organizationId));
  if (!snap.exists()) return null;
  return snap.data() as AppSettings;
}

export async function saveSettingsRemote(db: Firestore, organizationId: string, settings: AppSettings, actorUid: string): Promise<void> {
  await setDoc(doc(db, "settings", organizationId), { ...settings, organizationId, updatedBy: actorUid }, { merge: true });
}

export async function saveAttendanceRemote(db: Firestore, organizationId: string, record: Record<string, unknown>, actorUid: string): Promise<void> {
  const employeeId = String(record.employeeId ?? "");
  const userSnap = await getDocs(query(collection(db, "users"), where("organizationId", "==", organizationId), where("employeeId", "==", employeeId)));
  const userId = String(record.userId ?? userSnap.docs[0]?.id ?? actorUid);
  const payload = {
    organizationId,
    employeeId,
    userId,
    createdByUid: String(record.createdByUid ?? actorUid),
    date: String(record.date ?? ""),
    checkIn: record.checkIn ?? null,
    checkOut: record.checkOut ?? null,
    mode: String(record.mode ?? "site"),
    state: String(record.state ?? (record.status === "justified" ? "leave" : record.status === "absent" ? "absent" : "present")),
    siteId: record.siteId ?? null,
    siteName: String(record.siteName ?? record.site ?? ""),
    latitude: record.latitude ?? null,
    longitude: record.longitude ?? null,
    accuracy: record.accuracy ?? null,
    distanceMeters: record.distanceMeters ?? null,
    geolocationUsed: Boolean(record.geolocationUsed ?? false),
    authorization: String(record.authorization ?? "standard"),
    refusalReason: String(record.refusalReason ?? ""),
    comment: String(record.comment ?? ""),
    createdAt: record.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    updatedBy: actorUid,
  };
  await setDoc(doc(db, "attendances", String(record.id)), payload, { merge: true });
}

export async function listAuditLogs(db: Firestore, organizationId: string): Promise<Array<Record<string, unknown> & { id: string }>> {
  const snap = await getDocs(query(collection(db, "auditLogs"), where("organizationId", "==", organizationId)));
  return snap.docs.map((item) => fromDoc<Record<string, unknown>>(item));
}

export async function saveAuditLog(db: Firestore, organizationId: string, entry: Record<string, unknown>): Promise<void> {
  await setDoc(doc(collection(db, "auditLogs")), { ...entry, organizationId, actorUid: String(entry.actorUid ?? "") });
}
export async function listSites(db: Firestore, organizationId: string): Promise<Site[]> {
  const [siteSnap, employeeSnap] = await Promise.all([
    getDocs(query(collection(db, "sites"), where("organizationId", "==", organizationId))),
    getDocs(query(collection(db, "employees"), where("organizationId", "==", organizationId))),
  ]);
  const employees = new Map(employeeSnap.docs.map((item) => [item.id, item.data() as Record<string, unknown>]));
  return siteSnap.docs.map((item) => {
    const data = item.data() as Record<string, unknown>;
    const managerId = typeof data.managerId === "string" ? data.managerId : "";
    const managerData = managerId ? employees.get(managerId) : undefined;
    const manager =
      typeof data.manager === "string"
        ? data.manager
        : managerData
          ? `${String(managerData.firstName ?? "")} ${String(managerData.lastName ?? "")}`.trim()
          : "";
    return {
      id: item.id,
      ...(data as Omit<Site, "id" | "manager" | "team">),
      manager,
      team: Array.isArray(data.teamEmployeeIds) ? data.teamEmployeeIds.filter((id): id is string => typeof id === "string") : [],
    };
  });
}
export async function listTasks(db: Firestore, organizationId: string): Promise<Task[]> {
  const [taskSnap, employeeSnap, projectSnap] = await Promise.all([
    getDocs(query(collection(db, "tasks"), where("organizationId", "==", organizationId))),
    getDocs(query(collection(db, "employees"), where("organizationId", "==", organizationId))),
    getDocs(query(collection(db, "projects"), where("organizationId", "==", organizationId))),
  ]);
  const employees = new Map(
    employeeSnap.docs.map((item) => [item.id, item.data() as Record<string, unknown>]),
  );
  const projects = new Map(
    projectSnap.docs.map((item) => [item.id, item.data() as Record<string, unknown>]),
  );
  return taskSnap.docs.map((item) => {
    const data = item.data() as Task & Record<string, unknown>;
    const employee = typeof data.assigneeId === "string" ? employees.get(data.assigneeId) : undefined;
    const project = typeof data.projectId === "string" ? projects.get(data.projectId) : undefined;
    const assignee =
      typeof data.assignee === "string" && data.assignee
        ? data.assignee
        : employee
          ? `${String(employee.firstName ?? "")} ${String(employee.lastName ?? "")}`.trim()
          : "";
    const projectName =
      typeof data.project === "string" && data.project
        ? data.project
        : project
          ? String(project.name ?? "")
          : "";
    return {
      ...data,
      id: item.id,
      assignee,
      assigneePhoto: typeof data.assigneePhoto === "string" ? data.assigneePhoto : String(employee?.photo ?? ""),
      project: projectName,
      assigneeId: typeof data.assigneeId === "string" ? data.assigneeId : null,
      projectId: typeof data.projectId === "string" ? data.projectId : null,
    };
  });
}
export async function listEmployees(db: Firestore, organizationId: string): Promise<Employee[]> {
  const [employeeSnap, siteSnap] = await Promise.all([
    getDocs(query(collection(db, "employees"), where("organizationId", "==", organizationId))),
    getDocs(query(collection(db, "sites"), where("organizationId", "==", organizationId))),
  ]);
  const sites = new Map(siteSnap.docs.map((item) => [item.id, String(item.data().name ?? "")]));
  return employeeSnap.docs.map((item) => {
    const data = item.data() as Record<string, unknown>;
    const siteId = typeof data.siteId === "string" ? data.siteId : "";
    return {
      id: item.id,
      ...(data as Omit<Employee, "id" | "site">),
      site: typeof data.site === "string" ? data.site : (sites.get(siteId) ?? ""),
    };
  });
}
export const listOrganizationUsers = (db: Firestore, organizationId: string) => listCollection<OrganizationUser>(db, "users", organizationId);

/**
 * Firestore rules evaluate a query as a whole, not document-by-document. A regular
 * member must therefore issue only queries whose constraints prove visibility:
 * public events, events they created, and selected events containing their uid.
 */
export async function listEvents(db: Firestore, organizationId: string, uid: string, canManage: boolean): Promise<CalendarEvent[]> {
  const events = collection(db, "events");
  if (canManage) return listCollection<CalendarEvent>(db, "events", organizationId);

  const [publicEvents, ownEvents, selectedEvents] = await Promise.all([
    getDocs(query(events, where("organizationId", "==", organizationId), where("visibility", "==", "public"))),
    getDocs(query(events, where("organizationId", "==", organizationId), where("createdByUid", "==", uid))),
    getDocs(query(events, where("organizationId", "==", organizationId), where("visibility", "==", "selected"), where("participantIds", "array-contains", uid))),
  ]);

  const unique = new Map<string, CalendarEvent>();
  for (const snapshot of [publicEvents, ownEvents, selectedEvents]) {
    snapshot.docs.forEach((item) => unique.set(item.id, fromDoc<CalendarEvent>(item)));
  }
  return [...unique.values()];
}

export async function saveProject(db: Firestore, organizationId: string, item: Project): Promise<Project> {
  const { id, ...data } = item;
  // Await Firestore acknowledgement so the UI cannot report success for a rejected write.
  await setDoc(doc(db, "projects", id), { ...data, organizationId }, { merge: true });
  return item;
}
export async function saveSite(db: Firestore, organizationId: string, item: Site): Promise<Site> {
  const { id, manager, team, ...data } = item;
  const employeeSnap = await getDocs(query(collection(db, "employees"), where("organizationId", "==", organizationId)));
  const managerEntry = employeeSnap.docs.find((entry) => {
    const value = entry.data() as Record<string, unknown>;
    return `${String(value.firstName ?? "")} ${String(value.lastName ?? "")}`.trim() === manager.trim();
  });
  const payload = {
    ...data,
    organizationId,
    manager,
    managerId: managerEntry?.id ?? null,
    teamEmployeeIds: team,
  };
  await setDoc(doc(db, "sites", id), payload, { merge: true });
  return item;
}
export async function saveTask(
  db: Firestore,
  organizationId: string,
  item: Task,
  actorUid: string,
): Promise<Task> {
  // Do not read the task document before writing it: a new task does not exist yet,
  // and the Firestore read rule cannot authorize a getDoc() against a missing resource.
  // The form/import already carries createdByUid for existing tasks; for new tasks we use actorUid.
  const [employeeSnap, projectSnap] = await Promise.all([
    getDocs(query(collection(db, "employees"), where("organizationId", "==", organizationId))),
    getDocs(query(collection(db, "projects"), where("organizationId", "==", organizationId))),
  ]);
  const employees = employeeSnap.docs.map((entry) => ({ id: entry.id, data: entry.data() as Record<string, unknown> }));
  const projects = projectSnap.docs.map((entry) => ({ id: entry.id, data: entry.data() as Record<string, unknown> }));
  const assigneeEntry =
    item.assigneeId
      ? employees.find((entry) => entry.id === item.assigneeId)
      : employees.find((entry) => `${String(entry.data.firstName ?? "")} ${String(entry.data.lastName ?? "")}`.trim() === item.assignee.trim());
  const projectEntry =
    item.projectId
      ? projects.find((entry) => entry.id === item.projectId)
      : projects.find((entry) => String(entry.data.name ?? "") === item.project.trim());
  const payload = {
    ...item,
    organizationId,
    assigneeId: assigneeEntry?.id ?? null,
    projectId: projectEntry?.id ?? null,
    createdByUid: item.createdByUid ?? actorUid,
    updatedBy: actorUid,
  };
  await setDoc(doc(db, "tasks", item.id), payload, { merge: true });
  return { ...item, assigneeId: payload.assigneeId, projectId: payload.projectId, createdByUid: payload.createdByUid, updatedBy: payload.updatedBy };
}
export async function saveEmployeeRemote(db: Firestore, organizationId: string, item: Employee): Promise<Employee> {
  const { id, site, ...data } = item;
  let siteId: string | null = null;
  if (site.trim()) {
    const siteSnap = await getDocs(
      query(
        collection(db, "sites"),
        where("organizationId", "==", organizationId),
        where("name", "==", site.trim()),
      ),
    );
    siteId = siteSnap.docs[0]?.id ?? null;
  }
  await setDoc(doc(db, "employees", id), { ...data, site, siteId, organizationId }, { merge: true });
  return item;
}

export function saveEventRemote(db: Firestore, organizationId: string, item: CalendarEvent) {
  const { id, organizationId: _itemOrganizationId, ...data } = item;
  const event = { ...data, eventId: id, organizationId };
  queueFirestoreWrite(setDoc(doc(db, "events", id), event, { merge: true }), `upsert events/${id}`);
  return { ...item, ...event };
}

export async function deleteProject(db: Firestore, id: string): Promise<void> { await deleteDoc(doc(db, "projects", id)); }
export const deleteSite = (db: Firestore, id: string) => deleteDoc(doc(db, "sites", id));
export const deleteTaskRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "tasks", id);
export const deleteEmployeeRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "employees", id);
export const deleteEventRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "events", id);

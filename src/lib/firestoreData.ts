import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where, type DocumentData, type Firestore } from "firebase/firestore";
import { PUNCH_RADIUS_METERS } from "@/lib/geofence";
import type { AppSettings, CalendarEvent, DocumentEntry, Employee, LeaveRequest, OrganizationUser, Project, Site, Task } from "@/data/types";

function fromDoc<T>(snapshot: { id: string; data: () => DocumentData }): T & { id: string } {
  return { ...(snapshot.data() as T), id: snapshot.id };
}

export async function listCollection<T>(db: Firestore, collectionName: string, organizationId: string): Promise<Array<T & { id: string }>> {
  const snap = await getDocs(query(collection(db, collectionName), where("organizationId", "==", organizationId)));
  return snap.docs.map((item) => fromDoc<T>(item));
}

/**
 * Attend la confirmation du serveur pour que les refus (permissions, règles de validation)
 * remontent à l'interface au lieu d'être perdus dans la console.
 * Hors ligne, l'écriture est appliquée au cache local et synchronisée au retour du réseau :
 * on n'attend pas l'accusé de réception, sinon la mutation resterait bloquée « en cours ».
 */
export async function commitWrite(operation: Promise<void>, action: string): Promise<void> {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (offline) {
    void operation.catch((error) => {
      console.error(`ArchiPoint Firestore ${action} failed after local write:`, error);
    });
    return;
  }
  try {
    await operation;
  } catch (error) {
    console.error(`ArchiPoint Firestore ${action} failed:`, error);
    throw error;
  }
}

export async function upsertOrganizationDoc<T extends { id: string }>(db: Firestore, collectionName: string, organizationId: string, item: T) {
  const { id, ...data } = item;
  await commitWrite(setDoc(doc(db, collectionName, id), { ...data, organizationId }, { merge: true }), `upsert ${collectionName}/${id}`);
  return item;
}

export async function removeOrganizationDoc(db: Firestore, collectionName: string, id: string) {
  await commitWrite(deleteDoc(doc(db, collectionName, id)), `delete ${collectionName}/${id}`);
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

/**
 * Enregistre une demande de congé.
 * userId (compte propriétaire) est résolu sans interroger la collection users quand c'est possible :
 * champ déjà présent sur la demande, ou demande de l'utilisateur lui-même.
 */
export async function saveLeaveRemote(
  db: Firestore,
  organizationId: string,
  leave: LeaveRequest,
  actorUid: string,
  actorEmployeeId?: string | null,
): Promise<LeaveRequest> {
  const { id, ...data } = leave;
  const existingUserId = (leave as LeaveRequest & { userId?: unknown }).userId;
  let userId = typeof existingUserId === "string" ? existingUserId : "";
  if (!userId && actorEmployeeId && leave.employeeId === actorEmployeeId) userId = actorUid;
  if (!userId) {
    const users = await getDocs(
      query(
        collection(db, "users"),
        where("organizationId", "==", organizationId),
        where("employeeId", "==", leave.employeeId),
      ),
    );
    userId = users.docs[0]?.id ?? actorUid;
  }
  const now = new Date().toISOString();
  const payload = {
    ...data,
    organizationId,
    userId,
    createdAt: leave.createdAt || now,
    updatedAt: now,
    decidedBy: leave.decidedBy ?? null,
    decidedAt: leave.decidedAt ?? null,
    decisionNote: leave.decisionNote ?? null,
  };
  await commitWrite(setDoc(doc(db, "leaveRequests", id), payload, { merge: true }), `upsert leaveRequests/${id}`);
  return leave;
}

export const deleteLeaveRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "leaveRequests", id);

export const listProjects = (db: Firestore, organizationId: string) => listCollection<Project>(db, "projects", organizationId);

const OPEN_DOCUMENT_CATEGORIES = ["Plan", "Rapport", "Administratif"] as const;

/**
 * Direction/RH : toute l'organisation. Autres rôles : catégories ouvertes + leurs propres dépôts.
 * Les règles Firestore ne filtrent pas : chaque requête doit prouver qu'elle respecte la règle de lecture,
 * d'où des requêtes séparées (égalité simple) fusionnées ici.
 */
export async function listDocuments(db: Firestore, organizationId: string, viewer?: { uid: string; canViewAll: boolean }): Promise<DocumentEntry[]> {
  let rows: Record<string, unknown>[];
  if (!viewer || viewer.canViewAll) {
    rows = await listCollection<Record<string, unknown>>(db, "documents", organizationId);
  } else {
    const ref = collection(db, "documents");
    const snaps = await Promise.all([
      ...OPEN_DOCUMENT_CATEGORIES.map((category) => getDocs(query(ref, where("organizationId", "==", organizationId), where("category", "==", category)))),
      getDocs(query(ref, where("organizationId", "==", organizationId), where("addedByUid", "==", viewer.uid))),
    ]);
    const unique = new Map<string, Record<string, unknown>>();
    for (const snap of snaps) snap.docs.forEach((item) => unique.set(item.id, fromDoc<Record<string, unknown>>(item)));
    rows = [...unique.values()];
  }
  return rows.map((data) => ({
    id: String(data["id"]),
    name: String(data["name"] ?? ""),
    category: String(data["category"] ?? "Administratif") as DocumentEntry["category"],
    linkedTo: String(data["linkedTo"] ?? "Général"),
    size: Number(data["size"] ?? 0),
    mime: String(data["mime"] ?? "application/octet-stream"),
    addedBy: String(data["addedBy"] ?? data["addedByUid"] ?? ""),
    addedAt: String(data["addedAt"] ?? ""),
    note: typeof data["note"] === "string" && data["note"] ? data["note"] : undefined,
    storagePath: typeof data["storagePath"] === "string" && data["storagePath"] ? data["storagePath"] : undefined,
    downloadUrl: typeof data["downloadUrl"] === "string" && data["downloadUrl"] ? data["downloadUrl"] : null,
  }));
}

export async function saveDocumentRemote(db: Firestore, organizationId: string, item: DocumentEntry, actorUid: string): Promise<DocumentEntry> {
  const payload = {
    organizationId,
    name: item.name,
    category: item.category,
    employeeId: null,
    projectId: null,
    storagePath: item.storagePath ?? "",
    // Jamais de lien à jeton en base : le téléchargement passe par getDocumentUrl (règles Storage).
    downloadUrl: null,
    size: item.size,
    mime: item.mime,
    addedByUid: actorUid,
    addedBy: item.addedBy,
    addedAt: item.addedAt,
    note: item.note ?? "",
    linkedTo: item.linkedTo,
  };
  await commitWrite(setDoc(doc(db, "documents", item.id), payload, { merge: true }), `upsert documents/${item.id}`);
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
  const employeeId = String(record["employeeId"] ?? "");
  let userId = typeof record["userId"] === "string" && record["userId"] ? record["userId"] : "";
  if (!userId) {
    const userSnap = await getDocs(query(collection(db, "users"), where("organizationId", "==", organizationId), where("employeeId", "==", employeeId)));
    userId = userSnap.docs[0]?.id ?? actorUid;
  }
  const payload = {
    organizationId,
    employeeId,
    userId,
    createdByUid: String(record["createdByUid"] ?? actorUid),
    date: String(record["date"] ?? ""),
    checkIn: record["checkIn"] ?? null,
    checkOut: record["checkOut"] ?? null,
    mode: String(record["mode"] ?? "site"),
    state: String(record["state"] ?? (record["status"] === "justified" ? "leave" : record["status"] === "absent" ? "absent" : "present")),
    siteId: record["siteId"] ?? null,
    siteName: String(record["siteName"] ?? record["site"] ?? ""),
    latitude: record["latitude"] ?? null,
    longitude: record["longitude"] ?? null,
    accuracy: record["accuracy"] ?? null,
    distanceMeters: record["distanceMeters"] ?? null,
    geolocationUsed: Boolean(record["geolocationUsed"] ?? false),
    authorization: String(record["authorization"] ?? "standard"),
    refusalReason: String(record["refusalReason"] ?? ""),
    comment: String(record["comment"] ?? ""),
    createdAt: record["createdAt"] ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    updatedBy: actorUid,
  };
  await commitWrite(setDoc(doc(db, "attendances", String(record["id"])), payload, { merge: true }), `upsert attendances/${String(record["id"])}`);
}

export async function listAuditLogs(db: Firestore, organizationId: string): Promise<Array<Record<string, unknown> & { id: string }>> {
  const snap = await getDocs(query(collection(db, "auditLogs"), where("organizationId", "==", organizationId)));
  return snap.docs.map((item) => fromDoc<Record<string, unknown>>(item));
}

export async function saveAuditLog(db: Firestore, organizationId: string, entry: Record<string, unknown>): Promise<void> {
  await setDoc(doc(collection(db, "auditLogs")), { ...entry, organizationId, actorUid: String(entry["actorUid"] ?? "") });
}
export async function listSites(db: Firestore, organizationId: string): Promise<Site[]> {
  const [siteSnap, employeeSnap] = await Promise.all([
    getDocs(query(collection(db, "sites"), where("organizationId", "==", organizationId))),
    getDocs(query(collection(db, "employees"), where("organizationId", "==", organizationId))),
  ]);
  const employees = new Map(employeeSnap.docs.map((item) => [item.id, item.data() as Record<string, unknown>]));
  return siteSnap.docs.map((item) => {
    const data = item.data() as Record<string, unknown>;
    const managerId = typeof data["managerId"] === "string" ? data["managerId"] : "";
    const managerData = managerId ? employees.get(managerId) : undefined;
    const manager =
      typeof data["manager"] === "string"
        ? data["manager"]
        : managerData
          ? `${String(managerData["firstName"] ?? "")} ${String(managerData["lastName"] ?? "")}`.trim()
          : "";
    const explicitTeamIds = Array.isArray(data["teamEmployeeIds"]) ? data["teamEmployeeIds"].filter((id): id is string => typeof id === "string") : [];
    // Backward compatibility: older employee assignments were stored on employees.site.
    const siteName = String(data["name"] ?? "");
    const legacyTeamIds = employeeSnap.docs
      .filter((employeeDoc) => String((employeeDoc.data() as Record<string, unknown>)["site"] ?? "").trim().toLowerCase() === siteName.trim().toLowerCase())
      .map((employeeDoc) => employeeDoc.id);
    const team = Array.from(new Set([...explicitTeamIds, ...legacyTeamIds]));
    const teamMembers = team.map((employeeId) => {
      const employee = employees.get(employeeId);
      if (!employee) return "";
      return `${String(employee["firstName"] ?? "")} ${String(employee["lastName"] ?? "")}`.trim();
    }).filter(Boolean);
    return {
      id: item.id,
      ...(data as Omit<Site, "id" | "manager" | "team" | "teamMembers">),
      radius: PUNCH_RADIUS_METERS,
      manager,
      team,
      teamMembers,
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
          ? `${String(employee["firstName"] ?? "")} ${String(employee["lastName"] ?? "")}`.trim()
          : "";
    const projectName =
      typeof data.project === "string" && data.project
        ? data.project
        : project
          ? String(project["name"] ?? "")
          : "";
    return {
      ...data,
      id: item.id,
      assignee,
      assigneePhoto: typeof data.assigneePhoto === "string" ? data.assigneePhoto : String(employee?.["photo"] ?? ""),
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
  const sites = new Map(siteSnap.docs.map((item) => [item.id, String(item.data()["name"] ?? "")]));
  return employeeSnap.docs.map((item) => {
    const data = item.data() as Record<string, unknown>;
    const siteId = typeof data["siteId"] === "string" ? data["siteId"] : "";
    return {
      id: item.id,
      ...(data as Omit<Employee, "id" | "site">),
      site: typeof data["site"] === "string" ? data["site"] : (sites.get(siteId) ?? ""),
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

export const saveProject = (db: Firestore, organizationId: string, item: Project) => upsertOrganizationDoc(db, "projects", organizationId, item);
export async function saveSite(db: Firestore, organizationId: string, item: Site): Promise<Site> {
  const { id, manager, team, ...data } = item;
  const employeeSnap = await getDocs(query(collection(db, "employees"), where("organizationId", "==", organizationId)));
  const managerEntry = employeeSnap.docs.find((entry) => {
    const value = entry.data() as Record<string, unknown>;
    return `${String(value["firstName"] ?? "")} ${String(value["lastName"] ?? "")}`.trim() === manager.trim();
  });
  const payload = {
    ...data,
    radius: PUNCH_RADIUS_METERS,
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
      : employees.find((entry) => `${String(entry.data["firstName"] ?? "")} ${String(entry.data["lastName"] ?? "")}`.trim() === item.assignee.trim());
  const projectEntry =
    item.projectId
      ? projects.find((entry) => entry.id === item.projectId)
      : projects.find((entry) => String(entry.data["name"] ?? "") === item.project.trim());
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

export async function saveEventRemote(db: Firestore, organizationId: string, item: CalendarEvent) {
  const { id, organizationId: _itemOrganizationId, ...data } = item;
  const event = { ...data, eventId: id, organizationId };
  await commitWrite(setDoc(doc(db, "events", id), event, { merge: true }), `upsert events/${id}`);
  return { ...item, ...event };
}

export async function deleteProject(db: Firestore, id: string): Promise<void> { await deleteDoc(doc(db, "projects", id)); }
export const deleteSite = (db: Firestore, id: string) => deleteDoc(doc(db, "sites", id));
export const deleteTaskRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "tasks", id);
export const deleteEmployeeRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "employees", id);
export const deleteEventRemote = (db: Firestore, id: string) => removeOrganizationDoc(db, "events", id);

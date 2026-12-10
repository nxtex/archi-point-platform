export const ARCHIPOINT_JSON_VERSION = "1.0";

export const ARCHIPOINT_JSON_TYPES = [
  "chantier",
  "projet",
  "mission",
  "tache",
  "employe",
  "presence",
  "conge",
  "evenement",
  "document",
] as const;

export type ArchiPointJsonType = (typeof ARCHIPOINT_JSON_TYPES)[number];

export interface ArchiPointJsonItem<T = Record<string, unknown>> {
  type: ArchiPointJsonType;
  version?: string;
  data: T;
}

export interface ArchiPointJsonBatch {
  type: "archipoint_import";
  version: typeof ARCHIPOINT_JSON_VERSION;
  items: ArchiPointJsonItem[];
}

export type ArchiPointJsonPayload = ArchiPointJsonItem | ArchiPointJsonBatch;

/**
 * AI-facing import contract. Only fields represented by ArchiPoint's
 * application models are accepted; unknown fields are ignored by normalizers.
 * Mission is an alias for a Project record with mission-specific fields.
 * Document imports create metadata only; binary file contents are never embedded in JSON.
 */
export const ARCHIPOINT_JSON_FIELDS = {
  chantier: [
    "id", "name", "city", "country", "image", "manager", "team", "progress",
    "status", "priority", "lat", "lng", "radius", "startedAt", "deliveryAt",
  ],
  projet: [
    "id", "code", "mission", "lot", "location", "owner", "odsDate", "currentMission",
    "missionRate", "globalRate", "previousGlobalRate", "monthProgress", "objectiveDate",
    "objectiveMission", "objectiveMissionRate", "objectiveGlobalRate", "requiredGlobalProgress",
    "nextDeposit", "monthDone", "nextMonth", "observations", "name", "client", "budget",
    "spent", "status", "priority", "manager", "progress", "taskIds", "dueAt", "image",
  ],
  mission: [
    "id", "code", "mission", "lot", "location", "owner", "odsDate", "currentMission",
    "missionRate", "globalRate", "previousGlobalRate", "monthProgress", "objectiveDate",
    "objectiveMission", "objectiveMissionRate", "objectiveGlobalRate", "requiredGlobalProgress",
    "nextDeposit", "monthDone", "nextMonth", "observations", "name", "client", "budget",
    "spent", "status", "priority", "manager", "progress", "taskIds", "dueAt", "image",
  ],
  tache: [
    "id", "title", "column", "priority", "progress", "assigneeId", "projectId",
    "createdByUid", "updatedBy", "assignee", "assigneePhoto", "dueAt", "tags", "project",
  ],
  employe: [
    "id", "employeeNumber", "firstName", "lastName", "role", "department", "email",
    "phone", "photo", "hiredAt", "status", "site", "monthHours", "yearHours",
    "attendanceRate", "lateCount", "absenceCount", "justifiedCount", "contract",
  ],
  presence: ["id", "employeeId", "employeeName", "date", "checkIn", "checkOut", "hours", "status", "site", "comment"],
  conge: [
    "id", "employeeId", "employeeName", "department", "type", "startDate", "endDate",
    "days", "reason", "status", "createdAt", "decidedBy", "decidedAt", "decisionNote",
  ],
  evenement: [
    "id", "eventId", "createdByUid", "visibility", "participantIds", "title", "date", "kind", "detail",
  ],
  document: [
    "id", "name", "category", "linkedTo", "size", "mime", "addedBy", "addedAt", "note",
  ],
} as const;

export const ARCHIPOINT_JSON_VERSION = "1.0";

export const ARCHIPOINT_JSON_TYPES = [
  "chantier",
  "projet",
  "tache",
  "employe",
  "presence",
  "conge",
  "evenement",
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

/**
 * Contract used by the future global JSON paste/import flow.
 *
 * A single entity can be pasted directly:
 *   { "type": "chantier", "data": { ... } }
 *
 * Or several entities can be pasted in one operation:
 *   {
 *     "type": "archipoint_import",
 *     "version": "1.0",
 *     "items": [
 *       { "type": "chantier", "data": { ... } },
 *       { "type": "projet", "data": { ... } },
 *       { "type": "tache", "data": { ... } }
 *     ]
 *   }
 *
 * The import flow must preserve item order so the UI can process one item
 * at a time and expose progress such as "2 / 5 importés".
 */
export type ArchiPointJsonPayload =
  | ArchiPointJsonItem
  | ArchiPointJsonBatch;

/**
 * Fields accepted by the AI-friendly contract for the entities currently
 * supported by the import roadmap. The importer will map these fields to
 * the canonical application types during implementation.
 */
export const ARCHIPOINT_JSON_FIELDS = {
  chantier: [
    "id",
    "name",
    "city",
    "country",
    "image",
    "manager",
    "team",
    "progress",
    "status",
    "priority",
    "lat",
    "lng",
    "radius",
    "startedAt",
    "deliveryAt",
  ],
  projet: [
    "id",
    "code",
    "mission",
    "lot",
    "location",
    "owner",
    "odsDate",
    "currentMission",
    "missionRate",
    "globalRate",
    "previousGlobalRate",
    "monthProgress",
    "objectiveDate",
    "objectiveMission",
    "objectiveMissionRate",
    "objectiveGlobalRate",
    "requiredGlobalProgress",
    "nextDeposit",
    "monthDone",
    "nextMonth",
    "observations",
    "name",
    "client",
    "budget",
    "spent",
    "status",
    "priority",
    "manager",
    "progress",
    "taskIds",
    "dueAt",
    "image",
  ],
  tache: [
    "id",
    "title",
    "column",
    "priority",
    "progress",
    "assigneeId",
    "projectId",
    "createdByUid",
    "updatedBy",
    "assignee",
    "assigneePhoto",
    "dueAt",
    "tags",
    "project",
  ],
  employe: [
    "id",
    "employeeNumber",
    "firstName",
    "lastName",
    "role",
    "department",
    "email",
    "phone",
    "photo",
    "hiredAt",
    "status",
    "site",
    "monthHours",
    "yearHours",
    "attendanceRate",
    "lateCount",
    "absenceCount",
    "justifiedCount",
    "contract",
  ],
  presence: [
    "id",
    "employeeId",
    "date",
    "checkIn",
    "checkOut",
    "hours",
    "status",
    "site",
    "comment",
  ],
  conge: [
    "id",
    "employeeId",
    "employeeName",
    "department",
    "type",
    "startDate",
    "endDate",
    "days",
    "reason",
    "status",
    "createdAt",
    "decidedBy",
    "decidedAt",
    "decisionNote",
  ],
  evenement: [
    "id",
    "eventId",
    "createdByUid",
    "visibility",
    "participantIds",
    "title",
    "date",
    "kind",
    "detail",
  ],
} as const;

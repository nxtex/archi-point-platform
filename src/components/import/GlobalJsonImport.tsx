import { useEffect, useMemo, useState } from "react";
import { Check, ClipboardPaste, FileJson, Loader2, X } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/kit";
import {
  useSaveAttendance,
  useSaveDocument,
  useSaveEmployee,
  useSaveEvent,
  useSaveLeave,
  useSaveProject,
  useSaveSite,
  useSaveTask,
  useEmployees,
} from "@/data/hooks";
import { newId } from "@/data/store";
import {
  DEPARTMENTS,
  LEAVE_TYPES,
  type AttendanceRecord,
  type CalendarEvent,
  type DocumentEntry,
  type Employee,
  type LeaveRequest,
  type Project,
  type Site,
  type Task,
} from "@/data/types";
import { ARCHIPOINT_JSON_VERSION, type ArchiPointJsonItem } from "@/data/archipointJson";
import { ARCHI_IMAGES } from "@/data/demo";
import { useAuth } from "@/lib/auth";

type ImportItem = ArchiPointJsonItem<Record<string, unknown>>;
type ImportState = { items: ImportItem[]; index: number; added: number; skipped: number };

const ROUTES: Record<ImportItem["type"], string> = {
  chantier: "/chantiers",
  projet: "/projets",
  mission: "/gestion-projet",
  tache: "/taches",
  employe: "/employes",
  presence: "/presences",
  conge: "/conges",
  evenement: "/calendrier",
  document: "/documents",
};

const LABELS: Record<ImportItem["type"], string> = {
  chantier: "Chantier",
  projet: "Projet",
  mission: "Mission",
  tache: "Tâche",
  employe: "Employé",
  presence: "Présence",
  conge: "Congé",
  evenement: "Événement",
  document: "Document",
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePayload(value: unknown): ImportItem[] {
  if (!isObject(value)) throw new Error("Le contenu collé n'est pas un objet JSON.");
  if (value["type"] === "archipoint_import") {
    if (value["version"] !== ARCHIPOINT_JSON_VERSION) {
      throw new Error(`Version JSON non supportée. Attendu : "${ARCHIPOINT_JSON_VERSION}".`);
    }
    if (!Array.isArray(value["items"]) || value["items"].length === 0) {
      throw new Error("Le lot ArchiPoint ne contient aucune entrée.");
    }
    return value["items"].map((item, index) => validateItem(item, index));
  }
  return [validateItem(value, 0)];
}

function validateItem(value: unknown, index: number): ImportItem {
  if (!isObject(value)) throw new Error(`Entrée ${index + 1} invalide.`);
  if (typeof value["type"] !== "string" || !Object.prototype.hasOwnProperty.call(ROUTES, value["type"])) {
    throw new Error(`Type inconnu à l'entrée ${index + 1}.`);
  }
  if (value["version"] && value["version"] !== ARCHIPOINT_JSON_VERSION) {
    throw new Error(`Version non supportée à l'entrée ${index + 1}.`);
  }
  if (!isObject(value["data"])) {
    throw new Error(`Les données de l'entrée ${index + 1} sont absentes ou invalides.`);
  }
  return {
    type: value["type"] as ImportItem["type"],
    version: String(value["version"] ?? ARCHIPOINT_JSON_VERSION),
    data: value["data"],
  };
}

function stringValue(data: Record<string, unknown>, key: string, fallback = ""): string {
  return typeof data[key] === "string" ? data[key] as string : fallback;
}
function numberValue(data: Record<string, unknown>, key: string, fallback = 0): number {
  return typeof data[key] === "number" && Number.isFinite(data[key]) ? data[key] as number : fallback;
}
function stringArray(data: Record<string, unknown>, key: string): string[] {
  return Array.isArray(data[key]) ? (data[key] as unknown[]).filter((value): value is string => typeof value === "string") : [];
}
function enumValue<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? value as T : fallback;
}

function normalizeSite(data: Record<string, unknown>): Site {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: stringValue(data, "id") || newId("site"),
    name: stringValue(data, "name"),
    city: stringValue(data, "city"),
    country: stringValue(data, "country", "Algérie"),
    image: stringValue(data, "image", ARCHI_IMAGES.siteWork),
    manager: stringValue(data, "manager"),
    team: stringArray(data, "team"),
    progress: Math.min(100, Math.max(0, numberValue(data, "progress"))),
    status: enumValue(stringValue(data, "status"), ["study", "active", "paused", "delivered"] as const, "study"),
    priority: enumValue(stringValue(data, "priority"), ["basse", "normale", "haute", "critique"] as const, "normale"),
    lat: numberValue(data, "lat", 36.7538),
    lng: numberValue(data, "lng", 3.0588),
    radius: Math.max(20, numberValue(data, "radius", 200)),
    startedAt: stringValue(data, "startedAt", today),
    deliveryAt: stringValue(data, "deliveryAt", today),
  };
}

function normalizeProject(data: Record<string, unknown>): Project {
  const today = new Date().toISOString().slice(0, 10);
  const globalRateInput = numberValue(data, "globalRate", numberValue(data, "progress") / 100);
  const globalRate = Math.min(1, Math.max(0, globalRateInput > 1 ? globalRateInput / 100 : globalRateInput));
  const missionRateInput = numberValue(data, "missionRate");
  return {
    id: stringValue(data, "id") || newId("prj"),
    code: numberValue(data, "code"),
    mission: stringValue(data, "mission") === "B" ? "B" : "A",
    lot: stringValue(data, "lot"),
    location: stringValue(data, "location"),
    owner: stringValue(data, "owner"),
    odsDate: stringValue(data, "odsDate", today),
    currentMission: stringValue(data, "currentMission"),
    missionRate: Math.min(1, Math.max(0, missionRateInput > 1 ? missionRateInput / 100 : missionRateInput)),
    globalRate,
    previousGlobalRate: numberValue(data, "previousGlobalRate"),
    monthProgress: numberValue(data, "monthProgress"),
    objectiveDate: stringValue(data, "objectiveDate", today),
    objectiveMission: stringValue(data, "objectiveMission"),
    objectiveMissionRate: numberValue(data, "objectiveMissionRate"),
    objectiveGlobalRate: numberValue(data, "objectiveGlobalRate"),
    requiredGlobalProgress: numberValue(data, "requiredGlobalProgress"),
    nextDeposit: stringValue(data, "nextDeposit"),
    monthDone: numberValue(data, "monthDone"),
    nextMonth: numberValue(data, "nextMonth"),
    observations: stringValue(data, "observations"),
    name: stringValue(data, "name"),
    client: stringValue(data, "client", stringValue(data, "owner")),
    budget: Math.max(0, numberValue(data, "budget")),
    spent: Math.max(0, numberValue(data, "spent")),
    status: enumValue(stringValue(data, "status"), ["cadrage", "conception", "exécution", "livré"] as const, "cadrage"),
    priority: enumValue(stringValue(data, "priority"), ["basse", "normale", "haute", "critique"] as const, "normale"),
    manager: stringValue(data, "manager"),
    progress: Math.round(globalRate * 100),
    taskIds: stringArray(data, "taskIds"),
    dueAt: stringValue(data, "dueAt", today),
    image: stringValue(data, "image", ARCHI_IMAGES.plans),
  };
}

function normalizeTask(data: Record<string, unknown>, uid: string): Task {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: stringValue(data, "id") || newId("task"),
    title: stringValue(data, "title"),
    column: enumValue(stringValue(data, "column"), ["todo", "doing", "review", "done"] as const, "todo"),
    priority: enumValue(stringValue(data, "priority"), ["basse", "normale", "haute", "critique"] as const, "normale"),
    progress: Math.min(100, Math.max(0, numberValue(data, "progress"))),
    assigneeId: typeof data["assigneeId"] === "string" ? data["assigneeId"] : null,
    projectId: typeof data["projectId"] === "string" ? data["projectId"] : null,
    createdByUid: uid,
    updatedBy: uid,
    assignee: stringValue(data, "assignee"),
    assigneePhoto: stringValue(data, "assigneePhoto"),
    dueAt: stringValue(data, "dueAt", today),
    tags: stringArray(data, "tags"),
    project: stringValue(data, "project"),
  };
}

function normalizeEmployee(data: Record<string, unknown>): Employee {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: stringValue(data, "id") || newId("emp"),
    employeeNumber: stringValue(data, "employeeNumber", newId("mat")),
    firstName: stringValue(data, "firstName"),
    lastName: stringValue(data, "lastName"),
    role: stringValue(data, "role", "Collaborateur"),
    department: enumValue(stringValue(data, "department"), DEPARTMENTS, "Technique"),
    email: stringValue(data, "email"),
    phone: stringValue(data, "phone"),
    photo: stringValue(data, "photo"),
    hiredAt: stringValue(data, "hiredAt", today),
    status: enumValue(stringValue(data, "status"), ["active", "leave", "inactive"] as const, "active"),
    site: stringValue(data, "site"),
    monthHours: numberValue(data, "monthHours"),
    yearHours: numberValue(data, "yearHours"),
    attendanceRate: 0,
    lateCount: 0,
    absenceCount: 0,
    justifiedCount: 0,
    contract: enumValue(stringValue(data, "contract"), ["CDI", "CDD", "Freelance"] as const, "CDI"),
  };
}

function resolveEmployee(data: Record<string, unknown>, employees: Employee[] | undefined): Employee {
  const rows = employees ?? [];
  const supplied = stringValue(data, "employeeId");
  const byId = rows.find((employee) => employee.id === supplied);
  if (byId) return byId;
  const name = stringValue(data, "employeeName", supplied).trim().toLocaleLowerCase("fr");
  const matches = rows.filter((employee) => `${employee.firstName} ${employee.lastName}`.trim().toLocaleLowerCase("fr") === name);
  if (matches.length === 1) return matches[0]!;
  if (matches.length > 1) throw new Error(`Plusieurs employés correspondent à « ${name} ». Utilise leur identifiant exact.`);
  throw new Error(`Employé « ${supplied || name || "non renseigné"} » introuvable. Vérifie qu'il existe dans ArchiPoint ou ajoute sa fiche avant ce pointage/congé.`);
}

function normalizeAttendance(data: Record<string, unknown>): AttendanceRecord {
  const checkIn = typeof data["checkIn"] === "string" ? data["checkIn"] : null;
  const checkOut = typeof data["checkOut"] === "string" ? data["checkOut"] : null;
  const employeeId = stringValue(data, "employeeId");
  const date = stringValue(data, "date");
  const rawStatus = stringValue(data, "status", "present");
  return {
    id: stringValue(data, "id") || `${employeeId}_${date}`,
    employeeId,
    date,
    checkIn,
    checkOut,
    hours: numberValue(data, "hours"),
    status: enumValue(rawStatus, ["present", "absent", "late", "justified"] as const, "present"),
    site: stringValue(data, "site"),
    comment: stringValue(data, "comment"),
  };
}

function normalizeLeave(data: Record<string, unknown>): LeaveRequest {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: stringValue(data, "id") || newId("leave"),
    employeeId: stringValue(data, "employeeId"),
    employeeName: stringValue(data, "employeeName"),
    department: enumValue(stringValue(data, "department"), DEPARTMENTS, "Technique"),
    type: enumValue(stringValue(data, "type"), LEAVE_TYPES, "Congé annuel"),
    startDate: stringValue(data, "startDate", today),
    endDate: stringValue(data, "endDate", today),
    days: Math.max(0, numberValue(data, "days", 1)),
    reason: stringValue(data, "reason"),
    status: enumValue(stringValue(data, "status"), ["en attente", "approuvé", "refusé", "annulé"] as const, "en attente"),
    createdAt: stringValue(data, "createdAt", new Date().toISOString()),
    decidedBy: stringValue(data, "decidedBy") || undefined,
    decidedAt: stringValue(data, "decidedAt") || undefined,
    decisionNote: stringValue(data, "decisionNote") || undefined,
  };
}

function normalizeEvent(data: Record<string, unknown>, uid: string): CalendarEvent {
  const id = stringValue(data, "id") || newId("event");
  return {
    id,
    eventId: stringValue(data, "eventId", id),
    createdByUid: uid,
    visibility: enumValue(stringValue(data, "visibility"), ["public", "private", "selected"] as const, "public"),
    participantIds: stringArray(data, "participantIds"),
    title: stringValue(data, "title"),
    date: stringValue(data, "date"),
    kind: enumValue(stringValue(data, "kind"), ["pointage", "congé", "échéance", "réunion"] as const, "réunion"),
    detail: stringValue(data, "detail"),
  };
}

function normalizeDocument(data: Record<string, unknown>, userName: string): DocumentEntry {
  return {
    id: stringValue(data, "id") || newId("doc"),
    name: stringValue(data, "name"),
    category: enumValue(stringValue(data, "category"), ["Contrat", "Justificatif", "Plan", "Rapport", "Administratif"] as const, "Administratif"),
    linkedTo: stringValue(data, "linkedTo"),
    size: Math.max(0, numberValue(data, "size")),
    mime: stringValue(data, "mime", "application/octet-stream"),
    addedBy: stringValue(data, "addedBy", userName),
    addedAt: stringValue(data, "addedAt", new Date().toISOString()),
    note: stringValue(data, "note"),
  };
}

function preview(item: ImportItem): string {
  const data = item.data;
  if (item.type === "chantier" || item.type === "projet" || item.type === "mission" || item.type === "document") return stringValue(data, "name") || `${LABELS[item.type]} sans nom`;
  if (item.type === "tache" || item.type === "evenement") return stringValue(data, item.type === "tache" ? "title" : "title") || `${LABELS[item.type]} sans intitulé`;
  if (item.type === "employe") return `${stringValue(data, "firstName")} ${stringValue(data, "lastName")}`.trim() || "Employé sans nom";
  if (item.type === "presence" || item.type === "conge") return `${stringValue(data, "employeeName", stringValue(data, "employeeId"))} · ${stringValue(data, "date", stringValue(data, "startDate"))}`;
  return "Import ArchiPoint";
}

export function GlobalJsonImport() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: employees } = useEmployees();
  const saveSite = useSaveSite();
  const saveProject = useSaveProject();
  const saveTask = useSaveTask();
  const saveEmployee = useSaveEmployee();
  const saveAttendance = useSaveAttendance();
  const saveLeave = useSaveLeave();
  const saveEvent = useSaveEvent();
  const saveDocument = useSaveDocument();
  const [state, setState] = useState<ImportState | null>(null);
  const [busy, setBusy] = useState(false);

  const current = state?.items[state.index];
  const total = state?.items.length ?? 0;
  const progress = total ? (state!.index / total) * 100 : 0;

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (!event.clipboardData) return;
      const text = event.clipboardData.getData("text/plain").trim();
      if (!text.startsWith("{")) return;
      let parsed: unknown;
      try { parsed = JSON.parse(text); } catch { return; }
      if (!isObject(parsed) || (parsed["type"] !== "archipoint_import" && !(typeof parsed["type"] === "string" && Object.prototype.hasOwnProperty.call(ROUTES, parsed["type"])))) return;
      event.preventDefault();
      try {
        const items = parsePayload(parsed);
        setState({ items, index: 0, added: 0, skipped: 0 });
      } catch (error) {
        toast.error("JSON ArchiPoint invalide", { description: error instanceof Error ? error.message : "Format non reconnu." });
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  useEffect(() => {
    if (!current) return;
    void navigate({ to: ROUTES[current.type] as never });
  }, [current, navigate]);

  const fields = useMemo(() => {
    if (!current) return [];
    return Object.entries(current.data).map(([key, value]) => ({
      key,
      value: Array.isArray(value) ? value.join(", ") : value !== null && typeof value === "object" ? JSON.stringify(value) : value == null ? "" : String(value),
      kind: Array.isArray(value) ? "array" : typeof value,
    }));
  }, [current]);

  function updateCurrentField(key: string, rawValue: string, kind: string) {
    setState((previous) => {
      if (!previous) return previous;
      const item = previous.items[previous.index];
      if (!item) return previous;
      let value: unknown = rawValue;
      if (kind === "number") value = rawValue.trim() === "" ? 0 : Number(rawValue);
      if (kind === "array") value = rawValue.split(",").map((part) => part.trim()).filter(Boolean);
      if (kind === "object") { try { value = rawValue.trim() ? JSON.parse(rawValue) : {}; } catch { value = rawValue; } }
      const items = [...previous.items];
      items[previous.index] = { ...item, data: { ...item.data, [key]: value } };
      return { ...previous, items };
    });
  }

  function skipCurrent() {
    if (!state || busy) return;
    const nextIndex = state.index + 1;
    const skipped = state.skipped + 1;
    if (nextIndex >= total) {
      setState(null);
      toast.success("Import terminé", { description: state.added + " ajouté(s), " + skipped + " ignoré(s)." });
    } else setState({ ...state, index: nextIndex, skipped });
  }

  if (!current || !state) return null;

  async function addCurrent() {
    if (!current || !user) return;
    setBusy(true);
    try {
      if (current.type === "chantier") {
        const item = normalizeSite(current.data);
        if (!item.name.trim()) throw new Error("Le nom du chantier est obligatoire.");
        await saveSite.mutateAsync({ next: item, previous: null, user: user.name });
      } else if (current.type === "projet" || current.type === "mission") {
        const item = normalizeProject(current.data);
        if (!item.name.trim()) throw new Error("L'intitulé du projet ou de la mission est obligatoire.");
        if (!item.location.trim()) throw new Error("La localisation est obligatoire.");
        if (!item.owner.trim()) throw new Error("Le maître d'ouvrage est obligatoire.");
        if (!item.manager.trim()) throw new Error("Le chef de projet est obligatoire.");
        await saveProject.mutateAsync({ next: item, previous: null, user: user.name });
      } else if (current.type === "tache") {
        const item = normalizeTask(current.data, user.uid);
        if (!item.title.trim()) throw new Error("L'intitulé de la tâche est obligatoire.");
        await saveTask.mutateAsync({ next: item, previous: null, user: user.name });
      } else if (current.type === "employe") {
        const item = normalizeEmployee(current.data);
        if (!item.firstName.trim() || !item.lastName.trim()) throw new Error("Le prénom et le nom de l'employé sont obligatoires.");
        if (!item.email.trim()) throw new Error("L'adresse e-mail de l'employé est obligatoire.");
        await saveEmployee.mutateAsync({ next: item, previous: null, user: user.name });
      } else if (current.type === "presence") {
        const employee = resolveEmployee(current.data, employees);
        const item = normalizeAttendance({ ...current.data, employeeId: employee.id });
        if (!item.date.trim()) throw new Error("La date du pointage est obligatoire.");
        await saveAttendance.mutateAsync({ next: item, previous: null, user: user.name, label: `${employee.firstName} ${employee.lastName}` });
      } else if (current.type === "conge") {
        const employee = resolveEmployee(current.data, employees);
        const item = normalizeLeave({
          ...current.data,
          employeeId: employee.id,
          employeeName: stringValue(current.data, "employeeName", `${employee.firstName} ${employee.lastName}`),
          department: stringValue(current.data, "department", employee.department),
        });
        if (item.endDate < item.startDate) throw new Error("La date de fin précède la date de début.");
        await saveLeave.mutateAsync({ next: item, previous: null, user: user.name });
      } else if (current.type === "evenement") {
        const item = normalizeEvent(current.data, user.uid);
        if (!item.title.trim() || !item.date.trim()) throw new Error("Le titre et la date de l'événement sont obligatoires.");
        await saveEvent.mutateAsync({ next: item, previous: null, user: user.name });
      } else if (current.type === "document") {
        const item = normalizeDocument(current.data, user.name);
        if (!item.name.trim()) throw new Error("Le nom du document est obligatoire.");
        if (item.storagePath) throw new Error("Un JSON ne peut pas importer le fichier binaire. Importez d'abord le fichier, puis rattachez ses métadonnées.");
        await saveDocument.mutateAsync({ next: item, previous: null, user: user.name });
      }

      const nextIndex = state.index + 1;
      if (nextIndex >= total) {
        setState(null);
        toast.success("Import terminé", { description: state.added + 1 + " ajouté(s), " + state.skipped + " ignoré(s)." });
      } else {
        setState({ ...state, index: nextIndex, added: state.added + 1 });
      }
    } catch (error) {
      toast.error("Ajout impossible", { description: error instanceof Error ? error.message : "Erreur inconnue." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] pointer-events-none bg-black/35 backdrop-blur-sm">
      <div className="absolute inset-0 flex items-center justify-center overflow-y-auto p-3 sm:p-6">
        <div className="pointer-events-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl sm:max-h-[calc(100dvh-3rem)]">
          <div className="flex items-start gap-4 border-b border-border px-5 py-5 sm:px-7 sm:py-6">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><FileJson className="size-5" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Import JSON ArchiPoint</p>
              <h2 className="mt-1 text-lg font-semibold">{LABELS[current.type]} · {preview(current)}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Élément {state.index + 1} sur {total} · modifiable avant enregistrement</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setState(null)} aria-label="Fermer"><X className="size-4" /></Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
            <div className="mb-5 rounded-xl bg-muted/50 px-4 py-3 text-sm leading-relaxed text-muted-foreground">Modifie les informations directement ici. Rien ne sera enregistré avant ton clic sur « Ajouter ».</div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              {fields.map(({ key, value, kind }) => (
                <label key={key} className="grid min-w-0 gap-2">
                  <span className="text-sm font-semibold text-foreground">{key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}</span>
                  <input value={value} type={kind === "number" ? "number" : "text"} step={kind === "number" ? "any" : undefined} onChange={(event) => updateCurrentField(key, event.target.value, kind)} className="h-11 w-full rounded-xl border border-border bg-background px-3.5 text-base text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15" />
                  {kind === "array" && <span className="text-xs text-muted-foreground">Sépare les valeurs par des virgules.</span>}
                </label>
              ))}
            </div>
          </div>
          {current.type === "document" && <p className="mx-5 mb-4 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm text-muted-foreground sm:mx-7">Le JSON crée uniquement la fiche et les métadonnées du document. Le fichier lui-même doit être téléversé séparément.</p>}
          <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-7">
            <Button onClick={addCurrent} disabled={busy} className="min-h-12 px-5 text-sm">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              Ajouter {LABELS[current.type].toLowerCase()}
            </Button>
            <Button variant="outline" onClick={skipCurrent} disabled={busy} className="min-h-12 px-5">Skip / Ignorer</Button>
            <Button variant="ghost" onClick={() => setState(null)} disabled={busy} className="min-h-12 px-4">Annuler tout</Button>
          </div>
          <div className="border-t border-border bg-muted/20 px-5 py-4 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-medium">{state.index} traité(s) / {total}</span>
              <span className="text-muted-foreground">{state.added} ajouté(s) · {state.skipped} ignoré(s) · {Math.max(total - state.index, 0)} restant(s)</span>
            </div>
            <Progress value={progress} className="mt-3 h-2.5" />
            <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><ClipboardPaste className="size-3.5" />Collez un autre JSON à tout moment pour lancer un nouvel import.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

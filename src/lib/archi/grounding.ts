/**
 * Couche d'ancrage (Data Grounding Layer).
 *
 * Tout bloc visuel proposé par le modèle est adapté au contrat puis vérifié :
 * chaque libellé, date et nombre doit être traçable aux données ArchiPoint
 * (valeur enregistrée ou agrégat calculable). Un bloc non vérifiable est écarté
 * et signalé, jamais affiché comme s'il était réel.
 */
import { parseBlock, type BlockInput } from "./contract.ts";
import {
  ATTENDANCE_STATUS_LABEL, EMPLOYEE_STATUS_LABEL, PRIORITY_LABEL, PROJECT_STATUS_LABEL, SITE_STATUS_LABEL, TASK_STATUS_LABEL,
  normalize, parseDate, toIsoDay, type Snapshot,
} from "./snapshot.ts";

/* ───────────────────────────── valeurs connues ───────────────────────────── */

export interface KnownValues {
  strings: Set<string>;
  numbers: Set<string>;
  days: Set<string>;
  ids: { projects: Set<string>; employees: Set<string>; sites: Set<string> };
}

/** Libellés d'interface que le modèle peut légitimement employer à la place des valeurs brutes. */
const VOCABULARY = [
  ...Object.values(TASK_STATUS_LABEL), ...Object.values(PRIORITY_LABEL), ...Object.values(SITE_STATUS_LABEL),
  ...Object.values(PROJECT_STATUS_LABEL), ...Object.values(EMPLOYEE_STATUS_LABEL), ...Object.values(ATTENDANCE_STATUS_LABEL),
  "Non renseigné", "Non renseignée", "Sans responsable", "Non assignée", "Non assigné", "Non affecté", "Projet non renseigné", "—", "-",
  "Total", "Budget", "Dépensé", "Solde", "Restant", "Terminées", "Terminé", "À faire", "En cours",
];

function round(value: number, decimals: number): string {
  const factor = 10 ** decimals;
  return String(Math.round(value * factor) / factor);
}

function addNumber(set: Set<string>, value: number): void {
  if (!Number.isFinite(value)) return;
  set.add(round(value, 0)); set.add(round(value, 1)); set.add(round(value, 2));
}

export function numberIsKnown(value: number, known: KnownValues): boolean {
  if (!Number.isFinite(value)) return false;
  if (value === 0 || value === 1 || value === 100) return true;
  const decimals = (String(value).split(".")[1] ?? "").length;
  return known.numbers.has(round(value, Math.min(2, decimals)));
}

export function buildKnownValues(snapshot: Snapshot): KnownValues {
  const strings = new Set<string>(VOCABULARY.map(normalize));
  const numbers = new Set<string>();
  const days = new Set<string>();
  const collections: Array<Array<Record<string, unknown>>> = [
    snapshot.sites as unknown as Array<Record<string, unknown>>, snapshot.projects as unknown as Array<Record<string, unknown>>,
    snapshot.tasks as unknown as Array<Record<string, unknown>>, snapshot.events as unknown as Array<Record<string, unknown>>,
    snapshot.employees as unknown as Array<Record<string, unknown>>, snapshot.attendances,
  ];
  const addString = (value: string) => {
    const text = value.trim();
    if (!text || text.length > 300) return;
    strings.add(normalize(text));
    const day = parseDate(text);
    if (day) days.add(toIsoDay(new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate())));
  };

  for (const collection of collections) {
    addNumber(numbers, collection.length);
    for (let i = 0; i <= collection.length; i++) addNumber(numbers, i);
    const numericFields = new Map<string, number[]>();
    const enumCounts = new Map<string, number>();
    for (const item of collection) {
      for (const [key, value] of Object.entries(item)) {
        if (typeof value === "string") addString(value);
        else if (typeof value === "number" && Number.isFinite(value)) {
          addNumber(numbers, value);
          numericFields.set(key, [...(numericFields.get(key) ?? []), value]);
        } else if (Array.isArray(value)) {
          for (const entry of value) if (typeof entry === "string") addString(entry);
        }
        if (typeof value === "string" && value.length <= 40) enumCounts.set(key + "\u0000" + value, (enumCounts.get(key + "\u0000" + value) ?? 0) + 1);
      }
    }
    for (const count of enumCounts.values()) { addNumber(numbers, count); addNumber(numbers, collection.length - count); }
    const sums = new Map<string, number>();
    for (const [key, values] of numericFields) {
      const sum = values.reduce((a, b) => a + b, 0);
      sums.set(key, sum);
      addNumber(numbers, sum);
      addNumber(numbers, sum / values.length);
      addNumber(numbers, Math.max(...values)); addNumber(numbers, Math.min(...values));
    }
    const keys = [...sums.keys()];
    for (const a of keys) for (const b of keys) {
      if (a === b) continue;
      const sumA = sums.get(a) ?? 0; const sumB = sums.get(b) ?? 0;
      addNumber(numbers, sumA - sumB);
      if (sumB !== 0) addNumber(numbers, (sumA / sumB) * 100);
      for (const item of collection.slice(0, 300)) {
        const x = item[a]; const y = item[b];
        if (typeof x === "number" && typeof y === "number") {
          addNumber(numbers, x - y);
          if (y !== 0) addNumber(numbers, (x / y) * 100);
        }
      }
    }
  }
  return {
    strings, numbers, days,
    ids: {
      projects: new Set(snapshot.projects.map((project) => project.id)),
      employees: new Set(snapshot.employees.map((employee) => employee.id)),
      sites: new Set(snapshot.sites.map((site) => site.id)),
    },
  };
}

/* ───────────────────────────── extraction de nombres ───────────────────────────── */

const NUMBER_PATTERN = /\d{1,3}(?:[\s\u202f\u00a0]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;

export function numbersIn(text: string): number[] {
  return (text.match(NUMBER_PATTERN) ?? []).map((token) => Number(token.replace(/[\s\u202f\u00a0]/g, "").replace(",", "."))).filter(Number.isFinite);
}

function cellNumbers(value: unknown): number[] {
  if (typeof value === "number") return [value];
  if (typeof value === "string") return numbersIn(value);
  return [];
}

function stringIsKnown(value: string, known: KnownValues): boolean {
  const text = normalize(value);
  if (!text) return true;
  if (known.strings.has(text)) return true;
  // « Ville, Pays », « Nom · Code » : chaque morceau doit être connu.
  const parts = text.split(/\s*(?:,|·|\/|—| - )\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => known.strings.has(part));
}

/* ───────────────────────────── adaptation du format historique ───────────────────────────── */

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => !!value && typeof value === "object" && !Array.isArray(value);
const str = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);
const num = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

function cellOf(value: unknown): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

const TONE_MAP: Record<string, "red" | "blue" | "green" | "amber" | "neutral"> = {
  red: "red", rouge: "red", danger: "red", blue: "blue", bleu: "blue", green: "green", vert: "green", success: "green",
  amber: "amber", orange: "amber", warning: "amber", warn: "amber",
};

function columnKind(type: unknown): "text" | "status" | "priority" | "date" | "progress" | "number" {
  const value = String(type ?? "").toLowerCase();
  if (value === "status" || value === "statut") return "status";
  if (value === "priority" || value === "priorite" || value === "priorité") return "priority";
  if (value === "date") return "date";
  if (value === "progress" || value === "percent") return "progress";
  if (value === "number" || value === "numeric") return "number";
  return "text";
}

function stepStatus(value: unknown): "done" | "active" | "upcoming" | "late" | "unknown" {
  const text = normalize(value);
  if (/(done|termine|fini|complete)/.test(text)) return "done";
  if (/(late|retard|depasse)/.test(text)) return "late";
  if (/(active|en cours|doing)/.test(text)) return "active";
  if (/(upcoming|a venir|todo|a faire|prevu)/.test(text)) return "upcoming";
  return "unknown";
}

/** Convertit la visualisation libre du modèle en blocs typés (non vérifiés). */
export function adaptLegacyVisualization(input: unknown): BlockInput[] {
  if (!isRec(input)) return [];
  const type = String(input["type"] ?? "");
  const title = str(input["title"]);
  const description = str(input["description"]);
  const common = { ...(title ? { title } : {}), ...(description ? { description } : {}) };
  const id = "ai-" + (type || "viz");

  if (["bar", "line", "area", "pie", "donut"].includes(type)) {
    const data = Array.isArray(input["data"]) ? input["data"].filter(isRec).map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, cellOf(value)]))) : [];
    const valueKey = str(input["valueKey"]) ?? "value";
    const series = Array.isArray(input["series"]) && input["series"].length
      ? input["series"].filter(isRec).map((serie) => ({ key: String(serie["key"] ?? valueKey), label: str(serie["label"]) ?? String(serie["key"] ?? valueKey) }))
      : [{ key: valueKey, label: valueKey === "value" ? "Valeur" : valueKey }];
    return data.length ? [{ id, type: "chart", source: "ai", kind: type as "bar", xKey: str(input["xKey"]) ?? "name", series, data, ...common }] : [];
  }
  if (type === "kpi" || type === "metrics") {
    const raw = Array.isArray(input["cards"]) ? input["cards"] : Array.isArray(input["metrics"]) ? input["metrics"] : [];
    const items = raw.filter(isRec).map((card) => ({
      label: String(card["label"] ?? ""), value: typeof card["value"] === "number" ? card["value"] : String(card["value"] ?? "—"),
      ...(str(card["detail"]) ? { detail: str(card["detail"]) as string } : {}), tone: TONE_MAP[String(card["tone"] ?? "").toLowerCase()] ?? "neutral",
    })).filter((item) => item.label);
    return items.length ? [{ id, type: "kpi", source: "ai", items: items.slice(0, 8), ...common }] : [];
  }
  if (type === "gauge") {
    const value = num(input["value"]); const max = num(input["max"]) ?? 100;
    if (value === undefined || max <= 0) return [];
    return [{ id, type: "kpi", source: "ai", items: [{ label: str(input["label"]) ?? title ?? "Avancement", value: value + " / " + max, tone: "blue", progress: Math.max(0, Math.min(100, (value / max) * 100)) }], ...common }];
  }
  if (type === "projects") {
    const entities = (Array.isArray(input["projects"]) ? input["projects"] : []).filter(isRec).map((project, index) => ({
      id: "ai-project-" + index, kind: "project" as const, name: String(project["name"] ?? ""), status: str(project["status"]) ?? "—", tone: "neutral" as const,
      ...(str(project["code"]) || num(project["code"]) !== undefined ? { code: String(project["code"]) } : {}),
      ...(num(project["progress"]) !== undefined ? { progress: Math.max(0, Math.min(100, num(project["progress"]) as number)) } : {}),
      ...(str(project["manager"]) ? { manager: str(project["manager"]) as string } : {}), ...(str(project["location"]) ? { location: str(project["location"]) as string } : {}),
      ...(str(project["dueAt"]) ? { dueAt: str(project["dueAt"]) as string } : {}),
      ...(num(project["budget"]) !== undefined ? { budget: num(project["budget"]) as number } : {}), ...(num(project["spent"]) !== undefined ? { spent: num(project["spent"]) as number } : {}),
      alerts: [] as string[],
    })).filter((entity) => entity.name);
    return entities.length ? [{ id, type: "entities", source: "ai", entities: entities.slice(0, 24), ...common }] : [];
  }
  if (type === "interactiveTable" || type === "table") {
    const rows = (Array.isArray(input["rows"]) ? input["rows"] : Array.isArray(input["data"]) ? input["data"] : []).filter(isRec);
    const rawColumns = Array.isArray(input["columns"]) && input["columns"].length ? input["columns"] : Object.keys(rows[0] ?? {});
    const columns = rawColumns.slice(0, 10).map((column) => typeof column === "string"
      ? { key: column, label: column, kind: "text" as const }
      : { key: String((column as Rec)["key"] ?? ""), label: String((column as Rec)["label"] ?? (column as Rec)["key"] ?? ""), kind: columnKind((column as Rec)["type"]) }).filter((column) => column.key);
    if (!rows.length || !columns.length) return [];
    return [{ id, type: "table", source: "ai", columns, rows: rows.slice(0, 500).map((row) => Object.fromEntries(columns.map((column) => [column.key, cellOf(row[column.key])]))), pageSize: Math.max(3, Math.min(20, num(input["pageSize"]) ?? 8)), filters: [], ...common }];
  }
  if (type === "flow" || type === "timeline" || type === "org") {
    const items = (Array.isArray(input["steps"]) ? input["steps"] : []).filter(isRec).map((step, index) => ({
      id: "ai-step-" + index, title: String(step["title"] ?? ""), ...(str(step["detail"]) ? { detail: str(step["detail"]) as string } : {}), status: stepStatus(step["status"]),
    })).filter((item) => item.title);
    return items.length ? [{ id, type: "timeline", source: "ai", orientation: "vertical", items: items.slice(0, 40), ...common }] : [];
  }
  if (type === "form") {
    const fields = Array.isArray(input["fields"]) ? input["fields"].filter(isRec) : [];
    if (!fields.length) return [];
    return [{
      id, type: "form", source: "static", fields: fields as never,
      ...(str(input["submitLabel"]) ? { submitLabel: str(input["submitLabel"]) as string } : {}), ...(str(input["note"]) ? { note: str(input["note"]) as string } : {}),
      ...(isRec(input["preview"]) ? { preview: input["preview"] as never } : {}), ...common,
    }];
  }
  return [];
}

/* ───────────────────────────── vérification ───────────────────────────── */

export interface Rejection { id: string; reason: string }
export interface VerificationResult { kept: BlockInput[]; rejected: Rejection[] }

function verifyBlock(block: BlockInput, known: KnownValues): string | null {
  switch (block.type) {
    case "form": {
      for (const field of block.fields) {
        const source = field.name === "projectId" ? known.ids.projects : field.name === "assigneeId" ? known.ids.employees : field.name === "siteId" ? known.ids.sites : null;
        if (!source) continue;
        for (const option of field.options ?? []) if (!source.has(option.value)) return "option « " + option.label + " » absente des données (" + field.name + ")";
      }
      return null;
    }
    case "kpi": {
      for (const item of block.items) {
        const values = cellNumbers(item.value).concat(item.detail ? numbersIn(item.detail) : []);
        if (typeof item.value === "string" && !values.length && !stringIsKnown(item.value, known)) return "valeur « " + item.value + " » non traçable";
        for (const value of values) if (!numberIsKnown(value, known)) return "nombre " + value + " non traçable (" + item.label + ")";
      }
      return null;
    }
    case "chart": {
      for (const row of block.data) {
        const x = row[block.xKey];
        if (typeof x === "string" && !stringIsKnown(x, known)) return "libellé « " + x + " » non traçable";
        if (typeof x === "number" && !numberIsKnown(x, known)) return "abscisse " + x + " non traçable";
        for (const serie of block.series) {
          const value = row[serie.key];
          if (typeof value === "number" && !numberIsKnown(value, known)) return "valeur " + value + " non traçable (" + serie.label + ")";
          if (typeof value === "string") for (const found of numbersIn(value)) if (!numberIsKnown(found, known)) return "valeur " + value + " non traçable";
        }
      }
      return null;
    }
    case "table": {
      for (const row of block.rows) for (const column of block.columns) {
        const value = row[column.key];
        if (value === null || value === undefined || value === "") continue;
        if (column.kind === "date") {
          const date = parseDate(typeof value === "string" ? value : "");
          if (!date || !known.days.has(toIsoDay(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())))) return "date « " + String(value) + " » absente des données";
        } else if (column.kind === "progress" || column.kind === "number") {
          for (const found of cellNumbers(value)) if (!numberIsKnown(found, known)) return "nombre " + found + " non traçable (" + column.label + ")";
        } else if (typeof value === "string" && !stringIsKnown(value, known)) {
          return "valeur « " + value + " » non traçable (" + column.label + ")";
        } else if (typeof value === "number" && !numberIsKnown(value, known)) {
          return "nombre " + value + " non traçable (" + column.label + ")";
        }
      }
      return null;
    }
    case "entities": {
      for (const entity of block.entities) {
        for (const text of [entity.name, entity.manager, entity.location]) if (text && !stringIsKnown(text, known)) return "libellé « " + text + " » non traçable";
        for (const value of [entity.progress, entity.budget, entity.spent]) if (value !== undefined && !numberIsKnown(value, known)) return "nombre " + value + " non traçable (" + entity.name + ")";
        if (entity.dueAt) {
          const date = parseDate(entity.dueAt);
          if (!date || !known.days.has(toIsoDay(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())))) return "date « " + entity.dueAt + " » absente des données";
        }
      }
      return null;
    }
    case "timeline": {
      for (const item of block.items) {
        if (!stringIsKnown(item.title, known)) return "étape « " + item.title + " » non traçable";
        if (item.date) {
          const date = parseDate(item.date);
          if (!date || !known.days.has(toIsoDay(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())))) return "date « " + item.date + " » absente des données";
        }
      }
      return null;
    }
    default:
      // map, insights, capabilities, notice : produits uniquement par les résolveurs.
      return "type de bloc réservé aux données calculées par l'application";
  }
}

/** Vérifie les blocs proposés par le modèle. Un bloc non vérifiable ou invalide est écarté. */
export function verifyBlocks(blocks: BlockInput[], known: KnownValues): VerificationResult {
  const kept: BlockInput[] = []; const rejected: Rejection[] = [];
  for (const block of blocks) {
    const parsed = parseBlock(block);
    if (!parsed.ok) { rejected.push({ id: block.id, reason: "format invalide : " + parsed.error }); continue; }
    const reason = verifyBlock(block, known);
    if (reason) { rejected.push({ id: block.id, reason }); continue; }
    // Le contenu est désormais rattaché aux données : il est qualifié de « vérifié ».
    kept.push(block.type === "form" ? block : ({ ...block, source: "computed" } as BlockInput));
  }
  return { kept, rejected };
}

/** Nombres cités dans un texte libre qui ne peuvent pas être rattachés aux données (hors petits entiers et années). */
export function unverifiedNumbersInText(text: string, known: KnownValues): number[] {
  const out: number[] = [];
  for (const value of numbersIn(text.replace(/\d{1,2}[/.]\d{1,2}[/.]\d{2,4}|\d{4}-\d{2}-\d{2}/g, " "))) {
    if (Number.isInteger(value) && (value <= 10 || (value >= 1990 && value <= 2100))) continue;
    if (!numberIsKnown(value, known)) out.push(value);
  }
  return out;
}

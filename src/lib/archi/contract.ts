/**
 * Contrat commun des réponses d'Archi (texte et Live).
 *
 * Une réponse = un texte de synthèse (affiché), un texte parlé court (Live),
 * des blocs visuels typés et validés, et des actions réellement branchées.
 * L'interface ne déduit jamais le contenu d'un Markdown : elle lit ce contrat.
 */
import { z } from "zod";

/** Origine d'une donnée affichée. Permet de distinguer fait, calcul, manque et IA. */
export const SOURCE_KINDS = ["recorded", "computed", "missing", "ai", "static"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const TONES = ["neutral", "red", "blue", "green", "amber"] as const;
export type Tone = (typeof TONES)[number];

/** Routes ArchiPoint que les actions de navigation ont le droit de cibler. */
export const NAVIGATION_TARGETS = [
  "/", "/chantiers", "/projets", "/taches", "/presences", "/employes",
  "/calendrier", "/rapports", "/notifications",
] as const;
export type NavigationTarget = (typeof NAVIGATION_TARGETS)[number];

const cell = z.union([z.string(), z.number(), z.null()]);
const scalar = z.union([z.string(), z.number()]);

const base = {
  id: z.string().min(1),
  /** Fraction (0..1) de la parole à partir de laquelle le bloc apparaît en mode Live. */
  cue: z.number().min(0).max(1).default(0),
  source: z.enum(SOURCE_KINDS),
  title: z.string().optional(),
  description: z.string().optional(),
};

export const kpiBlock = z.object({
  ...base,
  type: z.literal("kpi"),
  items: z.array(z.object({
    label: z.string(),
    value: scalar,
    detail: z.string().optional(),
    tone: z.enum(TONES).default("neutral"),
    /** Barre de progression 0..100 optionnelle. */
    progress: z.number().min(0).max(100).optional(),
  })).min(1).max(8),
});

export const tableBlock = z.object({
  ...base,
  type: z.literal("table"),
  columns: z.array(z.object({
    key: z.string(),
    label: z.string(),
    kind: z.enum(["text", "status", "priority", "date", "progress", "number"]).default("text"),
  })).min(1).max(10),
  rows: z.array(z.record(z.string(), cell)).max(500),
  pageSize: z.number().int().min(3).max(20).default(8),
  /** Colonne utilisée pour regrouper visuellement les lignes (ex. projet). */
  groupBy: z.string().optional(),
  /** Colonnes proposées comme filtres rapides. */
  filters: z.array(z.string()).max(3).default([]),
});

export const chartBlock = z.object({
  ...base,
  type: z.literal("chart"),
  kind: z.enum(["bar", "line", "area", "donut", "pie"]),
  xKey: z.string(),
  series: z.array(z.object({ key: z.string(), label: z.string() })).min(1).max(6),
  data: z.array(z.record(z.string(), cell)).min(1).max(60),
  unit: z.string().optional(),
});

export const timelineBlock = z.object({
  ...base,
  type: z.literal("timeline"),
  orientation: z.enum(["vertical", "horizontal"]).default("vertical"),
  items: z.array(z.object({
    id: z.string(),
    title: z.string(),
    date: z.string().optional(),
    detail: z.string().optional(),
    status: z.enum(["done", "active", "upcoming", "late", "unknown"]),
  })).min(1).max(40),
});

export const entitiesBlock = z.object({
  ...base,
  type: z.literal("entities"),
  entities: z.array(z.object({
    id: z.string(),
    kind: z.enum(["site", "project"]),
    name: z.string(),
    code: z.string().optional(),
    status: z.string(),
    tone: z.enum(TONES).default("neutral"),
    progress: z.number().min(0).max(100).optional(),
    manager: z.string().optional(),
    location: z.string().optional(),
    dueAt: z.string().optional(),
    budget: z.number().optional(),
    spent: z.number().optional(),
    teamCount: z.number().int().min(0).optional(),
    nextStep: z.string().optional(),
    alerts: z.array(z.string()).default([]),
    href: z.enum(NAVIGATION_TARGETS).optional(),
  })).min(1).max(24),
});

export const mapBlock = z.object({
  ...base,
  type: z.literal("map"),
  points: z.array(z.object({
    id: z.string(),
    label: z.string(),
    sublabel: z.string().optional(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    status: z.enum(["in_progress", "planned", "at_risk", "overdue", "delivered", "selection"]),
    progress: z.number().min(0).max(100).optional(),
    teamCount: z.number().int().min(0).optional(),
    kind: z.string().optional(),
  })).min(1).max(80),
});

export const insightsBlock = z.object({
  ...base,
  type: z.literal("insights"),
  items: z.array(z.object({
    id: z.string(),
    kind: z.enum(["fact", "risk", "anomaly", "vigilance", "recommendation"]),
    title: z.string(),
    detail: z.string().optional(),
    severity: z.enum(["info", "warn", "critical"]).default("info"),
    /** recorded/computed : constat issu des données ; ai : proposition générée par le modèle. */
    origin: z.enum(["recorded", "computed", "ai"]),
  })).min(1).max(12),
});

export const capabilitiesBlock = z.object({
  ...base,
  type: z.literal("capabilities"),
  categories: z.array(z.object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    examples: z.array(z.string()).min(1).max(4),
  })).min(1).max(8),
});

export const noticeBlock = z.object({
  ...base,
  type: z.literal("notice"),
  tone: z.enum(["info", "warn"]).default("info"),
  message: z.string(),
});

/** Formulaire conversationnel (workflow de création) : il n'écrit jamais en base lui-même. */
export const formBlock = z.object({
  ...base,
  type: z.literal("form"),
  fields: z.array(z.object({
    name: z.string(),
    type: z.enum(["text", "textarea", "number", "date", "time", "select", "segmented", "checkbox", "checklist"]).default("text"),
    label: z.string(),
    required: z.boolean().optional(),
    placeholder: z.string().optional(),
    hint: z.string().optional(),
    value: z.unknown().optional(),
    suggested: z.boolean().optional(),
    options: z.array(z.object({ value: z.string(), label: z.string(), tone: z.string().optional() })).optional(),
  })).min(1).max(16),
  submitLabel: z.string().optional(),
  note: z.string().optional(),
  preview: z.object({ title: z.string().optional(), meta: z.array(z.string()).optional(), label: z.string().optional() }).optional(),
});

export const blockSchema = z.discriminatedUnion("type", [
  kpiBlock, tableBlock, chartBlock, timelineBlock, entitiesBlock, mapBlock,
  insightsBlock, capabilitiesBlock, noticeBlock, formBlock,
]);

export const actionSchema = z.discriminatedUnion("kind", [
  z.object({ id: z.string(), kind: z.literal("navigate"), label: z.string(), to: z.enum(NAVIGATION_TARGETS) }),
  /** Renvoie une nouvelle demande au moteur (ex. lancer le workflow de création de tâche). */
  z.object({ id: z.string(), kind: z.literal("ask"), label: z.string(), prompt: z.string().min(2).max(400) }),
]);

export const responseSchema = z.object({
  version: z.literal(1),
  /** Intention reconnue (ou « open » pour une réponse libre du modèle). */
  intent: z.string(),
  /** Texte court prononcé en mode Live : jamais la liste complète des données. */
  spoken: z.string().max(700),
  /** Synthèse affichée (Markdown léger). */
  summary: z.string(),
  blocks: z.array(blockSchema).max(12),
  actions: z.array(actionSchema).max(6).default([]),
  /** true si toutes les données affichées proviennent d'un calcul sur les données ArchiPoint. */
  grounded: z.boolean(),
});

export type Block = z.infer<typeof blockSchema>;
export type BlockType = Block["type"];
export type ArchiAction = z.infer<typeof actionSchema>;
export type ArchiResponse = z.infer<typeof responseSchema>;
/** Forme acceptée en entrée (valeurs par défaut non requises) : utilisée par les résolveurs. */
export type ArchiResponseInput = z.input<typeof responseSchema>;
export type BlockInput = z.input<typeof blockSchema>;
export type ActionInput = z.input<typeof actionSchema>;
export type KpiBlock = z.infer<typeof kpiBlock>;
export type TableBlock = z.infer<typeof tableBlock>;
export type ChartBlock = z.infer<typeof chartBlock>;
export type TimelineBlock = z.infer<typeof timelineBlock>;
export type EntitiesBlock = z.infer<typeof entitiesBlock>;
export type MapBlock = z.infer<typeof mapBlock>;
export type InsightsBlock = z.infer<typeof insightsBlock>;
export type CapabilitiesBlock = z.infer<typeof capabilitiesBlock>;
export type NoticeBlock = z.infer<typeof noticeBlock>;
export type FormBlock = z.infer<typeof formBlock>;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseResponse(input: unknown): ParseResult<ArchiResponse> {
  const result = responseSchema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const issue = result.error.issues[0];
  return { ok: false, error: (issue ? issue.path.join(".") + " : " + issue.message : "contrat invalide") };
}

/** Valide un bloc isolé : un bloc invalide est écarté, jamais affiché partiellement. */
export function parseBlock(input: unknown): ParseResult<Block> {
  const result = blockSchema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const issue = result.error.issues[0];
  return { ok: false, error: (issue ? issue.path.join(".") + " : " + issue.message : "bloc invalide") };
}

/* ───────────── Transport : le moteur existant échange des chaînes ───────────── */

const MARK = "\n\n<!--ARCHI_RESPONSE:";
const LEGACY_MARK = "\n\n<!--ARCHI_VIZ:";

/** Sérialise la réponse à la suite du texte. Les « < » sont échappés pour que « --> » n'apparaisse jamais dans le JSON. */
export function encodePayload(response: ArchiResponse): string {
  const json = JSON.stringify(response).replace(/</g, "\\u003c");
  return response.summary + MARK + json + "-->";
}

export interface DecodedPayload {
  /** Texte de synthèse sans marqueur. */
  text: string;
  response: ArchiResponse | null;
  /** Visualisation au format historique (ARCHI_VIZ), à adapter avant affichage. */
  legacy: unknown;
  /** true si un marqueur était présent mais illisible ou invalide. */
  invalid: boolean;
}

export function decodePayload(raw: string): DecodedPayload {
  const at = raw.indexOf(MARK);
  if (at >= 0) {
    const text = raw.slice(0, at).trim();
    try {
      const parsed = parseResponse(JSON.parse(raw.slice(at + MARK.length).replace(/-->\s*$/, "")));
      if (parsed.ok) return { text, response: parsed.value, legacy: null, invalid: false };
    } catch { /* contrat illisible */ }
    return { text, response: null, legacy: null, invalid: true };
  }
  const legacyAt = raw.indexOf(LEGACY_MARK);
  if (legacyAt >= 0) {
    const text = raw.slice(0, legacyAt).trim();
    try {
      return { text, response: null, legacy: JSON.parse(raw.slice(legacyAt + LEGACY_MARK.length).replace(/-->\s*$/, "")) as unknown, invalid: false };
    } catch {
      return { text, response: null, legacy: null, invalid: true };
    }
  }
  return { text: raw.trim(), response: null, legacy: null, invalid: false };
}

/** Texte de la réponse sans aucune charge utile (historique de conversation, affichage). */
export function stripPayload(raw: string): string {
  return decodePayload(raw).text;
}

/** Texte à prononcer en Live : `spoken` si disponible, sinon début nettoyé de la synthèse. */
export function spokenText(raw: string): string {
  const decoded = decodePayload(raw);
  if (decoded.response?.spoken.trim()) return decoded.response.spoken.trim();
  return plainSpeech(decoded.text);
}

/** Retire le Markdown et limite la longueur : une réponse libre n'est jamais lue en entier si elle est longue. */
export function plainSpeech(markdown: string, maxChars = 420): string {
  const plain = markdown
    .replace(/\r/g, "")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/[>|#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxChars) return plain;
  const cut = plain.slice(0, maxChars);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return (lastStop > 120 ? cut.slice(0, lastStop + 1) : cut.replace(/\s+\S*$/, "") + "…").trim();
}

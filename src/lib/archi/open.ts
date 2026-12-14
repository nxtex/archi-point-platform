/**
 * Questions ouvertes : le modèle garde la liberté de raisonner et de rédiger,
 * mais ses visualisations et chiffres passent par la couche d'ancrage.
 */
import { parseResponse, type ArchiResponse, type BlockInput } from "./contract.ts";
import { adaptLegacyVisualization, buildKnownValues, numbersIn, numberIsKnown, unverifiedNumbersInText, verifyBlocks } from "./grounding.ts";
import type { EngineContext, Snapshot } from "./snapshot.ts";
import { plainSpeech } from "./contract.ts";

export interface OpenPlan {
  answer: string;
  spoken?: string | undefined;
  visualization?: unknown;
  recommendations?: unknown;
}

function recommendationItems(raw: unknown, known: ReturnType<typeof buildKnownValues>) {
  if (!Array.isArray(raw)) return [];
  const items: Array<Record<string, unknown>> = [];
  raw.slice(0, 4).forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const record = entry as Record<string, unknown>;
    const title = typeof record["title"] === "string" ? record["title"].trim() : "";
    const detail = typeof record["detail"] === "string" ? record["detail"].trim() : "";
    if (!title) return;
    const untraceable = numbersIn(title + " " + detail).some((value) => !(Number.isInteger(value) && value <= 10) && !numberIsKnown(value, known));
    if (untraceable) return;
    items.push({ id: "ai-rec-" + index, kind: "recommendation", severity: "info", origin: "ai", title, ...(detail ? { detail } : {}) });
  });
  return items;
}

export function composeOpenResponse(plan: OpenPlan, snapshot: Snapshot, _ctx: EngineContext): ArchiResponse {
  const known = buildKnownValues(snapshot);
  const proposed = adaptLegacyVisualization(plan.visualization);
  const { kept, rejected } = verifyBlocks(proposed, known);
  for (const item of rejected) console.warn("[archi] bloc écarté (" + item.id + ") : " + item.reason);

  const blocks: BlockInput[] = [...kept];
  const recommendations = recommendationItems(plan.recommendations, known);
  if (recommendations.length) blocks.push({ id: "ai-recommendations", type: "insights", source: "ai", title: "Suggestions d'Archi", items: recommendations as never });
  if (rejected.length) {
    blocks.push({ id: "ai-viz-dropped", type: "notice", source: "missing", tone: "warn",
      message: "Une visualisation proposée n'a pas été affichée : ses valeurs ne sont pas toutes rattachables aux données ArchiPoint." });
  }
  const loose = unverifiedNumbersInText(plan.answer, known);
  if (loose.length) {
    blocks.push({ id: "ai-text-numbers", type: "notice", source: "missing", tone: "warn",
      message: "Certains chiffres du texte (" + loose.slice(0, 3).join(", ") + ") n'ont pas pu être rattachés aux données ArchiPoint : à vérifier avant de s'y fier." });
  }
  const spoken = (plan.spoken?.trim() ? plainSpeech(plan.spoken, 600) : plainSpeech(plan.answer));
  const parsed = parseResponse({
    version: 1, intent: "open", spoken, summary: plan.answer.trim(), actions: [], grounded: false,
    blocks: blocks.slice(0, 8).map((block, index) => ({ ...block, cue: index === 0 ? 0.1 : Math.min(0.85, 0.1 + index * 0.3) })),
  });
  if (!parsed.ok) {
    // Le contrat reste la règle : en cas d'échec, on n'affiche que le texte.
    return { version: 1, intent: "open", spoken, summary: plan.answer.trim(), blocks: [], actions: [], grounded: false };
  }
  return parsed.value;
}

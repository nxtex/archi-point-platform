const GEMINI_KEY = "archipoint.gemini.v1";
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export interface GeminiConfig { apiKey: string; model: string }

export function readGeminiConfig(): GeminiConfig {
  if (typeof window === "undefined") return { apiKey: "", model: DEFAULT_GEMINI_MODEL };
  try {
    const raw = window.localStorage.getItem(GEMINI_KEY);
    const parsed = raw ? JSON.parse(raw) as Partial<GeminiConfig> : {};
    const model = !parsed.model || parsed.model === "gemini-2.5-flash-lite" || parsed.model === "gemini-2.5-flash"
      ? DEFAULT_GEMINI_MODEL
      : parsed.model;
    return { apiKey: parsed.apiKey ?? "", model };
  } catch {
    return { apiKey: "", model: DEFAULT_GEMINI_MODEL };
  }
}

export function saveGeminiConfig(config: GeminiConfig) {
  window.localStorage.setItem(GEMINI_KEY, JSON.stringify({
    ...config,
    apiKey: config.apiKey.trim(),
    model: config.model || DEFAULT_GEMINI_MODEL,
  }));
}

type GeminiTextPart = { type?: string; text?: string };
type GeminiStep = { type?: string; content?: string | GeminiTextPart[] };
type GeminiResponse = {
  output_text?: string;
  status?: string;
  steps?: GeminiStep[];
  error?: { message?: string; status?: string };
};

function extractGeminiText(data: GeminiResponse): string {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const text = (data.steps ?? [])
    .filter((step) => step.type === "model_output")
    .flatMap((step) => {
      if (typeof step.content === "string") return [step.content];
      return (step.content ?? [])
        .filter((part) => part.type === "text" && typeof part.text === "string")
        .map((part) => part.text ?? "");
    })
    .join("")
    .trim();

  return text;
}

export async function askGemini(prompt: string): Promise<string> {
  const config = readGeminiConfig();
  if (!config.apiKey.trim()) {
    throw new Error("Clé API manquante. Ajoute-la dans Paramètres → API & IA.");
  }
  if (!config.model.trim()) {
    throw new Error("Modèle Gemini manquant. Sélectionne un modèle dans Paramètres → API & IA.");
  }

  let response: Response;
  try {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey.trim(),
      },
      body: JSON.stringify({
        model: config.model.trim(),
        store: false,
        system_instruction: "Tu es Archi IA, copilote senior intégré à ArchiPoint. Tu es analyste métier, chef de projet, assistant de direction et expert du pilotage de chantiers architecturaux. Comprends l'intention avant de répondre, raisonne sur les données fournies, détecte relations et anomalies, calcule seulement ce qui est justifié, distingue faits et hypothèses et propose des actions concrètes. Réponds en français naturel, précis, professionnel et humain. Respecte strictement le format JSON et le schéma demandés dans le message. Dans answer, n'utilise JAMAIS Markdown : aucun astérisque, dièse, backtick, gras, italique ou bloc de code. Utilise du texte naturel, des paragraphes courts et éventuellement des puces •. Pas de remplissage, répétition ou introduction creuse. N'invente aucune donnée et ne prétends pas avoir effectué une action non exécutée.",
        input: prompt,
        generation_config: { max_output_tokens: 6000 },
      }),
    });
  } catch {
    throw new Error("Impossible de joindre Google Gemini. Vérifie ta connexion Internet puis réessaie.");
  }

  const raw = await response.text();
  let data: GeminiResponse = {};
  try {
    data = raw ? JSON.parse(raw) as GeminiResponse : {};
  } catch {
    if (!response.ok) {
      throw new Error(`Erreur Google Gemini (HTTP ${response.status}) : ${raw.slice(0, 240) || "réponse illisible"}`);
    }
  }

  if (!response.ok) {
    const message = data.error?.message;
    if (response.status === 401 || response.status === 403) {
      throw new Error(`Clé API Gemini refusée (HTTP ${response.status}). Vérifie la clé dans Google AI Studio et les autorisations de l'API.${message ? ` Détail : ${message}` : ""}`);
    }
    if (response.status === 404) {
      throw new Error(`Modèle ou endpoint Gemini introuvable (HTTP 404). Modèle demandé : ${config.model}. ${message ?? "Vérifie le modèle sélectionné."}`);
    }
    throw new Error(message ?? `Google Gemini a répondu avec le statut HTTP ${response.status}.`);
  }

  const answer = extractGeminiText(data);
  if (!answer) {
    const status = data.status ? ` Statut : ${data.status}.` : "";
    const returnedSteps = data.steps?.map((step) => step.type).filter(Boolean).join(", ");
    const stepInfo = returnedSteps ? ` Étapes reçues : ${returnedSteps}.` : "";
    throw new Error(`Gemini a répondu sans contenu texte exploitable.${status}${stepInfo} Vérifie que le modèle ${config.model} a terminé sa génération.`);
  }

  return answer;
}

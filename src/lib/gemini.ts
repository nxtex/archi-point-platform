const GEMINI_KEY = "archipoint.gemini.v1";
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export interface GeminiConfig { apiKey: string; model: string }
export function readGeminiConfig(): GeminiConfig {
  if (typeof window === "undefined") return { apiKey: "", model: DEFAULT_GEMINI_MODEL };
  try {
    const raw = window.localStorage.getItem(GEMINI_KEY);
    const parsed = raw ? JSON.parse(raw) as Partial<GeminiConfig> : {};
    // Migrate saved settings from the retired 2.5 default to the current model.
    const model = !parsed.model || parsed.model === "gemini-2.5-flash-lite" || parsed.model === "gemini-2.5-flash"
      ? DEFAULT_GEMINI_MODEL
      : parsed.model;
    return { apiKey: parsed.apiKey ?? "", model };
  } catch { return { apiKey: "", model: DEFAULT_GEMINI_MODEL }; }
}
export function saveGeminiConfig(config: GeminiConfig) {
  window.localStorage.setItem(GEMINI_KEY, JSON.stringify({ ...config, model: config.model || DEFAULT_GEMINI_MODEL }));
}
export async function askGemini(prompt: string): Promise<string> {
  const config = readGeminiConfig();
  if (!config.apiKey.trim()) throw new Error("Ajoute ta clé API Gemini dans Paramètres → API & IA.");
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey.trim() },
    body: JSON.stringify({
      model: config.model,
      store: false,
      system_instruction: "Tu es Archi IA, l'assistant intégré à ArchiPoint, une plateforme de gestion de projets, chantiers, équipes, tâches et présences. Réponds en français, de façon claire et utile. Ne prétends jamais accéder aux données réelles de l'application si elles ne sont pas incluses dans le message. N'invente aucune donnée.",
      input: prompt,
      generation_config: { temperature: 0.4, max_output_tokens: 1200 },
    }),
  });
  const data = await response.json() as { output_text?: string; error?: { message?: string } };
  if (!response.ok) throw new Error(data.error?.message ?? `Gemini a répondu avec le statut ${response.status}.`);
  const answer = data.output_text?.trim();
  if (!answer) throw new Error("Gemini n'a renvoyé aucune réponse. Vérifie le modèle et la clé API.");
  return answer;
}

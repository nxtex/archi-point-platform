const GEMINI_KEY = "archipoint.gemini.v1";
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";
export interface GeminiConfig { apiKey: string; model: string }
export function readGeminiConfig(): GeminiConfig {
  if (typeof window === "undefined") return { apiKey: "", model: DEFAULT_GEMINI_MODEL };
  try { const raw = window.localStorage.getItem(GEMINI_KEY); const parsed = raw ? JSON.parse(raw) as Partial<GeminiConfig> : {}; return { apiKey: parsed.apiKey ?? "", model: parsed.model ?? DEFAULT_GEMINI_MODEL }; }
  catch { return { apiKey: "", model: DEFAULT_GEMINI_MODEL }; }
}
export function saveGeminiConfig(config: GeminiConfig) { window.localStorage.setItem(GEMINI_KEY, JSON.stringify(config)); }
export async function askGemini(prompt: string): Promise<string> {
  const config = readGeminiConfig();
  if (!config.apiKey.trim()) throw new Error("Ajoute ta clé API Gemini dans Paramètres → API & IA.");
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey.trim() },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: `Tu es Archi IA, l'assistant intégré à ArchiPoint, une plateforme de gestion de projets, chantiers, équipes, tâches et présences. Réponds en français, de façon claire et utile. Ne prétends jamais accéder aux données réelles de l'application si elles ne sont pas incluses dans le message. N'invente aucune donnée.\n\nDemande : ${prompt}` }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 1200 } }),
  });
  const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
  if (!response.ok) throw new Error(data.error?.message ?? `Gemini a répondu avec le statut ${response.status}.`);
  const answer = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
  if (!answer) throw new Error("Gemini n'a renvoyé aucune réponse. Vérifie le modèle et la clé API.");
  return answer;
}

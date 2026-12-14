import type { SourceKind } from "@/lib/archi/contract";

export const SOURCE_LABEL: Record<SourceKind, string> = {
  recorded: "Données enregistrées",
  computed: "Calculé sur vos données",
  missing: "Information manquante",
  ai: "Généré par Archi",
  static: "Interface Archi",
};

/** Ton visuel d'un libellé de statut ou de priorité. */
export function toneOfLabel(label: string): string {
  const text = label.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/(critique|retard|absent|depasse)/.test(text)) return "red";
  if (/(haute|revue|pause|conge|sans responsable)/.test(text)) return "amber";
  if (/(en cours|actif|execution|present|normale)/.test(text)) return "blue";
  if (/(termine|livre|justifie)/.test(text)) return "green";
  return "neutral";
}

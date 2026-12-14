import type { InsightsBlock } from "@/lib/archi/contract";
import { WidgetFrame } from "./shared";

const KIND_LABEL = { fact: "Constat", risk: "Risque", anomaly: "Anomalie", vigilance: "Vigilance", recommendation: "Recommandation" } as const;
const ORIGIN_LABEL = { recorded: "Donnée enregistrée", computed: "Calculé", ai: "Suggestion IA" } as const;

/** Faits et calculs d'un côté, suggestions générées par l'IA de l'autre : visuellement distincts. */
export function InsightsWidget({ block }: { block: InsightsBlock }) {
  return (
    <WidgetFrame block={block} eyebrow="ANALYSE">
      <ul className="ax-insights">
        {block.items.map((item, index) => (
          <li key={item.id} data-severity={item.severity} data-origin={item.origin} style={{ ["--ax-i" as string]: index }}>
            <div className="ax-insight-meta"><span>{KIND_LABEL[item.kind]}</span><em>{ORIGIN_LABEL[item.origin]}</em></div>
            <strong>{item.title}</strong>
            {item.detail && <p>{item.detail}</p>}
          </li>
        ))}
      </ul>
    </WidgetFrame>
  );
}

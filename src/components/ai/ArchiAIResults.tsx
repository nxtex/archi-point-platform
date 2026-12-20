/**
 * Rendu unique des réponses d'Archi, utilisé à l'identique en mode texte et en mode Live.
 * Il lit uniquement le contrat structuré (src/lib/archi/contract.ts) : aucune déduction depuis le Markdown.
 */
import { useMemo } from "react";
import "./widgets/widgets.css";
import { decodePayload } from "@/lib/archi/contract";
import { MarkdownContent } from "./widgets/markdown";
import { renderBlock } from "./widgets/registry";
import type { WidgetHandlers } from "./widgets/shared";

export interface ArchiAIResultsProps {
  text: string;
  /** Soumission d'un formulaire de workflow. */
  onSubmit?: ((payload: string) => void) | undefined;
  /** Relance Archi avec une nouvelle demande (exemples, actions « ask »). */
  onAsk?: ((prompt: string) => void) | undefined;
  /** Navigation vers un module ArchiPoint (actions « navigate »). */
  onNavigate?: ((to: string) => void) | undefined;
  /** Mode Live : les blocs apparaissent au fil de la parole (progress 0..1). */
  live?: { active: boolean; progress: number } | undefined;
}

export default function ArchiAIResults({ text, onSubmit, onAsk, onNavigate, live }: ArchiAIResultsProps) {
  const decoded = useMemo(() => decodePayload(text), [text]);
  const response = decoded.response;
  const handlers: WidgetHandlers = { onAsk, onNavigate, onSubmitForm: onSubmit };
  const reveal = live?.active ? Math.max(0.1, Math.min(1, live.progress)) : 1;
  const visibleBlocks = response?.blocks.filter((block) => block.cue <= reveal) ?? [];
  const adaptiveLayout = visibleBlocks.length >= 3 && visibleBlocks.some((block) => block.type === "kpi" || block.type === "chart") ? "dashboard" : "stack";

  return (
    <div className="archi-ai-results ax-root" data-live={live?.active ? "" : undefined}>
      {decoded.text && <MarkdownContent text={decoded.text} />}
      {decoded.invalid && <p className="ax-notice" data-tone="warn" role="note">Les éléments visuels de cette réponse n'ont pas pu être affichés.</p>}
      {response && (
        <>
          <div className="ax-blocks">
            {response.blocks.filter((block) => block.cue <= reveal).map((block, index) => (
              <div className="ax-block" key={block.id} style={live?.active ? undefined : { animationDelay: Math.min(index, 5) * 90 + "ms" }}>{renderBlock(block, handlers)}</div>
            ))}
          </div>
          {response.actions.length > 0 && reveal >= 0.85 && (
            <nav className="ax-actions" aria-label="Actions disponibles">
              {response.actions.map((action) => {
                const available = action.kind === "navigate" ? !!onNavigate : !!onAsk;
                if (!available) return null;
                return (
                  <button key={action.id} type="button" data-kind={action.kind}
                    onClick={() => (action.kind === "navigate" ? onNavigate?.(action.to) : onAsk?.(action.prompt))}>
                    {action.label}
                  </button>
                );
              })}
            </nav>
          )}
        </>
      )}
    </div>
  );
}

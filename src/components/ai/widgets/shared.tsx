import React from "react";
import type { Block } from "@/lib/archi/contract";
import { SOURCE_LABEL } from "./labels";

export interface WidgetHandlers {
  onAsk?: ((prompt: string) => void) | undefined;
  onNavigate?: ((to: string) => void) | undefined;
  onSubmitForm?: ((payload: string) => void) | undefined;
}

/** Cadre commun des widgets : titre, description, contenu, provenance. */
export function WidgetFrame({ block, eyebrow, children, className }: { block: Block; eyebrow: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={"ax-card " + (className ?? "")} data-source={block.source} data-type={block.type} aria-label={block.title ?? eyebrow}>
      <header className="ax-head">
        <span className="ax-eyebrow">{eyebrow}</span>
        {block.title && <h3>{block.title}</h3>}
        {block.description && <p>{block.description}</p>}
      </header>
      {children}
      {block.source !== "static" && <footer className="ax-source"><i aria-hidden="true" />{SOURCE_LABEL[block.source]}</footer>}
    </section>
  );
}

export function Badge({ tone, children }: { tone?: string; children: React.ReactNode }) {
  return <span className="ax-badge" data-tone={tone ?? "neutral"}>{children}</span>;
}

export function ProgressBar({ value, tone, animate }: { value: number; tone?: string; animate: boolean }) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div className="ax-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(safe)} data-tone={tone ?? "neutral"}>
      <span style={{ width: (animate ? safe : 0) + "%" }} />
    </div>
  );
}

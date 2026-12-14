import { useState } from "react";
import type { CapabilitiesBlock } from "@/lib/archi/contract";
import { WidgetFrame, type WidgetHandlers } from "./shared";

export function CapabilitiesWidget({ block, handlers }: { block: CapabilitiesBlock; handlers: WidgetHandlers }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <WidgetFrame block={block} eyebrow="CAPACITÉS">
      <div className="ax-capabilities">
        {block.categories.map((category, index) => {
          const expanded = open === category.id;
          return (
            <article key={category.id} data-open={expanded ? "" : undefined} style={{ ["--ax-i" as string]: index }}>
              <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : category.id)}>
                <strong>{category.title}</strong><span>{category.description}</span>
              </button>
              {expanded && (
                <div className="ax-examples">
                  {category.examples.map((example) => (
                    <button key={example} type="button" disabled={!handlers.onAsk} onClick={() => handlers.onAsk?.(example)}>{example}</button>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </WidgetFrame>
  );
}

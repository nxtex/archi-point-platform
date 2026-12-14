import { useState } from "react";
import type { TimelineBlock } from "@/lib/archi/contract";
import { WidgetFrame } from "./shared";

const STATUS_LABEL = { done: "Terminé", active: "Imminent", upcoming: "À venir", late: "En retard", unknown: "Statut inconnu" } as const;

export function TimelineWidget({ block }: { block: TimelineBlock }) {
  const [orientation, setOrientation] = useState(block.orientation);
  return (
    <WidgetFrame block={block} eyebrow="ÉCHÉANCES">
      <div className="ax-switch" role="group" aria-label="Orientation">
        <button type="button" aria-pressed={orientation === "vertical"} onClick={() => setOrientation("vertical")}>Vertical</button>
        <button type="button" aria-pressed={orientation === "horizontal"} onClick={() => setOrientation("horizontal")}>Horizontal</button>
      </div>
      <ol className="ax-timeline" data-orientation={orientation}>
        {block.items.map((item, index) => (
          <li key={item.id} data-status={item.status} style={{ ["--ax-i" as string]: index }}>
            <i aria-hidden="true" />
            <div>
              {item.date && <time>{item.date}</time>}
              <strong>{item.title}</strong>
              {item.detail && <p>{item.detail}</p>}
              <span className="ax-badge" data-tone={item.status === "late" ? "red" : item.status === "active" ? "amber" : item.status === "done" ? "green" : "neutral"}>{STATUS_LABEL[item.status]}</span>
            </div>
          </li>
        ))}
      </ol>
    </WidgetFrame>
  );
}

import type { EntitiesBlock } from "@/lib/archi/contract";
import { useMounted } from "./hooks";
import { Badge, ProgressBar, WidgetFrame, type WidgetHandlers } from "./shared";

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export function EntitiesWidget({ block, handlers }: { block: EntitiesBlock; handlers: WidgetHandlers }) {
  const mounted = useMounted();
  return (
    <WidgetFrame block={block} eyebrow={block.entities.every((e) => e.kind === "site") ? "CHANTIERS" : block.entities.every((e) => e.kind === "project") ? "PROJETS" : "PROJETS ET CHANTIERS"}>
      <div className="ax-entities">
        {block.entities.map((entity, index) => (
          <article key={entity.id} data-tone={entity.tone} style={{ ["--ax-i" as string]: index }}>
            <div className="ax-entity-top">
              <span>{entity.code ? "PROJET " + entity.code : entity.kind === "site" ? "CHANTIER" : "PROJET"}</span>
              <Badge tone={entity.tone}>{entity.status}</Badge>
            </div>
            <h4>{entity.name}</h4>
            {entity.progress !== undefined && (
              <div className="ax-entity-progress"><ProgressBar value={entity.progress} tone={entity.tone} animate={mounted} /><b>{Math.round(entity.progress)} %</b></div>
            )}
            <dl>
              {entity.manager && <><dt>Responsable</dt><dd>{entity.manager}</dd></>}
              {entity.location && <><dt>Lieu</dt><dd>{entity.location}</dd></>}
              {entity.teamCount !== undefined && <><dt>Équipe</dt><dd>{entity.teamCount} personne{entity.teamCount > 1 ? "s" : ""}</dd></>}
              {entity.dueAt && <><dt>Échéance</dt><dd>{entity.dueAt}</dd></>}
              {entity.budget !== undefined && <><dt>Budget</dt><dd>{nf.format(entity.spent ?? 0)} / {nf.format(entity.budget)}</dd></>}
            </dl>
            {entity.budget !== undefined && entity.budget > 0 && <ProgressBar value={((entity.spent ?? 0) / entity.budget) * 100} tone={(entity.spent ?? 0) > entity.budget ? "red" : "neutral"} animate={mounted} />}
            {entity.nextStep && <p className="ax-next">{entity.nextStep}</p>}
            {entity.alerts.length > 0 && <ul className="ax-alerts">{entity.alerts.map((alert) => <li key={alert}>{alert}</li>)}</ul>}
            {entity.href && handlers.onNavigate && <button type="button" className="ax-link" onClick={() => handlers.onNavigate?.(entity.href as string)}>Ouvrir le module</button>}
          </article>
        ))}
      </div>
    </WidgetFrame>
  );
}

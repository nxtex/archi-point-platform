import { ArrowRight, FilePlus2, History, PencilLine, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useChangelog } from "@/data/hooks";
import type { ChangeEntry, ChangeScope } from "@/data/store";
import { cn } from "@/lib/utils";

const ACTION_META = {
  "création": { icon: FilePlus2, tone: "text-success border-success/30 bg-success/10" },
  modification: { icon: PencilLine, tone: "text-primary border-primary/25 bg-primary-soft" },
  suppression: { icon: Trash2, tone: "text-destructive border-destructive/30 bg-destructive/8" },
} as const;

function stamp(at: string) {
  return new Date(at).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ChangeItem({ entry }: { entry: ChangeEntry }) {
  const meta = ACTION_META[entry.action];
  const Icon = meta.icon;
  return (
    <li className="relative pl-11">
      <span
        className={cn(
          "absolute left-0 top-0.5 flex size-8 items-center justify-center rounded-full border",
          meta.tone,
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/30">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 text-sm">
            <span className="font-medium">{entry.entityLabel}</span>{" "}
            <span className="text-muted-foreground">— {entry.action}</span>
          </p>
          <p className="shrink-0 text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">{stamp(entry.at)}</p>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">par {entry.user}</p>
        {entry.fields.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
            {entry.fields.slice(0, 6).map((f, i) => (
              <li key={`${f.field}-${i}`} className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground">{f.field}</span>
                <span className="rounded-md bg-secondary px-1.5 py-0.5 text-muted-foreground line-through">
                  {f.before}
                </span>
                <ArrowRight className="size-3 text-primary" />
                <span className="rounded-md border border-primary/25 bg-primary-soft px-1.5 py-0.5 text-primary">
                  {f.after}
                </span>
              </li>
            ))}
            {entry.fields.length > 6 && (
              <li className="text-xs text-muted-foreground">+ {entry.fields.length - 6} autres champs</li>
            )}
          </ul>
        )}
      </div>
    </li>
  );
}

/** Timeline des modifications, filtrable par module et par entité. */
export function ChangeTimeline({
  scope,
  entityId,
  limit = 12,
  emptyHint = "Aucune modification enregistrée pour le moment.",
}: {
  scope?: ChangeScope;
  entityId?: string;
  limit?: number;
  emptyHint?: string;
}) {
  const { data } = useChangelog(scope, entityId);

  if (!data) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return <EmptyState icon={History} title="Historique vide" description={emptyHint} />;
  }

  return (
    <ol className="relative space-y-4 before:absolute before:left-4 before:top-2 before:h-[calc(100%-1rem)] before:w-px before:bg-border">
      {data.slice(0, limit).map((entry) => (
        <ChangeItem key={entry.id} entry={entry} />
      ))}
    </ol>
  );
}
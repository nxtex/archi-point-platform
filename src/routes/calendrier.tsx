import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";

import { PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useEvents } from "@/data/hooks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/calendrier")({
  head: () => ({
    meta: [
      { title: "Calendrier — ArchiPoint." },
      { name: "description", content: "Vue mensuelle des pointages, congés, échéances de projets et réunions." },
      { property: "og:title", content: "Calendrier — ArchiPoint." },
      { property: "og:description", content: "Planning d'équipe : pointages, congés, échéances et réunions." },
      { property: "og:url", content: "/calendrier" },
    ],
    links: [{ rel: "canonical", href: "/calendrier" }],
  }),
  component: Page,
});

const KIND_STYLES: Record<string, string> = {
  pointage: "bg-success/12 text-success border-success/25",
  "congé": "bg-warning/18 text-warning border-warning/35",
  "échéance": "bg-destructive/10 text-destructive border-destructive/25",
  "réunion": "bg-primary/10 text-primary border-primary/25",
};

function Page() {
  const { data: events } = useEvents();
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const grid = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ key: string; day: number | null }> = [];
    for (let i = 0; i < offset; i++) cells.push({ key: `pad-${i}`, day: null });
    for (let d = 1; d <= days; d++) {
      cells.push({ key: `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`, day: d });
    }
    return cells;
  }, [cursor]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(cursor);
  const monthPrefix = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
  const monthEvents = (events ?? []).filter((e) => e.date.startsWith(monthPrefix));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Pilotage"
        title="Calendrier"
        description="Vue mensuelle des pointages, congés, échéances de projets et réunions d'équipe."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel
          title={monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}
          description={`${monthEvents.length} évènements ce mois`}
          actions={
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Mois précédent"
                onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Mois suivant"
                onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          }
        >
          {!events ? (
            <TableSkeleton rows={6} cols={7} />
          ) : (
            <>
              <div className="grid grid-cols-7 gap-1 pb-2 text-center text-[0.62rem] uppercase tracking-[0.14em] text-muted-foreground">
                {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {grid.map((cell) => {
                  const dayEvents = cell.day ? events.filter((e) => e.date === cell.key) : [];
                  return (
                    <div
                      key={cell.key}
                      className={cn(
                        "min-h-[86px] rounded-lg border border-border p-1.5",
                        !cell.day && "border-transparent",
                        cell.key === todayKey && "border-primary/50 bg-primary-soft",
                      )}
                    >
                      {cell.day && (
                        <>
                          <span className="text-xs tabular-nums text-muted-foreground">{cell.day}</span>
                          <div className="mt-1 space-y-1">
                            {dayEvents.map((e) => (
                              <p
                                key={e.id}
                                title={`${e.title} — ${e.detail}`}
                                className={cn(
                                  "truncate rounded border px-1 py-0.5 text-[0.62rem]",
                                  KIND_STYLES[e.kind] ?? "border-border",
                                )}
                              >
                                {e.title}
                              </p>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Panel>

        <Panel title="Évènements" description="Toutes catégories">
          <ul className="space-y-4">
            {(events ?? [])
              .slice()
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span
                    className={cn(
                      "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border",
                      KIND_STYLES[e.kind] ?? "border-border",
                    )}
                  >
                    <CalendarDays className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{e.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {new Date(e.date).toLocaleDateString("fr-FR")} · {e.detail}
                    </span>
                  </span>
                </li>
              ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
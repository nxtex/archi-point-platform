import { createFileRoute } from "@tanstack/react-router";
import { FolderKanban, LayoutGrid, Map as MapIcon, Pencil, Plus, Rows3, Search, Trash2 } from "lucide-react";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";

import { ProjectDialog } from "@/components/forms/ProjectDialog";
import {
  CardsSkeleton,
  EmptyState,
  PageHeader,
  Panel,
  PriorityTag,
  Progress,
  StatusBadge,
} from "@/components/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChangeTimeline } from "@/components/kit/history";
import { matches } from "@/lib/search";
import { currency } from "@/data/demo";
import { useDeleteProject, useProjects } from "@/data/hooks";
import { readSession } from "@/lib/auth";
import type { Project } from "@/data/types";
import { coordsFromLocation } from "@/lib/geo";
import { Skeleton } from "@/components/ui/skeleton";

const PointsMap = lazy(() => import("@/components/map/PointsMap"));

export const Route = createFileRoute("/projets")({
  head: () => ({
    meta: [
      { title: "Projets — ArchiPoint." },
      { name: "description", content: "Budget, statut, priorité, responsable et progression de chaque projet." },
      { property: "og:title", content: "Projets — ArchiPoint." },
      { property: "og:description", content: "Budget, statut, priorité, responsable et progression de chaque projet." },
      { property: "og:url", content: "/projets" },
    ],
    links: [{ rel: "canonical", href: "/projets" }],
  }),
  component: Page,
});

const pct = (v: number) => `${(v * 100).toFixed(1).replace(".", ",")} %`;

function Page() {
  const { data: projects } = useProjects();
  const deleteProject = useDeleteProject();
  const canDelete = readSession()?.role === "Direction";
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [mission, setMission] = useState("all");
  const [view, setView] = useState<"table" | "cards" | "map">("table");
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => setMapReady(true), []);
  const [selected, setSelected] = useState<Project | null>(null);
  const [editing, setEditing] = useState<Project | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(project: Project) {
    setSelected(null);
    setEditing(project);
    setFormOpen(true);
  }

  const rows = useMemo(
    () =>
      (projects ?? []).filter(
        (p) =>
          (status === "all" || p.status === status) &&
          (mission === "all" || p.mission === mission) &&
          matches(query, p.code, p.name, p.owner, p.manager, p.location, p.lot, p.client, p.currentMission, p.observations),
      ),
    [projects, query, status, mission],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Production"
        title="Projets"
        description="Tableau de suivi des missions : code, lot, maître d'ouvrage, chef de projet, mission en cours, taux d'avancement et montants."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-lg border border-border p-1">
              <Button variant={view === "table" ? "secondary" : "ghost"} size="sm" onClick={() => setView("table")}>
                <Rows3 className="size-4" /> Tableau
              </Button>
              <Button variant={view === "cards" ? "secondary" : "ghost"} size="sm" onClick={() => setView("cards")}>
                <LayoutGrid className="size-4" /> Cartes
              </Button>
              <Button variant={view === "map" ? "secondary" : "ghost"} size="sm" onClick={() => setView("map")}>
                <MapIcon className="size-4" /> Maps
              </Button>
            </div>
            <Button onClick={openCreate}>
              <Plus className="size-4" /> Nouveau projet
            </Button>
          </>
        }
      />

      <Panel title={`${rows.length} missions`} description="Portefeuille Archimed" bodyClassName="p-0">
        <div className="grid gap-3 border-b border-border p-4 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un code, un intitulé, un maître d'ouvrage…"
              className="pl-9"
            />
          </div>
          <Select value={mission} onValueChange={setMission}>
            <SelectTrigger className="lg:w-44">
              <SelectValue placeholder="Mission" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes missions</SelectItem>
              <SelectItem value="A">Mission A — étude</SelectItem>
              <SelectItem value="B">Mission B — suivi</SelectItem>
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="lg:w-44">
              <SelectValue placeholder="Phase" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes les phases</SelectItem>
              <SelectItem value="cadrage">Cadrage</SelectItem>
              <SelectItem value="conception">Conception</SelectItem>
              <SelectItem value="exécution">Exécution</SelectItem>
              <SelectItem value="livré">Livré</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {!projects ? (
          <div className="p-5">
            <CardsSkeleton count={3} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="Aucune mission"
            description="Aucun projet ne correspond à ces filtres. Modifiez la recherche ou la phase sélectionnée."
            action={
              <Button onClick={openCreate}>
                <Plus className="size-4" /> Créer un projet
              </Button>
            }
          />
        ) : view === "map" ? (
          mapReady ? (
            <Suspense fallback={<Skeleton className="h-[460px] w-full" />}>
              <PointsMap
                points={rows.flatMap((p) => {
                  const c = coordsFromLocation(p.location);
                  return c
                    ? [{ id: p.id, label: `${p.code} — ${p.name}`, sublabel: p.location, lat: c[0], lng: c[1] }]
                    : [];
                })}
                onSelect={(id) => setSelected(rows.find((r) => r.id === id) ?? null)}
              />
            </Suspense>
          ) : (
            <Skeleton className="h-[460px] w-full" />
          )
        ) : view === "table" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3 font-normal">Code</th>
                  <th className="px-5 py-3 font-normal">Mission</th>
                  <th className="px-5 py-3 font-normal">Lot</th>
                  <th className="px-5 py-3 font-normal">Intitulé du projet</th>
                  <th className="px-5 py-3 font-normal">Localisation</th>
                  <th className="px-5 py-3 font-normal">Maître d'ouvrage</th>
                  <th className="px-5 py-3 font-normal">Chef de projet</th>
                  <th className="px-5 py-3 font-normal">Mission en cours</th>
                  <th className="px-5 py-3 font-normal">Taux mission</th>
                  <th className="px-5 py-3 font-normal">Taux global</th>
                  <th className="px-5 py-3 font-normal">Prochain dépôt</th>
                  <th className="px-5 py-3 font-normal text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className="cursor-pointer transition-colors hover:bg-surface"
                  >
                    <td className="px-5 py-3 tabular-nums font-medium">{p.code}</td>
                    <td className="px-5 py-3">{p.mission}</td>
                    <td className="px-5 py-3 text-muted-foreground">{p.lot}</td>
                    <td className="max-w-[300px] px-5 py-3">
                      <span className="line-clamp-2">{p.name}</span>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{p.location}</td>
                    <td className="px-5 py-3">{p.owner}</td>
                    <td className="px-5 py-3">{p.manager}</td>
                    <td className="max-w-[180px] px-5 py-3 text-xs text-muted-foreground">
                      <span className="line-clamp-2">{p.currentMission}</span>
                    </td>
                    <td className="px-5 py-3 tabular-nums">{pct(p.missionRate)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <Progress value={p.globalRate * 100} className="w-16" />
                        <span className="tabular-nums text-xs">{pct(p.globalRate)}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 tabular-nums text-muted-foreground">{p.nextDeposit}</td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(p);
                        }}
                      >
                        <Pencil className="size-3.5" /> Modifier
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-5 p-5 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((p) => (
              <article key={p.id} className="surface-panel group overflow-hidden transition-shadow hover:shadow-[var(--shadow-lift)]">
                <button onClick={() => setSelected(p)} className="block w-full text-left">
                  <div className="relative h-36 overflow-hidden">
                  <img
                    src={p.image}
                    alt={p.name}
                    className="size-full object-cover transition-transform duration-700 group-hover:scale-105"
                    loading="lazy"
                  />
                  <span className="absolute left-3 top-3 rounded-md bg-background/90 px-2 py-0.5 text-xs tabular-nums backdrop-blur">
                    {p.code} · Mission {p.mission}
                  </span>
                  </div>
                  <div className="space-y-3 p-5">
                  <h3 className="text-display text-base leading-snug">{p.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {p.owner} · {p.location}
                  </p>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={p.status} />
                    <PriorityTag priority={p.priority} />
                  </div>
                  <Progress value={p.globalRate * 100} />
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Taux global</span>
                    <span className="tabular-nums">{pct(p.globalRate)}</span>
                  </div>
                  </div>
                </button>
                <div className="border-t border-border px-5 py-3 text-right">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                    <Pencil className="size-3.5" /> Modifier
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="text-display text-xl leading-snug">{selected.name}</DialogTitle>
                <DialogDescription>
                  Code {selected.code} · Mission {selected.mission} · Lot {selected.lot}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <p className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">Identification</p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["Code", String(selected.code)],
                    ["Mission", selected.mission],
                    ["Lot / Bloc / Douerates", selected.lot],
                    ["Intitulé du projet", selected.name],
                    ["Localisation", selected.location],
                    ["Maître d'ouvrage", selected.owner],
                    ["Chef de projet", selected.manager],
                    ["Date ODS", selected.odsDate],
                  ].map(([label, value]) => (
                    <div key={label}><dt className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">{label}</dt><dd className="mt-1 text-sm">{value || "—"}</dd></div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <p className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">Avancement au dernier point</p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["Mission en cours", selected.currentMission],
                    ["Taux mission en cours", pct(selected.missionRate)],
                    ["Taux global projet", pct(selected.globalRate)],
                    ["Taux global précédent", pct(selected.previousGlobalRate ?? 0)],
                    ["Progress du mois", String(selected.monthProgress ?? 0)],
                    ["Prochain dépôt", selected.nextDeposit],
                  ].map(([label, value]) => (
                    <div key={label}><dt className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">{label}</dt><dd className="mt-1 text-sm">{value || "—"}</dd></div>
                  ))}
                </div>
                <Progress value={selected.globalRate * 100} className="mt-4" />
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <p className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">Objectif du prochain point</p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ["Date objectif", selected.objectiveDate],
                    ["Mission", selected.objectiveMission],
                    ["Taux mission", pct(selected.objectiveMissionRate ?? 0)],
                    ["Taux global", pct(selected.objectiveGlobalRate ?? 0)],
                    ["Progression globale nécessaire", pct(selected.requiredGlobalProgress ?? 0)],
                  ].map(([label, value]) => (
                    <div key={label}><dt className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">{label}</dt><dd className="mt-1 text-sm">{value || "—"}</dd></div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <p className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">Montants</p>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  {[
                    ["Montant du contrat HT", currency(selected.budget)],
                    ["Réalisé dans le mois", currency(selected.monthDone)],
                    ["Prévisionnel du mois prochain", currency(selected.nextMonth)],
                  ].map(([label, value]) => (
                    <div key={label}><dt className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">{label}</dt><dd className="mt-1 text-sm">{value}</dd></div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border p-4">
                <p className="text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">Observations</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{selected.observations || "Aucune observation."}</p>
              </div>
              <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                {canDelete ? (
                  <Button
                    variant="destructive"
                    disabled={deleteProject.isPending}
                    onClick={async () => {
                      if (!selected) return;
                      const confirmed = window.confirm(
                        "Supprimer définitivement le projet « " + selected.name + " » ? Cette action est irréversible.",
                      );
                      if (!confirmed) return;
                      try {
                        await deleteProject.mutateAsync({ project: selected });
                        setSelected(null);
                      } catch (error) {
                        window.alert(error instanceof Error ? error.message : "Impossible de supprimer le projet.");
                      }
                    }}
                  >
                    <Trash2 className="size-4" />
                    {deleteProject.isPending ? "Suppression…" : "Supprimer"}
                  </Button>
                ) : <span />}
                <Button onClick={() => openEdit(selected)}>
                  <Pencil className="size-4" /> Modifier ce projet
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ProjectDialog project={editing} open={formOpen} onOpenChange={setFormOpen} />
      <Panel
        title="Historique des projets"
        description="Créations et modifications de missions, taux d'avancement et honoraires."
      >
        <ChangeTimeline scope="projet" emptyHint="Modifiez un projet pour alimenter le journal." />
      </Panel>

    </div>
  );
}

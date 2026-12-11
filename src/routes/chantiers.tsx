import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, HardHat, LayoutGrid, Map as MapIcon, MapPin, Pencil, Plus, Search, Trash2, UserRound } from "lucide-react";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";

import { SiteDialog } from "@/components/forms/SiteDialog";
import { CardsSkeleton, EmptyState, PageHeader, Panel, PriorityTag, Progress, StatusBadge } from "@/components/kit";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChangeTimeline } from "@/components/kit/history";
import { matches } from "@/lib/search";
import { initials } from "@/data/demo";
import { useEmployees } from "@/data/hooks";
import { useDeleteSite, useManagedSites } from "@/data/siteActions";
import { useAuth } from "@/lib/auth";
import type { Site } from "@/data/types";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

const PointsMap = lazy(() => import("@/components/map/PointsMap"));

export const Route = createFileRoute("/chantiers")({
  head: () => ({
    meta: [
      { title: "Chantiers — ArchiPoint" },
      { name: "description", content: "Suivi des chantiers : responsable, équipe affectée, localisation, avancement et priorité." },
      { property: "og:title", content: "Chantiers — ArchiPoint" },
      { property: "og:description", content: "Suivi des chantiers : responsable, équipe affectée, localisation, avancement et priorité." },
      { property: "og:url", content: "/chantiers" },
    ],
    links: [{ rel: "canonical", href: "/chantiers" }],
  }),
  component: Page,
});

function Page() {
  const { data: sites } = useManagedSites();
  const { data: employees } = useEmployees();
  const { user, can } = useAuth();
  const deleteSite = useDeleteSite();
  const canWrite = can("write");
  const canDelete = can("admin");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState<Site | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [view, setView] = useState<"cards" | "map">("cards");
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => setMapReady(true), []);

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(site: Site) {
    setEditing(site);
    setFormOpen(true);
  }

  function remove(site: Site) {
    if (!window.confirm(`Supprimer le chantier « ${site.name} » ? Cette action sera enregistrée dans l'historique.`)) return;
    deleteSite.mutate({ site, user: user?.name }, {
      onSuccess: () => toast.success("Chantier supprimé", { description: site.name }),
      onError: (error) => toast.error("Suppression du chantier impossible", { description: error instanceof Error ? error.message : "Vérifie les droits Firestore et réessaie." }),
    });
  }

  const filtered = useMemo(
    () => (sites ?? []).filter((s) =>
      (status === "all" || s.status === status) &&
      matches(query, s.name, s.city, s.country, s.manager, s.status, s.priority),
    ),
    [sites, query, status],
  );

  const stats = useMemo(() => ({
    total: sites?.length ?? 0,
    active: sites?.filter((s) => s.status === "active").length ?? 0,
    critical: sites?.filter((s) => s.priority === "critique").length ?? 0,
    average: sites?.length ? Math.round(sites.reduce((sum, s) => sum + s.progress, 0) / sites.length) : 0,
  }), [sites]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Terrain"
        title="Chantiers"
        description="Suivi des chantiers : responsable, équipe affectée, localisation, avancement et priorité."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-lg border border-border p-1">
              <Button variant={view === "cards" ? "secondary" : "ghost"} size="sm" onClick={() => setView("cards")}><LayoutGrid className="size-4" /> Cartes</Button>
              <Button variant={view === "map" ? "secondary" : "ghost"} size="sm" onClick={() => setView("map")}><MapIcon className="size-4" /> Carte</Button>
            </div>
            {canWrite && <Button onClick={openCreate}><Plus className="size-4" /> Nouveau chantier</Button>}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Chantiers" value={stats.total} />
        <Stat label="Actifs" value={stats.active} />
        <Stat label="Priorité critique" value={stats.critical} />
        <Stat label="Avancement moyen" value={`${stats.average} %`} />
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un chantier, une ville, un responsable…" className="pl-9" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-48"><SelectValue placeholder="Statut" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les statuts</SelectItem>
            <SelectItem value="study">Étude</SelectItem>
            <SelectItem value="active">Actif</SelectItem>
            <SelectItem value="paused">Suspendu</SelectItem>
            <SelectItem value="delivered">Livré</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {view === "map" ? (
        <Panel title="Implantation des chantiers" description="Zones de géorepérage sur OpenStreetMap" bodyClassName="p-0 overflow-hidden rounded-b-xl">
          {!sites || !mapReady ? <Skeleton className="h-[460px] w-full" /> : (
            <Suspense fallback={<Skeleton className="h-[460px] w-full" />}>
              <PointsMap
                points={filtered.map((s) => {
                  const overdueDays = s.deliveryAt && new Date(s.deliveryAt).getTime() < Date.now() && s.progress < 100
                    ? Math.max(1, Math.floor((Date.now() - new Date(s.deliveryAt).getTime()) / 86400000))
                    : 0;
                  const mapStatus = s.status === "delivered" ? "delivered" : overdueDays > 0 ? "overdue" : s.status === "study" ? "planned" : s.priority === "critique" ? "at_risk" : "in_progress";
                  return { id: s.id, label: s.name, sublabel: `${s.city}, ${s.country}`, address: `${s.city}, ${s.country}`, lat: s.lat, lng: s.lng, radius: s.radius, progress: s.progress, overdueDays, teamCount: new Set([...(s.team ?? []), ...(employees ?? []).filter((e) => e.site?.trim().toLowerCase() === s.name.trim().toLowerCase()).map((e) => e.id)]).size, teamMembers: Array.from(new Map([...(s.team ?? []).map((id) => { const employee = (employees ?? []).find((e) => e.id === id); return employee ? [employee.id, `${employee.firstName} ${employee.lastName}`.trim()] as const : null; }).filter((entry): entry is readonly [string, string] => entry !== null), ...(employees ?? []).filter((e) => e.site?.trim().toLowerCase() === s.name.trim().toLowerCase()).map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()] as const)]).values()), status: mapStatus };
                })}
                onSelect={(id) => {
                  const selectedSite = (sites ?? []).find((item) => item.id === id);
                  if (!selectedSite) {
                    toast.error("Chantier introuvable", { description: "Actualisez la page puis réessayez." });
                    return;
                  }
                  setEditing({ ...selectedSite });
                  setFormOpen(false);
                  window.requestAnimationFrame(() => setFormOpen(true));
                }}
              />
            </Suspense>
          )}
        </Panel>
      ) : !sites ? (
        <CardsSkeleton count={6} />
      ) : filtered.length === 0 ? (
        <Panel>
          <EmptyState icon={HardHat} title="Aucun chantier" description="Aucun chantier ne correspond à cette recherche. Réinitialisez les filtres pour afficher l'ensemble des opérations." action={canWrite ? <Button onClick={openCreate}><Plus className="size-4" /> Créer un chantier</Button> : undefined} />
        </Panel>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => {
            const team = (employees ?? []).filter((e) => s.team.includes(e.id));
            return (
              <article key={s.id} className="surface-panel group overflow-hidden transition-shadow hover:shadow-[var(--shadow-lift)]">
                <div className="relative h-40 overflow-hidden">
                  <img src={s.image} alt={`Chantier ${s.name}`} className="size-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                  <div className="absolute left-3 top-3 flex gap-2"><StatusBadge status={s.status} className="bg-background/90 backdrop-blur" /><PriorityTag priority={s.priority} /></div>
                </div>
                <div className="space-y-4 p-5">
                  <div><h3 className="text-display text-lg leading-tight">{s.name}</h3><p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="size-3.5" /> {s.city}, {s.country} · rayon {s.radius} m</p></div>
                  <div><div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Avancement</span><span className="tabular-nums">{s.progress} %</span></div><Progress value={s.progress} className="mt-2" /></div>
                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <div><dt className="flex items-center gap-1.5 text-muted-foreground"><UserRound className="size-3.5" /> Responsable</dt><dd className="mt-1 truncate">{s.manager || "Non défini"}</dd></div>
                    <div><dt className="flex items-center gap-1.5 text-muted-foreground"><CalendarClock className="size-3.5" /> Livraison</dt><dd className="mt-1 tabular-nums">{new Date(s.deliveryAt).toLocaleDateString("fr-FR")}</dd></div>
                  </dl>
                  <div className="flex items-center gap-2 border-t border-border pt-4">
                    <div className="flex -space-x-2">{team.slice(0, 5).map((e) => <Avatar key={e.id} className="size-7 border-2 border-card"><AvatarImage src={e.photo} alt="" /><AvatarFallback>{initials(e.firstName, e.lastName)}</AvatarFallback></Avatar>)}</div>
                    <span className="text-xs text-muted-foreground">{team.length} affectés</span>
                    <div className="ml-auto flex items-center gap-1">
                      {canWrite && <Button variant="ghost" size="sm" onClick={() => openEdit(s)}><Pencil className="size-3.5" /> Modifier</Button>}
                      {canDelete && <Button variant="ghost" size="icon" aria-label={`Supprimer ${s.name}`} title="Supprimer" disabled={deleteSite.isPending} onClick={() => remove(s)}><Trash2 className="size-3.5 text-destructive" /></Button>}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <SiteDialog site={editing} open={formOpen} onOpenChange={setFormOpen} />
      <Panel title="Historique des chantiers" description="Ouvertures, affectations d'équipe, géorepérage et avancement.">
        <ChangeTimeline scope="chantier" emptyHint="Modifiez un chantier pour alimenter le journal." />
      </Panel>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="surface-panel p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p></div>;
}

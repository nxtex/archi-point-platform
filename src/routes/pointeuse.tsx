import { createFileRoute } from "@tanstack/react-router";
import { Crosshair, LogIn, LogOut, MapPin, ShieldCheck, ShieldAlert } from "lucide-react";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { usePunches, useSites } from "@/data/hooks";
import type { PunchEntry } from "@/data/types";
import { useSettings } from "@/lib/settings";

const SiteMap = lazy(() => import("@/components/map/SiteMap"));

export const Route = createFileRoute("/pointeuse")({
  head: () => ({
    meta: [
      { title: "Géo-pointeuse — ArchiPoint." },
      { name: "description", content: "Pointage GPS avec rayon autorisé, validation de position et historique." },
      { property: "og:title", content: "Géo-pointeuse — ArchiPoint." },
      { property: "og:description", content: "Pointage GPS avec rayon autorisé, validation de position et historique." },
      { property: "og:url", content: "/pointeuse" },
    ],
    links: [{ rel: "canonical", href: "/pointeuse" }],
  }),
  component: Page,
});

function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function Page() {
  const { data: sites } = useSites();
  const { data: history } = usePunches();
  const { settings } = useSettings();
  const [mounted, setMounted] = useState(false);
  const [siteId, setSiteId] = useState<string>("");
  const [position, setPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [punches, setPunches] = useState<PunchEntry[]>([]);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (history) setPunches(history);
  }, [history]);
  useEffect(() => {
    if (sites?.length && !siteId) setSiteId(sites[0]!.id);
  }, [sites, siteId]);

  const active = useMemo(() => sites?.find((s) => s.id === siteId) ?? sites?.[0] ?? null, [sites, siteId]);

  const distance = active && position ? distanceMeters(position, active) : null;
  const inside = distance !== null && active ? distance <= active.radius : false;

  function locate() {
    if (!navigator.geolocation) {
      toast.error("Géolocalisation indisponible sur cet appareil");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        toast.success("Position détectée");
      },
      () => {
        setLocating(false);
        if (active) {
          setPosition({ lat: active.lat + 0.0004, lng: active.lng - 0.0003, accuracy: 18 });
          toast.info("Position simulée (autorisation refusée)", { description: active.name });
        } else {
          toast.error("Position introuvable");
        }
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function punch(kind: PunchEntry["kind"]) {
    if (!active || !position) {
      toast.error("Détectez d'abord votre position");
      return;
    }
    if (!inside && settings.geofenceRequired) {
      toast.error("Pointage refusé — hors zone autorisée", {
        description: `${distance} m du centre · rayon autorisé ${active.radius} m. Le contrôle GPS obligatoire est activé.`,
      });
      return;
    }
    const entry: PunchEntry = {
      id: `punch-live-${Date.now()}`,
      kind,
      at: new Date().toISOString(),
      site: active.name,
      accuracy: position.accuracy,
      inside,
    };
    setPunches((prev) => [entry, ...prev]);
    if (inside) toast.success(`${kind === "arrivée" ? "Arrivée" : "Départ"} enregistré`, { description: active.name });
    else
      toast.warning("Pointage hors zone", {
        description: `${distance} m du centre · rayon autorisé ${active.radius} m — validation RH requise`,
      });
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Terrain"
        title="Géo-pointeuse"
        description="Pointage GPS avec rayon autorisé par chantier, validation de position et historique horodaté."
        actions={
          <Button variant="outline" onClick={locate} disabled={locating}>
            <Crosshair className="size-4" /> {locating ? "Localisation…" : "Détecter ma position"}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel
          title="Carte des zones autorisées"
          description="OpenStreetMap · rayon de tolérance par chantier"
          className="self-start"
          bodyClassName="p-0 overflow-hidden rounded-b-xl"
        >
          {!mounted || !active ? (
            <Skeleton className="h-[420px] w-full" />
          ) : (
            <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
              <SiteMap
                points={(sites ?? []).map((s) => ({
                  id: s.id,
                  name: s.name,
                  city: s.city,
                  lat: s.lat,
                  lng: s.lng,
                  radius: s.radius,
                }))}
                active={{
                  id: active.id,
                  name: active.name,
                  city: active.city,
                  lat: active.lat,
                  lng: active.lng,
                  radius: active.radius,
                }}
                position={position}
              />
            </Suspense>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel title="Pointer" description="Sélectionnez le chantier concerné">
            <div className="space-y-4">
              <Select value={siteId} onValueChange={setSiteId}>
                <SelectTrigger aria-label="Chantier">
                  <SelectValue placeholder="Chantier" />
                </SelectTrigger>
                <SelectContent>
                  {(sites ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} — {s.city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="rounded-lg border border-border bg-surface p-4 text-sm">
                {position ? (
                  <div className="space-y-2">
                    <p className="flex items-center gap-2">
                      {inside ? (
                        <ShieldCheck className="size-4 text-success" />
                      ) : (
                        <ShieldAlert className="size-4 text-destructive" />
                      )}
                      <span className={inside ? "text-success" : "text-destructive"}>
                        {inside ? "Dans la zone autorisée" : "Hors zone autorisée"}
                      </span>
                    </p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      Distance {distance} m · rayon {active?.radius} m · précision ±{position.accuracy} m
                    </p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {position.lat.toFixed(5)}, {position.lng.toFixed(5)}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Aucune position détectée. Lancez la détection pour activer le pointage.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Button onClick={() => punch("arrivée")} disabled={!position}>
                  <LogIn className="size-4" /> Arrivée
                </Button>
                <Button variant="outline" onClick={() => punch("départ")} disabled={!position}>
                  <LogOut className="size-4" /> Départ
                </Button>
              </div>
            </div>
          </Panel>

          <Panel title="Historique" description="Derniers pointages" bodyClassName="p-0">
            {!history ? (
              <div className="p-5">
                <TableSkeleton rows={5} cols={3} />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {punches.slice(0, 8).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-sm">
                        <MapPin className="size-3.5 text-muted-foreground" />
                        {p.kind === "arrivée" ? "Arrivée" : "Départ"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {p.site} · {new Date(p.at).toLocaleString("fr-FR")} · ±{p.accuracy} m
                      </span>
                    </span>
                    <Badge variant={p.inside ? "secondary" : "destructive"}>{p.inside ? "Validé" : "Hors zone"}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
import { Crosshair, Loader2, MapPin, Search } from "lucide-react";
import { Suspense, lazy, useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ImageField } from "@/components/forms/ImageField";
import { searchAddress, type GeoResult } from "@/lib/geo";

import { Field, FormWizard, type WizardStep } from "@/components/forms/FormWizard";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ARCHI_IMAGES, initials } from "@/data/demo";
import { useEmployees, useSaveEmployee, useSaveSite } from "@/data/hooks";
import { newId } from "@/data/store";
import type { Site } from "@/data/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

const LocationPicker = lazy(() => import("@/components/map/LocationPicker"));

function blank(radius: number): Site {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: newId("site"),
    name: "",
    city: "",
    country: "Algérie",
    image: ARCHI_IMAGES.siteWork,
    manager: "",
    team: [],
    progress: 0,
    status: "study",
    priority: "normale",
    lat: 36.7538,
    lng: 3.0588,
    radius,
    startedAt: today,
    deliveryAt: today,
  };
}

export function SiteDialog({
  site,
  open,
  onOpenChange,
}: {
  site?: Site | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveSite();
  const saveEmployee = useSaveEmployee();
  const { data: employees } = useEmployees();
  const { user } = useAuth();
  const { settings } = useSettings();
  const [form, setForm] = useState<Site>(() => site ?? blank(settings.defaultRadius));
  const [address, setAddress] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => setMapReady(true), []);

  async function lookup() {
    if (address.trim().length < 3) {
      toast.error("Saisissez au moins 3 caractères");
      return;
    }
    setSearching(true);
    try {
      const found = await searchAddress(address);
      setResults(found);
      if (found.length === 0) toast.info("Aucune adresse trouvée");
    } catch {
      toast.error("Recherche d'adresse indisponible");
    } finally {
      setSearching(false);
    }
  }

  function applyResult(result: GeoResult) {
    setForm((prev) => ({
      ...prev,
      lat: Number(result.lat.toFixed(6)),
      lng: Number(result.lng.toFixed(6)),
      city: prev.city || (result.label.split(",")[0] ?? prev.city),
    }));
    setResults([]);
    setAddress(result.label);
    toast.success("Position appliquée");
  }

  function useMyPosition() {
    if (!navigator.geolocation) {
      toast.error("Géolocalisation indisponible");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        }));
        toast.success("Position actuelle utilisée");
      },
      () => toast.error("Position introuvable"),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  useEffect(() => {
    if (open) setForm(site ? { ...site } : blank(settings.defaultRadius));
  }, [open, site, settings.defaultRadius]);

  function set<K extends keyof Site>(key: K, value: Site[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function submit() {
    if (!form.name.trim()) {
      toast.error("Le nom du chantier est obligatoire");
      return;
    }
    save.mutate(
      { next: form, previous: site ?? null, user: user?.name },
      {
        onSuccess: async () => {
          // Synchronise le rattachement des collaborateurs au chantier.
          const updates = (employees ?? [])
            .filter((e) => {
              const assigned = form.team.includes(e.id);
              return (assigned && e.site !== form.name) || (!assigned && site?.name === form.name && e.site === form.name);
            })
            .map((e) => saveEmployee.mutateAsync({
              next: { ...e, site: form.team.includes(e.id) ? form.name : "" },
              previous: e,
              user: user?.name,
            }));
          try {
            await Promise.all(updates);
            toast.success(site ? "Chantier mis à jour" : "Chantier créé", { description: form.name });
            onOpenChange(false);
          } catch {
            toast.error("Le chantier a été enregistré, mais la synchronisation de l'équipe a échoué.");
          }
        },
      },
    );
  }

  function toggleMember(id: string) {
    setForm((prev) => ({
      ...prev,
      team: prev.team.includes(id) ? prev.team.filter((x) => x !== id) : [...prev.team, id],
    }));
  }

  const steps: WizardStep[] = [
    {
      key: "identite",
      label: "Identité du chantier",
      hint: "Nom, ville et responsable de l'opération sur le terrain.",
      content: (
        <>
          <Field label="Nom du chantier" htmlFor="s-name" full>
            <Input id="s-name" value={form.name} onChange={(e) => set("name", e.target.value)} required />
          </Field>
          <Field label="Ville" htmlFor="s-city">
            <Input id="s-city" value={form.city} onChange={(e) => set("city", e.target.value)} />
          </Field>
          <Field label="Pays" htmlFor="s-country">
            <Input id="s-country" value={form.country} onChange={(e) => set("country", e.target.value)} />
          </Field>
          <Field label="Responsable" htmlFor="s-manager" full>
            <Input id="s-manager" value={form.manager} onChange={(e) => set("manager", e.target.value)} />
          </Field>
          <ImageField
            label="Visuel du chantier"
            value={form.image}
            onChange={(v) => set("image", v)}
            hint="Photo prise sur place ou lien vers une image."
          />
        </>
      ),
    },
    {
      key: "planning",
      label: "Planning et statut",
      hint: "Dates clés, avancement des travaux et niveau de priorité.",
      content: (
        <>
          <Field label="Statut">
            <Select value={form.status} onValueChange={(v) => set("status", v as Site["status"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="study">Étude</SelectItem>
                <SelectItem value="active">Actif</SelectItem>
                <SelectItem value="paused">Suspendu</SelectItem>
                <SelectItem value="delivered">Livré</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Priorité">
            <Select value={form.priority} onValueChange={(v) => set("priority", v as Site["priority"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["basse", "normale", "haute", "critique"].map((p) => (
                  <SelectItem key={p} value={p}>
                    {p.charAt(0).toUpperCase() + p.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Avancement (%)" htmlFor="s-progress">
            <Input
              id="s-progress"
              type="number"
              min={0}
              max={100}
              value={form.progress}
              onChange={(e) => set("progress", Number(e.target.value))}
            />
          </Field>
          <Field label="Démarrage" htmlFor="s-start">
            <Input
              id="s-start"
              type="date"
              value={form.startedAt.slice(0, 10)}
              onChange={(e) => set("startedAt", e.target.value)}
            />
          </Field>
          <Field label="Livraison" htmlFor="s-delivery">
            <Input
              id="s-delivery"
              type="date"
              value={form.deliveryAt.slice(0, 10)}
              onChange={(e) => set("deliveryAt", e.target.value)}
            />
          </Field>
        </>
      ),
    },
    {
      key: "geo",
      label: "Géorepérage",
      hint: "Placez le chantier sur la carte ou saisissez une adresse : la géo-pointeuse valide les pointages dans ce rayon.",
      content: (
        <>
          <div className="space-y-3 sm:col-span-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Adresse, quartier ou ville (ex. Casbah, Alger)"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void lookup();
                  }
                }}
              />
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={() => void lookup()}>
                  {searching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                  Chercher
                </Button>
                <Button type="button" variant="ghost" className="min-h-11" onClick={useMyPosition}>
                  <Crosshair className="size-4" /> Ma position
                </Button>
              </div>
            </div>
            {results.length > 0 && (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {results.map((r) => (
                  <li key={`${r.lat}-${r.lng}`}>
                    <button
                      type="button"
                      onClick={() => applyResult(r)}
                      className="flex min-h-11 w-full items-start gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-surface"
                    >
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      <span className="min-w-0">{r.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="overflow-hidden rounded-xl border border-border">
              {mapReady ? (
                <Suspense fallback={<div className="h-[320px] w-full animate-pulse bg-surface" />}>
                  <LocationPicker
                    lat={form.lat}
                    lng={form.lng}
                    radius={form.radius}
                    onPick={(lat, lng) => setForm((prev) => ({ ...prev, lat, lng }))}
                  />
                </Suspense>
              ) : (
                <div className="h-[320px] w-full animate-pulse bg-surface" />
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Touchez la carte ou déplacez le repère pour ajuster la position exacte du chantier.
            </p>
          </div>
          <Field label="Latitude" htmlFor="s-lat">
            <Input
              id="s-lat"
              type="number"
              step="0.0001"
              value={form.lat}
              onChange={(e) => set("lat", Number(e.target.value))}
            />
          </Field>
          <Field label="Longitude" htmlFor="s-lng">
            <Input
              id="s-lng"
              type="number"
              step="0.0001"
              value={form.lng}
              onChange={(e) => set("lng", Number(e.target.value))}
            />
          </Field>
          <Field
            label="Rayon autorisé (m)"
            htmlFor="s-radius"
            full
            hint={`Par défaut ${settings.defaultRadius} m selon les paramètres de l'agence.`}
          >
            <Input
              id="s-radius"
              type="number"
              min={20}
              value={form.radius}
              onChange={(e) => set("radius", Number(e.target.value))}
            />
          </Field>
          <div className="rounded-xl border border-border bg-surface p-4 text-xs text-muted-foreground sm:col-span-2">
            Un pointage effectué au-delà de {form.radius} m du point {form.lat.toFixed(4)},{" "}
            {form.lng.toFixed(4)} sera signalé comme hors zone.
          </div>
        </>
      ),
    },

    {
      key: "equipe",
      label: "Équipe affectée",
      hint: "Les collaborateurs cochés sont rattachés automatiquement à ce chantier.",
      content: (
        <div className="sm:col-span-2">
          <p className="mb-2 text-sm font-medium">{form.team.length} collaborateur(s) sélectionné(s)</p>
          <div className="max-h-[46vh] space-y-1 overflow-y-auto rounded-xl border border-border p-2">
            {(employees ?? []).map((e) => {
              const checked = form.team.includes(e.id);
              return (
                <button
                  type="button"
                  key={e.id}
                  onClick={() => toggleMember(e.id)}
                  aria-pressed={checked}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-surface",
                    checked && "bg-primary-soft",
                  )}
                >
                  <Checkbox checked={checked} className="pointer-events-none" />
                  <Avatar className="size-8">
                    <AvatarImage src={e.photo} alt="" />
                    <AvatarFallback>{initials(e.firstName, e.lastName)}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">
                      {e.firstName} {e.lastName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {e.role} · {e.site || "non affecté"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ),
    },
  ];

  return (
    <FormWizard
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Terrain"
      title={site ? "Modifier le chantier" : "Nouveau chantier"}
      description="Identité, planning, zone de géorepérage et équipe affectée au chantier."
      steps={steps}
      submitLabel={site ? "Enregistrer les modifications" : "Créer le chantier"}
      pending={save.isPending}
      onSubmit={submit}
      aside={
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs font-medium">{form.name || "Chantier sans nom"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {form.city || "Ville —"} · {form.team.length} collaborateur(s)
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Rayon {form.radius} m</p>
        </div>
      }
    />
  );
}

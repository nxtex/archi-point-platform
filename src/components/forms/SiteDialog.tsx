import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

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
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ARCHI_IMAGES } from "@/data/demo";
import { useSaveSite } from "@/data/hooks";
import { newId } from "@/data/store";
import type { Site } from "@/data/types";

function blank(): Site {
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
    radius: 120,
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
  const [form, setForm] = useState<Site>(() => site ?? blank());

  useEffect(() => {
    if (open) setForm(site ? { ...site } : blank());
  }, [open, site]);

  function set<K extends keyof Site>(key: K, value: Site[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error("Le nom du chantier est obligatoire");
      return;
    }
    save.mutate(form, {
      onSuccess: () => {
        toast.success(site ? "Chantier mis à jour" : "Chantier créé", { description: form.name });
        onOpenChange(false);
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{site ? "Modifier le chantier" : "Nouveau chantier"}</DialogTitle>
          <DialogDescription>
            Coordonnées GPS et rayon de tolérance utilisés par la géo-pointeuse.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="s-name">Nom du chantier</Label>
            <Input id="s-name" value={form.name} onChange={(e) => set("name", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-city">Ville</Label>
            <Input id="s-city" value={form.city} onChange={(e) => set("city", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-country">Pays</Label>
            <Input id="s-country" value={form.country} onChange={(e) => set("country", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-manager">Responsable</Label>
            <Input id="s-manager" value={form.manager} onChange={(e) => set("manager", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Statut</Label>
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
          </div>
          <div className="space-y-2">
            <Label>Priorité</Label>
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
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-progress">Avancement (%)</Label>
            <Input
              id="s-progress"
              type="number"
              min={0}
              max={100}
              value={form.progress}
              onChange={(e) => set("progress", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-lat">Latitude</Label>
            <Input
              id="s-lat"
              type="number"
              step="0.0001"
              value={form.lat}
              onChange={(e) => set("lat", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-lng">Longitude</Label>
            <Input
              id="s-lng"
              type="number"
              step="0.0001"
              value={form.lng}
              onChange={(e) => set("lng", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-radius">Rayon autorisé (m)</Label>
            <Input
              id="s-radius"
              type="number"
              min={20}
              value={form.radius}
              onChange={(e) => set("radius", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-start">Démarrage</Label>
            <Input
              id="s-start"
              type="date"
              value={form.startedAt.slice(0, 10)}
              onChange={(e) => set("startedAt", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-delivery">Livraison</Label>
            <Input
              id="s-delivery"
              type="date"
              value={form.deliveryAt.slice(0, 10)}
              onChange={(e) => set("deliveryAt", e.target.value)}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="s-img">Visuel (URL)</Label>
            <Input id="s-img" value={form.image} onChange={(e) => set("image", e.target.value)} />
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="size-4 animate-spin" /> : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
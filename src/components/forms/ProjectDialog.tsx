import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { ARCHI_IMAGES } from "@/data/demo";
import { useSaveProject } from "@/data/hooks";
import { newId } from "@/data/store";
import type { Project } from "@/data/types";
import { useAuth } from "@/lib/auth";

function blank(): Project {
  return {
    id: newId("prj"),
    code: 0,
    mission: "A",
    lot: "",
    location: "",
    owner: "",
    odsDate: new Date().toISOString().slice(0, 10),
    currentMission: "",
    missionRate: 0,
    globalRate: 0,
    nextDeposit: "",
    monthDone: 0,
    nextMonth: 0,
    observations: "",
    name: "",
    client: "",
    budget: 0,
    spent: 0,
    status: "cadrage",
    priority: "normale",
    manager: "",
    progress: 0,
    taskIds: [],
    dueAt: new Date().toISOString().slice(0, 10),
    image: ARCHI_IMAGES.plans,
  };
}

export function ProjectDialog({
  project,
  open,
  onOpenChange,
  trigger,
}: {
  project?: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode;
}) {
  const save = useSaveProject();
  const { user } = useAuth();
  const [form, setForm] = useState<Project>(() => project ?? blank());

  useEffect(() => {
    if (open) setForm(project ? { ...project } : blank());
  }, [open, project]);

  function set<K extends keyof Project>(key: K, value: Project[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error("L'intitulé du projet est obligatoire");
      return;
    }
    save.mutate(
      {
        next: { ...form, client: form.client || form.owner, progress: Math.round(form.globalRate * 100) },
        previous: project ?? null,
        user: user?.name,
      },
      {
        onSuccess: () => {
          toast.success(project ? "Projet mis à jour" : "Projet créé", { description: form.name });
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger}
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{project ? "Modifier le projet" : "Nouveau projet"}</DialogTitle>
          <DialogDescription>
            Renseignez la fiche mission : code, lot, maître d'ouvrage, avancement et montants.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="p-name">Intitulé du projet</Label>
            <Input id="p-name" value={form.name} onChange={(e) => set("name", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-code">Code</Label>
            <Input
              id="p-code"
              type="number"
              value={form.code}
              onChange={(e) => set("code", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-lot">Lot</Label>
            <Input id="p-lot" value={form.lot} onChange={(e) => set("lot", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Mission</Label>
            <Select value={form.mission} onValueChange={(v) => set("mission", v as Project["mission"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="A">Mission A — étude</SelectItem>
                <SelectItem value="B">Mission B — suivi</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Phase</Label>
            <Select value={form.status} onValueChange={(v) => set("status", v as Project["status"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cadrage">Cadrage</SelectItem>
                <SelectItem value="conception">Conception</SelectItem>
                <SelectItem value="exécution">Exécution</SelectItem>
                <SelectItem value="livré">Livré</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Priorité</Label>
            <Select value={form.priority} onValueChange={(v) => set("priority", v as Project["priority"])}>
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
            <Label htmlFor="p-loc">Localisation</Label>
            <Input id="p-loc" value={form.location} onChange={(e) => set("location", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-owner">Maître d'ouvrage</Label>
            <Input id="p-owner" value={form.owner} onChange={(e) => set("owner", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-manager">Chef de projet</Label>
            <Input id="p-manager" value={form.manager} onChange={(e) => set("manager", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-ods">Date ODS</Label>
            <Input id="p-ods" type="date" value={form.odsDate} onChange={(e) => set("odsDate", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-deposit">Prochain dépôt</Label>
            <Input
              id="p-deposit"
              value={form.nextDeposit}
              onChange={(e) => set("nextDeposit", e.target.value)}
              placeholder="APS, APD, dossier d'exécution…"
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="p-current">Mission en cours</Label>
            <Input
              id="p-current"
              value={form.currentMission}
              onChange={(e) => set("currentMission", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-mrate">Taux mission (%)</Label>
            <Input
              id="p-mrate"
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={Number((form.missionRate * 100).toFixed(1))}
              onChange={(e) => set("missionRate", Number(e.target.value) / 100)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-grate">Taux global (%)</Label>
            <Input
              id="p-grate"
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={Number((form.globalRate * 100).toFixed(1))}
              onChange={(e) => set("globalRate", Number(e.target.value) / 100)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-budget">Montant du contrat HT (DZD)</Label>
            <Input
              id="p-budget"
              type="number"
              min={0}
              value={form.budget}
              onChange={(e) => set("budget", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-month">Réalisé dans le mois (DZD)</Label>
            <Input
              id="p-month"
              type="number"
              min={0}
              value={form.monthDone}
              onChange={(e) => set("monthDone", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-next">Prévisionnel mois prochain (DZD)</Label>
            <Input
              id="p-next"
              type="number"
              min={0}
              value={form.nextMonth}
              onChange={(e) => set("nextMonth", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-due">Échéance</Label>
            <Input id="p-due" type="date" value={form.dueAt.slice(0, 10)} onChange={(e) => set("dueAt", e.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="p-obs">Observations</Label>
            <Textarea
              id="p-obs"
              rows={3}
              value={form.observations}
              onChange={(e) => set("observations", e.target.value)}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="p-img">Visuel (URL)</Label>
            <Input id="p-img" value={form.image} onChange={(e) => set("image", e.target.value)} />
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
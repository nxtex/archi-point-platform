import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { Field, FormWizard, type WizardStep } from "@/components/forms/FormWizard";
import { Input } from "@/components/ui/input";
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

  function submit() {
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

  const money = (value: number) => `${value.toLocaleString("fr-FR")} DZD`;

  const steps: WizardStep[] = [
    {
      key: "identite",
      label: "Identification",
      hint: "Intitulé, code interne, lot et localisation de l'opération.",
      content: (
        <>
          <Field label="Intitulé du projet" htmlFor="p-name" full>
            <Input id="p-name" value={form.name} onChange={(e) => set("name", e.target.value)} required />
          </Field>
          <Field label="Code" htmlFor="p-code">
            <Input
              id="p-code"
              type="number"
              value={form.code}
              onChange={(e) => set("code", Number(e.target.value))}
            />
          </Field>
          <Field label="Lot" htmlFor="p-lot">
            <Input id="p-lot" value={form.lot} onChange={(e) => set("lot", e.target.value)} />
          </Field>
          <Field label="Localisation" htmlFor="p-loc">
            <Input id="p-loc" value={form.location} onChange={(e) => set("location", e.target.value)} />
          </Field>
          <Field label="Maître d'ouvrage" htmlFor="p-owner">
            <Input id="p-owner" value={form.owner} onChange={(e) => set("owner", e.target.value)} />
          </Field>
          <Field label="Chef de projet" htmlFor="p-manager" full>
            <Input id="p-manager" value={form.manager} onChange={(e) => set("manager", e.target.value)} />
          </Field>
        </>
      ),
    },
    {
      key: "mission",
      label: "Mission et phase",
      hint: "Type de mission, phase d'avancement et priorité de production.",
      content: (
        <>
          <Field label="Mission">
            <Select value={form.mission} onValueChange={(v) => set("mission", v as Project["mission"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="A">Mission A — étude</SelectItem>
                <SelectItem value="B">Mission B — suivi</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Phase">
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
          </Field>
          <Field label="Priorité">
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
          </Field>
          <Field label="Date ODS" htmlFor="p-ods">
            <Input id="p-ods" type="date" value={form.odsDate} onChange={(e) => set("odsDate", e.target.value)} />
          </Field>
          <Field label="Mission en cours" htmlFor="p-current" full>
            <Input
              id="p-current"
              value={form.currentMission}
              onChange={(e) => set("currentMission", e.target.value)}
            />
          </Field>
          <Field label="Prochain dépôt" htmlFor="p-deposit" full hint="APS, APD, dossier d'exécution…">
            <Input
              id="p-deposit"
              value={form.nextDeposit}
              onChange={(e) => set("nextDeposit", e.target.value)}
            />
          </Field>
        </>
      ),
    },
    {
      key: "montants",
      label: "Montants et avancement",
      hint: "Taux d'avancement et montants contractuels du projet.",
      content: (
        <>
          <Field label="Taux mission (%)" htmlFor="p-mrate">
            <Input
              id="p-mrate"
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={Number((form.missionRate * 100).toFixed(1))}
              onChange={(e) => set("missionRate", Number(e.target.value) / 100)}
            />
          </Field>
          <Field label="Taux global (%)" htmlFor="p-grate" hint="Détermine l'avancement affiché sur la fiche projet.">
            <Input
              id="p-grate"
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={Number((form.globalRate * 100).toFixed(1))}
              onChange={(e) => set("globalRate", Number(e.target.value) / 100)}
            />
          </Field>
          <Field label="Montant du contrat HT" htmlFor="p-budget" hint={money(form.budget)}>
            <Input
              id="p-budget"
              type="number"
              min={0}
              value={form.budget}
              onChange={(e) => set("budget", Number(e.target.value))}
            />
          </Field>
          <Field label="Réalisé dans le mois" htmlFor="p-month" hint={money(form.monthDone)}>
            <Input
              id="p-month"
              type="number"
              min={0}
              value={form.monthDone}
              onChange={(e) => set("monthDone", Number(e.target.value))}
            />
          </Field>
          <Field label="Prévisionnel mois prochain" htmlFor="p-next" hint={money(form.nextMonth)}>
            <Input
              id="p-next"
              type="number"
              min={0}
              value={form.nextMonth}
              onChange={(e) => set("nextMonth", Number(e.target.value))}
            />
          </Field>
          <Field label="Échéance" htmlFor="p-due">
            <Input
              id="p-due"
              type="date"
              value={form.dueAt.slice(0, 10)}
              onChange={(e) => set("dueAt", e.target.value)}
            />
          </Field>
        </>
      ),
    },
    {
      key: "suivi",
      label: "Observations et visuel",
      hint: "Notes de suivi et image de couverture affichée sur la fiche.",
      content: (
        <>
          <Field label="Observations" htmlFor="p-obs" full>
            <Textarea
              id="p-obs"
              rows={5}
              value={form.observations}
              onChange={(e) => set("observations", e.target.value)}
            />
          </Field>
          <Field label="Visuel (URL)" htmlFor="p-img" full>
            <Input id="p-img" value={form.image} onChange={(e) => set("image", e.target.value)} />
          </Field>
          {form.image && (
            <div className="sm:col-span-2">
              <img
                src={form.image}
                alt=""
                className="aspect-video w-full rounded-xl border border-border object-cover"
              />
            </div>
          )}
        </>
      ),
    },
  ];

  return (
    <FormWizard
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Production"
      title={project ? "Modifier le projet" : "Nouveau projet"}
      description="Fiche mission complète : identification, phase, montants contractuels et suivi."
      steps={steps}
      submitLabel={project ? "Enregistrer les modifications" : "Créer le projet"}
      pending={save.isPending}
      onSubmit={submit}
      aside={
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs font-medium">{form.name || "Projet sans intitulé"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {form.lot || "Lot —"} · {form.location || "Localisation —"}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Avancement global {Math.round(form.globalRate * 100)} %
          </p>
        </div>
      }
    />
  );
}

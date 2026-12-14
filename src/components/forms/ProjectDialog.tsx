import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { ImageField } from "@/components/forms/ImageField";
import { Field, FormWizard, type WizardStep } from "@/components/forms/FormWizard";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ARCHI_IMAGES } from "@/data/demo";
import { useSaveFirestoreProject } from "@/data/firebaseHooks";
import { newId } from "@/data/store";
import type { Project } from "@/data/types";
import { useAuth } from "@/lib/auth";

function blank(): Project {
  const today = new Date().toISOString().slice(0, 10);
  return { id: newId("prj"), code: 0, mission: "A", lot: "", location: "", owner: "", odsDate: today, currentMission: "", missionRate: 0, globalRate: 0, nextDeposit: "", previousGlobalRate: 0, monthProgress: 0, objectiveDate: today, objectiveMission: "", objectiveMissionRate: 0, objectiveGlobalRate: 0, requiredGlobalProgress: 0, monthDone: 0, nextMonth: 0, observations: "", name: "", client: "", budget: 0, spent: 0, status: "cadrage", priority: "normale", manager: "", progress: 0, taskIds: [], dueAt: today, image: ARCHI_IMAGES.plans };
}

const clampPercent = (value: number) => Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
const normalizeRate = (value: number) => clampPercent(value * 100) / 100;
const normalizePercentInput = (value: number) => clampPercent(value) / 100;

export function ProjectDialog({ project, open, onOpenChange }: { project?: Project | null; open: boolean; onOpenChange: (open: boolean) => void; trigger?: ReactNode }) {
  const save = useSaveFirestoreProject();
  const { user } = useAuth();
  const [form, setForm] = useState<Project>(() => project ?? blank());
  useEffect(() => { if (open) setForm(project ? { ...project } : blank()); }, [open, project]);
  function set<K extends keyof Project>(key: K, value: Project[K]) { setForm((prev) => ({ ...prev, [key]: value })); }
  function submit() {
    const name = form.name.trim(), location = form.location.trim(), owner = form.owner.trim(), manager = form.manager.trim();
    const missionRate = normalizeRate(form.missionRate), globalRate = normalizeRate(form.globalRate), previousGlobalRate = normalizeRate(form.previousGlobalRate ?? 0), objectiveMissionRate = normalizeRate(form.objectiveMissionRate ?? 0), objectiveGlobalRate = normalizeRate(form.objectiveGlobalRate ?? 0), requiredGlobalProgress = normalizeRate(form.requiredGlobalProgress ?? 0), monthProgress = Math.max(0, Number.isFinite(form.monthProgress) ? (form.monthProgress ?? 0) : 0);
    const budget = Math.max(0, Number.isFinite(form.budget) ? form.budget : 0), monthDone = Math.max(0, Number.isFinite(form.monthDone) ? form.monthDone : 0), nextMonth = Math.max(0, Number.isFinite(form.nextMonth) ? form.nextMonth : 0), dueAt = form.dueAt.slice(0, 10);
    if (!name) { toast.error("L'intitulé du projet est obligatoire"); return; }
    if (!location) { toast.error("La localisation du projet est obligatoire"); return; }
    if (!owner) { toast.error("Le maître d'ouvrage est obligatoire"); return; }
    if (!manager) { toast.error("Le chef de projet est obligatoire"); return; }
    if (form.status !== "livré" && dueAt && form.odsDate && dueAt < form.odsDate) { toast.error("L'échéance ne peut pas précéder la date ODS"); return; }
    if (monthDone > budget && budget > 0) { toast.error("Le réalisé du mois dépasse le montant du contrat"); return; }
    const next: Project = { ...form, name, location, owner, manager, previousGlobalRate, objectiveMissionRate, objectiveGlobalRate, requiredGlobalProgress, monthProgress, objectiveDate: form.objectiveDate?.slice(0, 10) || "", objectiveMission: form.objectiveMission?.trim() || "", client: form.client.trim() || owner, missionRate, globalRate, progress: Math.round(globalRate * 100), budget, monthDone, nextMonth, dueAt, spent: Math.max(0, Number.isFinite(form.spent) ? form.spent : 0) };
    save.mutate(next, { onSuccess: () => { toast.success(project ? "Projet mis à jour" : "Projet créé", { description: name }); onOpenChange(false); }, onError: (error) => toast.error(error instanceof Error ? error.message : "Impossible d'enregistrer le projet") });
  }
  const money = (value: number) => `${value.toLocaleString("fr-FR")} DZD`;
  const steps: WizardStep[] = [
    { key: "identite", label: "Identification", hint: "Intitulé, code interne, lot et localisation de l'opération.", content: <>
      <Field label="Intitulé du projet" htmlFor="p-name" full><Input id="p-name" value={form.name} onChange={(e) => set("name", e.target.value)} required /></Field>
      <Field label="Code" htmlFor="p-code"><Input id="p-code" type="number" min={0} value={form.code} onChange={(e) => set("code", Math.max(0, Number(e.target.value)))} /></Field>
      <Field label="Lot" htmlFor="p-lot"><Input id="p-lot" value={form.lot} onChange={(e) => set("lot", e.target.value)} /></Field>
      <Field label="Localisation" htmlFor="p-loc"><Input id="p-loc" value={form.location} onChange={(e) => set("location", e.target.value)} required /></Field>
      <Field label="Maître d'ouvrage" htmlFor="p-owner"><Input id="p-owner" value={form.owner} onChange={(e) => set("owner", e.target.value)} required /></Field>
      <Field label="Chef de projet" htmlFor="p-manager" full><Input id="p-manager" value={form.manager} onChange={(e) => set("manager", e.target.value)} required /></Field>
    </> },
    { key: "mission", label: "Mission et phase", hint: "Type de mission, phase d'avancement et priorité de production.", content: <>
      <Field label="Mission"><Select value={form.mission} onValueChange={(v) => set("mission", v as Project["mission"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="A">Mission A — étude</SelectItem><SelectItem value="B">Mission B — suivi</SelectItem></SelectContent></Select></Field>
      <Field label="Phase"><Select value={form.status} onValueChange={(v) => set("status", v as Project["status"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["cadrage","conception","exécution","livré"].map((v) => <SelectItem key={v} value={v}>{v.charAt(0).toUpperCase()+v.slice(1)}</SelectItem>)}</SelectContent></Select></Field>
      <Field label="Priorité"><Select value={form.priority} onValueChange={(v) => set("priority", v as Project["priority"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["basse","normale","haute","critique"].map((v) => <SelectItem key={v} value={v}>{v.charAt(0).toUpperCase()+v.slice(1)}</SelectItem>)}</SelectContent></Select></Field>
      <Field label="Date ODS" htmlFor="p-ods"><Input id="p-ods" type="date" value={form.odsDate} onChange={(e) => set("odsDate", e.target.value)} /></Field>
      <Field label="Mission en cours" htmlFor="p-current" full><Input id="p-current" value={form.currentMission} onChange={(e) => set("currentMission", e.target.value)} /></Field>
      <Field label="Prochain dépôt" htmlFor="p-deposit" full><Input id="p-deposit" value={form.nextDeposit} onChange={(e) => set("nextDeposit", e.target.value)} /></Field>
    </> },
    { key: "suivi-mensuel", label: "Suivi mensuel", hint: "Reprise des colonnes de suivi mensuel du tableau Excel.", content: <>
      <Field label="Taux global précédent (%)"><Input type="number" min={0} max={100} step={0.1} value={Number(((form.previousGlobalRate ?? 0)*100).toFixed(1))} onChange={(e) => set("previousGlobalRate", normalizePercentInput(Number(e.target.value)))} /></Field>
      <Field label="Progress du mois"><Input type="number" min={0} step={0.1} value={form.monthProgress ?? 0} onChange={(e) => set("monthProgress", Math.max(0, Number(e.target.value)))} /></Field>
      <Field label="Objectif — date"><Input type="date" value={form.objectiveDate?.slice(0,10) || ""} onChange={(e) => set("objectiveDate", e.target.value)} /></Field>
      <Field label="Objectif — mission"><Input value={form.objectiveMission ?? ""} onChange={(e) => set("objectiveMission", e.target.value)} /></Field>
      <Field label="Objectif — taux mission (%)"><Input type="number" min={0} max={100} step={0.1} value={Number(((form.objectiveMissionRate ?? 0)*100).toFixed(1))} onChange={(e) => set("objectiveMissionRate", normalizePercentInput(Number(e.target.value)))} /></Field>
      <Field label="Objectif — taux global (%)"><Input type="number" min={0} max={100} step={0.1} value={Number(((form.objectiveGlobalRate ?? 0)*100).toFixed(1))} onChange={(e) => set("objectiveGlobalRate", normalizePercentInput(Number(e.target.value)))} /></Field>
      <Field label="Progression globale nécessaire (%)"><Input type="number" min={0} max={100} step={0.1} value={Number(((form.requiredGlobalProgress ?? 0)*100).toFixed(1))} onChange={(e) => set("requiredGlobalProgress", normalizePercentInput(Number(e.target.value)))} /></Field>
    </> },
    { key: "montants", label: "Montants", hint: "Montants contractuels et suivi financier mensuel.", content: <>
      <Field label="Taux mission (%)"><Input type="number" min={0} max={100} step={0.1} value={Number((form.missionRate*100).toFixed(1))} onChange={(e) => set("missionRate", normalizePercentInput(Number(e.target.value)))} /></Field>
      <Field label="Taux global (%)"><Input type="number" min={0} max={100} step={0.1} value={Number((form.globalRate*100).toFixed(1))} onChange={(e) => set("globalRate", normalizePercentInput(Number(e.target.value)))} /></Field>
      <Field label="Montant du contrat HT" hint={money(form.budget)}><Input type="number" min={0} value={form.budget} onChange={(e) => set("budget", Math.max(0, Number(e.target.value)))} /></Field>
      <Field label="Réalisé dans le mois" hint={money(form.monthDone)}><Input type="number" min={0} value={form.monthDone} onChange={(e) => set("monthDone", Math.max(0, Number(e.target.value)))} /></Field>
      <Field label="Prévisionnel mois prochain" hint={money(form.nextMonth)}><Input type="number" min={0} value={form.nextMonth} onChange={(e) => set("nextMonth", Math.max(0, Number(e.target.value)))} /></Field>
      <Field label="Échéance"><Input type="date" value={form.dueAt.slice(0,10)} onChange={(e) => set("dueAt", e.target.value)} /></Field>
    </> },
    { key: "suivi", label: "Observations et visuel", hint: "Notes de suivi et image de couverture affichée sur la fiche.", content: <>
      <Field label="Observations" full><Textarea rows={5} value={form.observations} onChange={(e) => set("observations", e.target.value)} /></Field>
      <ImageField label="Visuel du projet" value={form.image} onChange={(v) => set("image", v)} storagePath={`organizations/${user?.organizationId ?? "unknown"}/projects/${form.id}`} hint="La photo sera enregistrée avec le projet." />
    </> },
  ];
  return <FormWizard open={open} onOpenChange={onOpenChange} eyebrow="Production" title={project ? "Modifier le projet" : "Nouveau projet"} description="Fiche projet fidèle aux tableaux Excel : identification, mission en cours, suivi mensuel, objectifs, dépôts et montants." steps={steps} submitLabel={project ? "Enregistrer les modifications" : "Créer le projet"} pending={save.isPending} onSubmit={submit} aside={<div className="rounded-xl border border-border bg-card p-3"><p className="text-xs font-medium">{form.name || "Projet sans intitulé"}</p><p className="mt-1 text-xs text-muted-foreground">{form.lot || "Lot —"} · {form.location || "Localisation —"}</p><p className="mt-2 text-xs text-muted-foreground">Avancement global {Math.round(form.globalRate*100)} % · {money(form.budget)}</p></div>} />;
}

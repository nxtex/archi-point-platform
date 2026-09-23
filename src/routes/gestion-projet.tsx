import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock3, FolderKanban, Users, Workflow } from "lucide-react";

import { PageHeader, Panel, PriorityTag, Progress, StatusBadge } from "@/components/kit";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export const Route = createFileRoute("/gestion-projet")({
  head: () => ({
    meta: [
      { title: "Gestion de projet — ArchiPoint." },
      { name: "description", content: "Pilotage des projets, missions, prochaines actions et échéances du bureau d'études." },
    ],
  }),
  component: Page,
});

const projects = [
  { code: "206", name: "Restauration de 13 Douirates — Casbah", manager: "Selma", mission: "Relevé / diagnostic", rate: 42, next: "Finaliser les relevés des Douirates 8 à 13", due: "28 sept.", status: "En cours" },
  { code: "212", name: "Fort de Mers El Kébir", manager: "Brahim", mission: "Projet de restauration", rate: 66, next: "Corriger les plans avant validation", due: "02 oct.", status: "À valider" },
  { code: "223", name: "Réhabilitation école Sidi El Houari", manager: "Ghania", mission: "Dossier de consultation", rate: 31, next: "Compléter le lot architecture", due: "06 oct.", status: "En cours" },
];

const actions = [
  { title: "Vérifier les relevés Douirates 8–13", project: "206", owner: "Brahim", due: "28 sept.", priority: "high" as const },
  { title: "Valider les plans du Fort", project: "212", owner: "Selma", due: "02 oct.", priority: "medium" as const },
  { title: "Préparer le dépôt DCE", project: "223", owner: "Ghania", due: "06 oct.", priority: "medium" as const },
  { title: "Relancer le maître d'ouvrage", project: "219", owner: "Nadia", due: "09 oct.", priority: "low" as const },
];

const team = [
  { name: "Selma Benali", projects: 4, load: 82 },
  { name: "Brahim Kaci", projects: 3, load: 68 },
  { name: "Ghania Amrani", projects: 3, load: 61 },
  { name: "Nadia Cherif", projects: 2, load: 47 },
];

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Production · Gestion de projet" title="Pilotage des missions" description="Une vue simple basée sur vos habitudes actuelles : projet, mission en cours, prochaine action et échéance." />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Projets actifs", "12", "3 nécessitent une action cette semaine"],
          ["Missions en cours", "19", "Étude, suivi et dépôt"],
          ["Échéances à 7 jours", "5", "2 dépôts · 3 validations"],
          ["Actions bloquées", "2", "En attente d'un retour externe"],
        ].map(([label, value, note]) => (
          <div key={label} className="surface-panel p-5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{note}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Portefeuille projets" description="Données fictives pour visualiser le fonctionnement">
          <div className="space-y-3">
            {projects.map((project) => (
              <div key={project.code} className="rounded-xl border border-border p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><FolderKanban className="size-4 shrink-0 text-muted-foreground" /><span className="text-xs font-medium text-muted-foreground">Projet {project.code}</span><StatusBadge status={project.status} /></div>
                    <h3 className="mt-2 text-sm font-semibold">{project.name}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">Chef de projet : {project.manager} · Mission : {project.mission}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{project.rate} %</span>
                </div>
                <Progress value={project.rate} className="mt-3" />
                <div className="mt-3 flex flex-col gap-1 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between"><span>Prochaine action : {project.next}</span><span className="font-medium text-foreground">Échéance · {project.due}</span></div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Cycle d'une mission" description="La méthode proposée sans bouleverser les habitudes">
          <div className="space-y-3">
            {[
              ["Projet", "Code, maître d'ouvrage, chef de projet"],
              ["Mission", "Mission en cours et taux d'avancement"],
              ["Actions", "Ce qu'il reste concrètement à faire"],
              ["Échéance", "Prochain dépôt, réunion ou validation"],
              ["Avancement", "Mise à jour mensuelle consolidée"],
            ].map(([title, text], index) => (
              <div key={title} className="flex gap-3 rounded-lg border border-border p-3"><div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{index + 1}</div><div><p className="text-sm font-medium">{title}</p><p className="mt-0.5 text-xs text-muted-foreground">{text}</p></div></div>
            ))}
          </div>
        </Panel>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Panel title="Prochaines actions" description="Ce que l'équipe doit traiter en priorité" actions={<span className="text-xs text-muted-foreground">4 actions fictives</span>}>
          <div className="space-y-2">
            {actions.map((action) => (
              <div key={action.title} className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center">
                <Workflow className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1"><p className="text-sm font-medium">{action.title}</p><p className="mt-0.5 text-xs text-muted-foreground">Projet {action.project} · {action.owner} · échéance {action.due}</p></div>
                <PriorityTag priority={action.priority} />
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Échéances" description="Les prochains points de vigilance">
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg border border-border p-3"><CalendarClock className="size-4 text-muted-foreground" /><div className="flex-1"><p className="text-sm font-medium">Dépôt projet 206</p><p className="text-xs text-muted-foreground">Dans 3 jours</p></div><AlertTriangle className="size-4 text-amber-600" /></div>
            <div className="flex items-center gap-3 rounded-lg border border-border p-3"><Clock3 className="size-4 text-muted-foreground" /><div className="flex-1"><p className="text-sm font-medium">Validation projet 212</p><p className="text-xs text-muted-foreground">Dans 7 jours</p></div><CheckCircle2 className="size-4 text-emerald-600" /></div>
            <div className="flex items-center gap-3 rounded-lg border border-border p-3"><CalendarClock className="size-4 text-muted-foreground" /><div className="flex-1"><p className="text-sm font-medium">DCE projet 223</p><p className="text-xs text-muted-foreground">Dans 11 jours</p></div><Clock3 className="size-4 text-muted-foreground" /></div>
          </div>
        </Panel>
      </section>

      <Panel title="Charge de l'équipe projet" description="Répartition fictive pour visualiser qui travaille sur quoi">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {team.map((member) => (
            <div key={member.name} className="rounded-xl border border-border p-4">
              <div className="flex items-center gap-3"><Avatar className="size-9"><AvatarFallback>{member.name.split(" ").map((n) => n[0]).join("")}</AvatarFallback></Avatar><div className="min-w-0"><p className="truncate text-sm font-medium">{member.name}</p><p className="text-xs text-muted-foreground">{member.projects} projets</p></div><Users className="ml-auto size-4 text-muted-foreground" /></div>
              <div className="mt-4 flex items-center justify-between text-xs"><span className="text-muted-foreground">Charge estimée</span><span className="font-semibold">{member.load} %</span></div>
              <Progress value={member.load} className="mt-2" />
            </div>
          ))}
        </div>
      </Panel>

      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-xs text-muted-foreground">Démonstration uniquement : les chiffres, noms et échéances de cette page sont fictifs et ne modifient pas les données Firestore.</div>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock3, FolderKanban, Pencil, Plus, Users, Workflow } from "lucide-react";
import { useMemo, useState } from "react";

import { ProjectDialog } from "@/components/forms/ProjectDialog";
import { TaskDialog } from "@/components/forms/TaskDialog";
import { PageHeader, Panel, PriorityTag, Progress, StatusBadge } from "@/components/kit";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useEmployees, useProjects, useTasks } from "@/data/hooks";
import type { Project, Task } from "@/data/types";

export const Route = createFileRoute("/gestion-projet")({
  head: () => ({
    meta: [
      { title: "Gestion de projet — ArchiPoint." },
      { name: "description", content: "Pilotage réel des projets, tâches, échéances et charge de l'équipe." },
    ],
  }),
  component: Page,
});

function daysUntil(date: string) {
  const target = new Date(date.slice(0, 10) + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - today.getTime()) / 86_400_000);
}

function formatDue(date: string) {
  const days = daysUntil(date);
  if (days === null) return date || "—";
  if (days < 0) return `En retard de ${Math.abs(days)} j.`;
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Demain";
  return `Dans ${days} jours`;
}

function projectTasks(project: Project, tasks: Task[]) {
  return tasks
    .filter((task) => task.projectId === project.id || task.project === project.name || project.taskIds.includes(task.id))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

function Page() {
  const { data: projects } = useProjects();
  const { data: tasks } = useTasks();
  const { data: employees } = useEmployees();
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [defaultProject, setDefaultProject] = useState<string | undefined>();
  const [projectOpen, setProjectOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const projectRows = projects ?? [];
  const taskRows = tasks ?? [];
  const employeeRows = employees ?? [];

  const taskProgress = (task: Task) => typeof task.progress === "number" ? task.progress : (task.column === "done" ? 100 : task.column === "review" ? 90 : task.column === "doing" ? 50 : 0);
  const openTasks = useMemo(() => taskRows.filter((task) => task.column !== "done"), [taskRows]);
  const dueSoon = useMemo(
    () => openTasks.filter((task) => {
      const days = daysUntil(task.dueAt);
      return days !== null && days <= 7;
    }),
    [openTasks],
  );
  const blocked = useMemo(() => taskRows.filter((task) => task.column === "review"), [taskRows]);

  const team = useMemo(
    () =>
      employeeRows
        .map((employee) => {
          const name = `${employee.firstName} ${employee.lastName}`;
          const assigned = openTasks.filter((task) => task.assignee === name);
          const managedProjects = projectRows.filter((project) => project.manager === name).length;
          return { employee, name, assigned, managedProjects };
        })
        .filter((row) => row.assigned.length > 0 || row.managedProjects > 0)
        .sort((a, b) => b.assigned.length - a.assigned.length),
    [employeeRows, openTasks, projectRows],
  );

  function createTask(projectId?: string) {
    setEditingTask(null);
    setDefaultProject(projectId);
    setTaskOpen(true);
  }

  function editTask(task: Task) {
    setEditingTask(task);
    setDefaultProject(undefined);
    setTaskOpen(true);
  }

  function createProject() {
    setSelectedProject(null);
    setProjectOpen(true);
  }

  function editProject(project: Project) {
    setSelectedProject(project);
    setProjectOpen(true);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Production · Gestion de projet"
        title="Pilotage des missions"
        description="Vue opérationnelle alimentée par les projets et tâches réels de l'organisation."
        actions={<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={createProject}><Plus className="size-4" /> Nouvelle mission</Button><Button onClick={() => createTask()}><Plus className="size-4" /> Nouvelle tâche</Button></div>}
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Projets actifs", projectRows.filter((project) => project.status !== "livré").length, "Projets non livrés"],
          ["Tâches ouvertes", openTasks.length, "À faire, en cours ou en revue"],
          ["Échéances à 7 jours", dueSoon.length, "Tâches ouvertes à échéance proche"],
          ["À valider", blocked.length, "Tâches actuellement en revue"],
        ].map(([label, value, note]) => (
          <div key={label} className="surface-panel p-5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{note}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Portefeuille projets" description="Données Firestore réelles">
          <div className="space-y-3">
            {projectRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun projet enregistré.</p>
            ) : (
              projectRows.map((project) => {
                const relatedTasks = projectTasks(project, taskRows);
                const nextTask = relatedTasks.find((task) => task.column !== "done");
                const missionProgress = relatedTasks.length ? Math.round(relatedTasks.reduce((sum, task) => sum + taskProgress(task), 0) / relatedTasks.length) : Math.round(project.globalRate * 100);
                return (
                  <div key={project.id} className="rounded-xl border border-border p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <FolderKanban className="size-4 shrink-0 text-muted-foreground" />
                          <span className="text-xs font-medium text-muted-foreground">Projet {project.code}</span>
                          <StatusBadge status={project.status} />
                        </div>
                        <h3 className="mt-2 text-sm font-semibold">{project.name}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Chef de projet : {project.manager || "—"} · Mission : {project.currentMission || "—"}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{missionProgress} %</span>
                    </div>
                    <Progress value={project.globalRate * 100} className="mt-3" />
                    <div className="mt-3 flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                      <span>
                        {nextTask ? <>Prochaine tâche : <span className="font-medium text-foreground">{nextTask.title}</span></> : "Aucune tâche ouverte"}
                      </span>
                      <span className="font-medium text-foreground">
                        {nextTask ? formatDue(nextTask.dueAt) : `Dépôt · ${project.nextDeposit || "—"}`}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <span className="text-xs text-muted-foreground">{relatedTasks.length} tâche(s) rattachée(s)</span>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => editProject(project)}>
                          <Pencil className="size-3.5" /> Modifier
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => createTask(project.id)}>
                          <Plus className="size-3.5" /> Ajouter une tâche
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Panel>

        <Panel title="Cycle d'une mission" description="Les données viennent maintenant du référentiel projet et du Kanban.">
          <div className="space-y-3">
            {[
              ["Projet", "Code, maître d'ouvrage, chef de projet"],
              ["Mission", "Mission en cours et taux d'avancement"],
              ["Actions", "Tâches rattachées au projet"],
              ["Échéance", "Échéances des tâches ouvertes"],
              ["Avancement", "Suivi mensuel du projet"],
            ].map(([title, text], index) => (
              <div key={title} className="flex gap-3 rounded-lg border border-border p-3">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{index + 1}</div>
                <div><p className="text-sm font-medium">{title}</p><p className="mt-0.5 text-xs text-muted-foreground">{text}</p></div>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Panel
          title="Prochaines actions"
          description="Tâches ouvertes issues du Kanban"
          actions={<span className="text-xs text-muted-foreground">{openTasks.length} ouverte(s)</span>}
        >
          <div className="space-y-2">
            {openTasks.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">Aucune tâche ouverte.</div>
            ) : (
              openTasks.slice().sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 8).map((task) => (
                <div key={task.id} className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center">
                  <Workflow className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{task.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {task.project || "Sans projet"} · {task.assignee || "Sans responsable"} · {formatDue(task.dueAt)}
                    </p>
                  </div>
                  <div className="w-28">
                    <div className="mb-1 flex justify-between text-[10px] text-muted-foreground"><span>Avancement</span><span>{taskProgress(task)}%</span></div>
                    <Progress value={taskProgress(task)} />
                  </div>
                  <PriorityTag priority={task.priority} />
                  <Button variant="ghost" size="sm" onClick={() => editTask(task)}>Modifier</Button>
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel title="Échéances" description="Tâches ouvertes triées par date">
          <div className="space-y-3">
            {dueSoon.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Aucune échéance dans les 7 prochains jours.</div>
            ) : (
              dueSoon.slice().sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 5).map((task) => {
                const days = daysUntil(task.dueAt) ?? 0;
                const Icon = days < 0 ? AlertTriangle : days <= 1 ? Clock3 : CalendarClock;
                return (
                  <div key={task.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                    <Icon className="size-4 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium">{task.title}</p>
                      <p className="text-xs text-muted-foreground">{task.project || "Sans projet"} · {formatDue(task.dueAt)}</p>
                    </div>
                    <span className="text-xs font-medium tabular-nums">{taskProgress(task)}%</span>
                  </div>
                );
              })
            )}
          </div>
        </Panel>
      </section>

      <Panel title="Équipe projet" description="Charge observée à partir des tâches ouvertes et projets attribués">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {team.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune tâche ou attribution de projet à afficher.</p>
          ) : (
            team.slice(0, 8).map((member) => (
              <div key={member.employee.id} className="rounded-xl border border-border p-4">
                <div className="flex items-center gap-3">
                  <Avatar className="size-9"><AvatarFallback>{member.name.split(" ").map((n) => n[0]).join("")}</AvatarFallback></Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{member.name}</p>
                    <p className="text-xs text-muted-foreground">{member.managedProjects} projet(s)</p>
                  </div>
                  <Users className="ml-auto size-4 text-muted-foreground" />
                </div>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Tâches ouvertes</span>
                  <span className="font-semibold">{member.assigned.length}</span>
                </div>
                <Progress value={Math.min(member.assigned.length * 20, 100)} className="mt-2" />
              </div>
            ))
          )}
        </div>
      </Panel>

<ProjectDialog
        open={projectOpen}
        project={selectedProject}
        onOpenChange={(open) => {
          setProjectOpen(open);
          if (!open) setSelectedProject(null);
        }}
      />

      <TaskDialog
        task={editingTask}
        open={taskOpen}
        onOpenChange={(open) => {
          setTaskOpen(open);
          if (!open) { setDefaultProject(undefined); setEditingTask(null); }
        }}
        defaultProject={defaultProject}
      />
    </div>
  );
}

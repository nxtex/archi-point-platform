import { DndContext, useDraggable, useDroppable, type DragEndEvent } from "@dnd-kit/core";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, GripVertical, KanbanSquare, Pencil, Plus } from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import { TaskDialog } from "@/components/forms/TaskDialog";
import { EmptyState, PageHeader, Panel, PriorityTag, TableSkeleton } from "@/components/kit";
import { FilterBar } from "@/components/kit/filters";
import { ChangeTimeline } from "@/components/kit/history";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSaveTask, useTasks } from "@/data/hooks";
import type { Task } from "@/data/types";
import { useAuth } from "@/lib/auth";
import { matches } from "@/lib/search";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/taches")({
  head: () => ({
    meta: [
      { title: "Tâches — ArchiPoint." },
      { name: "description", content: "Kanban des tâches par projet : à faire, en cours, en revue, terminé." },
      { property: "og:title", content: "Tâches — ArchiPoint." },
      { property: "og:description", content: "Kanban des tâches par projet avec priorité, échéance et responsable." },
      { property: "og:url", content: "/taches" },
    ],
    links: [{ rel: "canonical", href: "/taches" }],
  }),
  component: Page,
});

const COLUMNS: Array<{ key: Task["column"]; label: string }> = [
  { key: "todo", label: "À faire" },
  { key: "doing", label: "En cours" },
  { key: "review", label: "En revue" },
  { key: "done", label: "Terminé" },
];

function TaskCard({ task, onEdit }: { task: Task; onEdit: (task: Task) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id });
  return (
    <div className="ap-drag-slot" data-dragging={isDragging}>
    <article
      ref={setNodeRef}
      style={
        transform
          ? ({
              transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
              "--ap-tilt": `${Math.max(-1, Math.min(1, transform.x / 160)) * 2.4}deg`,
            } as CSSProperties)
          : undefined
      }
      className={cn(
        "ap-drag-card surface-panel group space-y-3 p-4 hover:shadow-[var(--shadow-soft)]",
        isDragging && "ap-drag-lift",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium leading-snug">{task.title}</h3>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label={`Modifier ${task.title}`}
            onClick={() => onEdit(task)}
            className="rounded-md p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-secondary hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Déplacer ${task.title}`}
            {...attributes}
            {...listeners}
            className="cursor-grab rounded-md p-1 text-muted-foreground active:cursor-grabbing"
          >
            <GripVertical className="size-4" />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <PriorityTag priority={task.priority} />
        {task.tags.map((t) => (
          <span key={t} className="rounded-md bg-secondary px-1.5 py-0.5 text-[0.65rem] text-muted-foreground">
            {t}
          </span>
        ))}
      </div>
      <p className="truncate text-xs text-muted-foreground">{task.project}</p>
      <div className="flex items-center justify-between border-t border-border pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar className="size-6 shrink-0">
            <AvatarImage src={task.assigneePhoto} alt="" />
            <AvatarFallback>{task.assignee.slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="truncate text-xs text-muted-foreground">{task.assignee}</span>
        </div>
        <span className="flex shrink-0 items-center gap-1 text-[0.68rem] tabular-nums text-muted-foreground">
          <CalendarClock className="size-3.5" />
          {new Date(task.dueAt).toLocaleDateString("fr-FR")}
        </span>
      </div>
    </article>
    </div>
  );
}

function Column({
  column,
  tasks,
  onEdit,
}: {
  column: (typeof COLUMNS)[number];
  tasks: Task[];
  onEdit: (task: Task) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.key });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex min-h-[420px] flex-col gap-3 rounded-xl border border-border bg-surface p-3 transition-colors",
        isOver && "border-primary/40 bg-primary-soft",
      )}
    >
      <div className="flex items-center justify-between px-1">
        <p className="text-[0.68rem] uppercase tracking-[0.18em] text-muted-foreground">{column.label}</p>
        <span className="rounded-full border border-border px-2 text-xs tabular-nums">{tasks.length}</span>
      </div>
      {tasks.map((t) => (
        <TaskCard key={t.id} task={t} onEdit={onEdit} />
      ))}
      {tasks.length === 0 && (
        <p className="rounded-lg border border-dashed border-border px-3 py-8 text-center text-xs text-muted-foreground">
          Déposez une tâche ici
        </p>
      )}
    </div>
  );
}

function Page() {
  const { data } = useTasks();
  const save = useSaveTask();
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState("all");
  const [assignee, setAssignee] = useState("all");
  const [project, setProject] = useState("all");
  const [editing, setEditing] = useState<Task | null>(null);
  const [dialog, setDialog] = useState(false);

  useEffect(() => {
    if (data) setTasks(data);
  }, [data]);

  const assignees = useMemo(() => [...new Set(tasks.map((t) => t.assignee).filter(Boolean))].sort(), [tasks]);
  const projects = useMemo(() => [...new Set(tasks.map((t) => t.project).filter(Boolean))].sort(), [tasks]);

  const filtered = useMemo(
    () =>
      tasks.filter(
        (t) =>
          matches(query, t.title, t.project, t.assignee, t.priority, ...t.tags) &&
          (priority === "all" || t.priority === priority) &&
          (assignee === "all" || t.assignee === assignee) &&
          (project === "all" || t.project === project),
      ),
    [tasks, query, priority, assignee, project],
  );

  function reset() {
    setQuery("");
    setPriority("all");
    setAssignee("all");
    setProject("all");
  }

  function openNew() {
    setEditing(null);
    setDialog(true);
  }

  function openEdit(task: Task) {
    setEditing(task);
    setDialog(true);
  }

  function onDragEnd(event: DragEndEvent) {
    const column = event.over?.id as Task["column"] | undefined;
    if (!column) return;
    const id = String(event.active.id);
    const previous = tasks.find((t) => t.id === id);
    if (!previous || previous.column === column) return;
    const next = { ...previous, column };
    setTasks((prev) => prev.map((t) => (t.id === id ? next : t)));
    save.mutate(
      { next, previous, user: user?.name },
      {
        onSuccess: () =>
          toast.success("Tâche déplacée", {
            description: `${next.title} → ${COLUMNS.find((c) => c.key === column)?.label}`,
          }),
      },
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Production"
        title="Tâches"
        description="Kanban des tâches par projet — glissez une carte d'une colonne à l'autre pour faire évoluer son avancement."
        actions={
          <Button onClick={openNew}>
            <Plus className="size-4" /> Nouvelle tâche
          </Button>
        }
      />

      <Panel bodyClassName="p-0">
        <FilterBar
          query={query}
          onQuery={setQuery}
          placeholder="Rechercher une tâche, un projet, un responsable, une étiquette…"
          onReset={reset}
          chips={[
            ...(priority !== "all" ? [{ label: `Priorité : ${priority}`, onClear: () => setPriority("all") }] : []),
            ...(assignee !== "all" ? [{ label: assignee, onClear: () => setAssignee("all") }] : []),
            ...(project !== "all" ? [{ label: project, onClear: () => setProject("all") }] : []),
          ]}
        >
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger className="w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes priorités</SelectItem>
              {["basse", "normale", "haute", "critique"].map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={assignee} onValueChange={setAssignee}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous responsables</SelectItem>
              {assignees.map((a) => (
                <SelectItem key={a} value={a}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={project} onValueChange={setProject}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous projets</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterBar>
        <p className="px-4 py-3 text-xs text-muted-foreground">
          {filtered.length} tâche{filtered.length > 1 ? "s" : ""} sur {tasks.length}
        </p>
      </Panel>

      {!data ? (
        <Panel>
          <TableSkeleton rows={8} cols={4} />
        </Panel>
      ) : tasks.length === 0 ? (
        <Panel>
          <EmptyState
            icon={KanbanSquare}
            title="Aucune tâche"
            description="Créez une tâche pour démarrer le suivi de production."
            action={
              <Button onClick={openNew}>
                <Plus className="size-4" /> Nouvelle tâche
              </Button>
            }
          />
        </Panel>
      ) : (
        <DndContext onDragEnd={onDragEnd}>
          <div className="grid gap-4 lg:grid-cols-4">
            {COLUMNS.map((c) => (
              <Column key={c.key} column={c} tasks={filtered.filter((t) => t.column === c.key)} onEdit={openEdit} />
            ))}
          </div>
        </DndContext>
      )}

      <Panel
        title="Historique des modifications"
        description="Chaque déplacement, création ou suppression de tâche est journalisé."
      >
        <ChangeTimeline scope="tache" emptyHint="Déplacez ou modifiez une tâche pour alimenter le journal." />
      </Panel>

      <TaskDialog task={editing} open={dialog} onOpenChange={setDialog} />
    </div>
  );
}
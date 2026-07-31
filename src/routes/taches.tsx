import { DndContext, useDraggable, useDroppable, type DragEndEvent } from "@dnd-kit/core";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, GripVertical, KanbanSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState, PageHeader, Panel, PriorityTag, TableSkeleton } from "@/components/kit";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useTasks } from "@/data/hooks";
import type { Task } from "@/data/types";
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

function TaskCard({ task }: { task: Task }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id });
  return (
    <article
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn(
        "surface-panel cursor-grab space-y-3 p-4 active:cursor-grabbing",
        isDragging && "z-50 shadow-[var(--shadow-lift)]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium leading-snug">{task.title}</h3>
        <GripVertical className="size-4 shrink-0 text-muted-foreground" />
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
  );
}

function Column({ column, tasks }: { column: (typeof COLUMNS)[number]; tasks: Task[] }) {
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
        <TaskCard key={t.id} task={t} />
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
  const [tasks, setTasks] = useState<Task[]>([]);

  useEffect(() => {
    if (data) setTasks(data);
  }, [data]);

  function onDragEnd(event: DragEndEvent) {
    const column = event.over?.id as Task["column"] | undefined;
    if (!column) return;
    const id = String(event.active.id);
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id || t.column === column) return t;
        toast.success("Tâche déplacée", {
          description: `${t.title} → ${COLUMNS.find((c) => c.key === column)?.label}`,
        });
        return { ...t, column };
      }),
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Production"
        title="Tâches"
        description="Kanban des tâches par projet — glissez une carte d'une colonne à l'autre pour faire évoluer son avancement."
      />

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
          />
        </Panel>
      ) : (
        <DndContext onDragEnd={onDragEnd}>
          <div className="grid gap-4 lg:grid-cols-4">
            {COLUMNS.map((c) => (
              <Column key={c.key} column={c} tasks={tasks.filter((t) => t.column === c.key)} />
            ))}
          </div>
        </DndContext>
      )}
    </div>
  );
}
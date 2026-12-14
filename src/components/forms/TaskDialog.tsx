import { Loader2, Trash2 } from "lucide-react";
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
import { useDeleteTask, useEmployees, useProjects, useSaveTask } from "@/data/hooks";
import { newId } from "@/data/store";
import type { Task } from "@/data/types";
import { useAuth } from "@/lib/auth";

const COLUMN_LABELS: Record<Task["column"], string> = {
  todo: "À faire",
  doing: "En cours",
  review: "En revue",
  done: "Terminé",
};

function blank(): Task {
  return {
    id: newId("task"),
    title: "",
    column: "todo",
    priority: "normale",
    progress: 0,
    assignee: "",
    assigneePhoto: "",
    dueAt: new Date().toISOString().slice(0, 10),
    tags: [],
    project: "",
  };
}

export function TaskDialog({
  task,
  open,
  onOpenChange,
  defaultProject,
}: {
  task?: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultProject?: string | undefined;
}) {
  const save = useSaveTask();
  const remove = useDeleteTask();
  const { user } = useAuth();
  const canDelete = user?.role === "Direction";
  const { data: employees } = useEmployees();
  const { data: projects } = useProjects();
  const [form, setForm] = useState<Task>(() => task ?? blank());
  const [tags, setTags] = useState("");

  useEffect(() => {
    if (!open) return;
    const base = task ? { ...task } : { ...blank(), project: projects?.find((p) => p.id === defaultProject)?.name ?? "", projectId: defaultProject ?? null };
    setForm(base);
    setTags(base.tags.join(", "));
  }, [open, task, defaultProject, projects]);

  function set<K extends keyof Task>(key: K, value: Task[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error("L'intitulé de la tâche est obligatoire");
      return;
    }
    const next: Task = {
      ...form,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    };
    save.mutate(
      { next, previous: task ?? null, user: user?.name },
      {
        onSuccess: () => {
          toast.success(task ? "Tâche mise à jour" : "Tâche créée", { description: next.title });
          onOpenChange(false);
        },
      },
    );
  }

  function destroy() {
    if (!task) return;
    remove.mutate(
      { task, user: user?.name ?? "Utilisateur" },
      {
        onSuccess: () => {
          toast.success("Tâche supprimée", { description: task.title });
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{task ? "Modifier la tâche" : "Nouvelle tâche"}</DialogTitle>
          <DialogDescription>Responsable, projet, priorité, échéance et étiquettes.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="t-title">Intitulé</Label>
            <Input id="t-title" value={form.title} onChange={(e) => set("title", e.target.value)} required />
          </div>

          <div className="space-y-2">
            <Label>Colonne</Label>
            <Select value={form.column} onValueChange={(v) => set("column", v as Task["column"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(COLUMN_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Priorité</Label>          <div className="space-y-2">
            <Label>Avancement : {form.progress}%</Label>
            <Input
              type="range"
              min="0"
              max="100"
              step="5"
              value={form.progress}
              onChange={(e) => set("progress", Number(e.target.value))}
            />
          </div>


            <Select value={form.priority} onValueChange={(v) => set("priority", v as Task["priority"])}>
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
            <Label>Responsable</Label>
            <Select
              value={form.assigneeId ?? ""}
              onValueChange={(v) => {
                const emp = (employees ?? []).find((e) => e.id === v);
                setForm((prev) => ({
                  ...prev,
                  assignee: emp ? `${emp.firstName} ${emp.lastName}` : "",
                  assigneeId: emp?.id ?? null,
                  assigneePhoto: emp?.photo ?? prev.assigneePhoto,
                }));
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choisir un collaborateur" />
              </SelectTrigger>
              <SelectContent>
                {(employees ?? []).map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.firstName} {e.lastName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Projet</Label>
            <Select value={form.projectId ?? ""} onValueChange={(v) => { const p = (projects ?? []).find((item) => item.id === v); setForm((prev) => ({ ...prev, projectId: v, project: p?.name ?? "" })); }}>
              <SelectTrigger>
                <SelectValue placeholder="Rattacher à un projet" />
              </SelectTrigger>
              <SelectContent>
                {(projects ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="t-due">Échéance</Label>
            <Input
              id="t-due"
              type="date"
              value={form.dueAt.slice(0, 10)}
              onChange={(e) => set("dueAt", e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="t-tags">Étiquettes</Label>
            <Input
              id="t-tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="APS, façade, BIM"
            />
          </div>

          <DialogFooter className="sm:col-span-2">
            {task && canDelete && (
              <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={destroy}>
                <Trash2 className="size-4" /> Supprimer
              </Button>
            )}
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
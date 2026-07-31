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
import { Textarea } from "@/components/ui/textarea";
import { useDeleteEvent, useSaveEvent } from "@/data/hooks";
import { newId } from "@/data/store";
import type { CalendarEvent } from "@/data/types";
import { useAuth } from "@/lib/auth";

const KINDS: Array<CalendarEvent["kind"]> = ["pointage", "congé", "échéance", "réunion"];

function blank(date?: string): CalendarEvent {
  return {
    id: newId("event"),
    title: "",
    date: date ?? new Date().toISOString().slice(0, 10),
    kind: "réunion",
    detail: "",
  };
}

export function EventDialog({
  event,
  defaultDate,
  open,
  onOpenChange,
}: {
  event?: CalendarEvent | null;
  defaultDate?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveEvent();
  const remove = useDeleteEvent();
  const { user } = useAuth();
  const [form, setForm] = useState<CalendarEvent>(() => event ?? blank(defaultDate));

  useEffect(() => {
    if (!open) return;
    setForm(event ? { ...event } : blank(defaultDate));
  }, [open, event, defaultDate]);

  function set<K extends keyof CalendarEvent>(key: K, value: CalendarEvent[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("L'intitulé de l'évènement est obligatoire");
      return;
    }
    save.mutate(
      { next: form, previous: event ?? null, user: user?.name },
      {
        onSuccess: () => {
          toast.success(event ? "Évènement mis à jour" : "Évènement ajouté", { description: form.title });
          onOpenChange(false);
        },
      },
    );
  }

  function destroy() {
    if (!event) return;
    remove.mutate(
      { event, user: user?.name ?? "Utilisateur" },
      {
        onSuccess: () => {
          toast.success("Évènement supprimé", { description: event.title });
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{event ? "Modifier l'évènement" : "Nouvel évènement"}</DialogTitle>
          <DialogDescription>Pointage, congé, échéance de projet ou réunion d'équipe.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="e-title">Intitulé</Label>
            <Input id="e-title" value={form.title} onChange={(e) => set("title", e.target.value)} required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="e-date">Date</Label>
            <Input
              id="e-date"
              type="date"
              value={form.date.slice(0, 10)}
              onChange={(e) => set("date", e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Catégorie</Label>
            <Select value={form.kind} onValueChange={(v) => set("kind", v as CalendarEvent["kind"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {k.charAt(0).toUpperCase() + k.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="e-detail">Détail</Label>
            <Textarea
              id="e-detail"
              rows={3}
              value={form.detail}
              onChange={(e) => set("detail", e.target.value)}
              placeholder="Participants, lieu, précisions…"
            />
          </div>

          <DialogFooter className="sm:col-span-2">
            {event && (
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
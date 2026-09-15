import { Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import type { CalendarEvent, CalendarEventVisibility, OrganizationUser } from "@/data/types";
import { useAuth } from "@/lib/auth";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { listOrganizationUsers } from "@/lib/firestoreData";

const KINDS: Array<CalendarEvent["kind"]> = ["pointage", "congé", "échéance", "réunion"];
const EVENT_MANAGERS = ["Direction", "RH", "Chef de projet", "Conducteur de travaux"];

function blank(date: string | undefined, userId: string | undefined, organizationId: string | null | undefined): CalendarEvent {
  const id = newId("event");
  return {
    id,
    eventId: id,
    organizationId: organizationId ?? undefined,
    createdByUid: userId ?? "",
    visibility: "public",
    participantIds: [],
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
  const [form, setForm] = useState<CalendarEvent>(() => event ?? blank(defaultDate, user?.uid, user?.organizationId));
  const canManage = !!user && EVENT_MANAGERS.includes(user.role);
  const canEdit = !event || !firebaseConfigured || event.createdByUid === user?.uid || canManage;
  const members = useQuery({
    queryKey: ["event-members", user?.organizationId],
    enabled: firebaseConfigured && !!user?.organizationId,
    queryFn: () => listOrganizationUsers(requireFirebase().db, user!.organizationId!),
  });

  useEffect(() => {
    if (!open) return;
    setForm(event ? { ...event, participantIds: event.participantIds ?? [] } : blank(defaultDate, user?.uid, user?.organizationId));
  }, [open, event, defaultDate, user?.uid, user?.organizationId]);

  function set<K extends keyof CalendarEvent>(key: K, value: CalendarEvent[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleParticipant(uid: string, checked: boolean) {
    setForm((previous) => ({
      ...previous,
      participantIds: checked
        ? [...new Set([...previous.participantIds, uid])]
        : previous.participantIds.filter((participantId) => participantId !== uid),
    }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    if (!form.title.trim()) {
      toast.error("L'intitulé de l'évènement est obligatoire");
      return;
    }
    if (form.visibility === "selected" && form.participantIds.length === 0) {
      toast.error("Sélectionnez au moins une personne");
      return;
    }
    const next = {
      ...form,
      title: form.title.trim(),
      detail: form.detail.trim(),
      eventId: form.id,
      createdByUid: event?.createdByUid ?? user?.uid ?? "",
      organizationId: user?.organizationId ?? form.organizationId,
      participantIds: form.visibility === "selected" ? form.participantIds : [],
    };
    save.mutate(
      { next, previous: event ?? null, user: user?.name },
      {
        onSuccess: () => {
          toast.success(event ? "Évènement mis à jour" : "Évènement ajouté", { description: next.title });
          onOpenChange(false);
        },
      },
    );
  }

  function destroy() {
    if (!event || !canEdit) return;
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
          <DialogDescription>
            {canEdit
              ? "Choisissez qui peut voir cet évènement dans votre organisation."
              : "Vous pouvez consulter cet évènement, mais seul son créateur ou un manager peut le modifier."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <fieldset disabled={!canEdit} className="contents">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="e-title">Intitulé</Label>
              <Input id="e-title" value={form.title} onChange={(e) => set("title", e.target.value)} required />
            </div>

            <div className="space-y-2">
              <Label htmlFor="e-date">Date</Label>
              <Input id="e-date" type="date" value={form.date.slice(0, 10)} onChange={(e) => set("date", e.target.value)} />
            </div>

            <div className="space-y-2">
              <Label>Catégorie</Label>
              <Select value={form.kind} onValueChange={(value) => set("kind", value as CalendarEvent["kind"])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {KINDS.map((kind) => <SelectItem key={kind} value={kind}>{kind.charAt(0).toUpperCase() + kind.slice(1)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="e-detail">Détail</Label>
              <Textarea id="e-detail" rows={3} value={form.detail} onChange={(e) => set("detail", e.target.value)} placeholder="Participants, lieu, précisions…" />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label>Visibilité</Label>
              <Select value={form.visibility} onValueChange={(value) => set("visibility", value as CalendarEventVisibility)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">Public — toute l’organisation</SelectItem>
                  <SelectItem value="private">Privé — moi uniquement</SelectItem>
                  <SelectItem value="selected">Personnes sélectionnées</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.visibility === "selected" && (
              <div className="space-y-2 sm:col-span-2">
                <Label>Personnes autorisées</Label>
                <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
                  {members.isLoading && <p className="text-sm text-muted-foreground">Chargement des membres…</p>}
                  {members.isError && <p className="text-sm text-destructive">Impossible de charger les membres de l’organisation.</p>}
                  {(members.data ?? []).map((member: OrganizationUser) => (
                    <label key={member.id} className="flex cursor-pointer items-center gap-3 text-sm">
                      <Checkbox checked={form.participantIds.includes(member.id)} onCheckedChange={(checked) => toggleParticipant(member.id, checked === true)} />
                      <span>{member.displayName || "Utilisateur sans nom"} <span className="text-muted-foreground">— {member.role}</span></span>
                    </label>
                  ))}
                  {!members.isLoading && !members.isError && (members.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Aucun autre membre disponible.</p>}
                </div>
              </div>
            )}
          </fieldset>

          <DialogFooter className="sm:col-span-2">
            {event && canEdit && <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={destroy}><Trash2 className="size-4" /> Supprimer</Button>}
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            {canEdit && <Button type="submit" disabled={save.isPending}>{save.isPending ? <Loader2 className="size-4 animate-spin" /> : "Enregistrer"}</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

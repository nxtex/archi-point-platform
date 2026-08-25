import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Field, FormWizard, type WizardStep } from "@/components/forms/FormWizard";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useEmployees, useSaveLeave, workingDays } from "@/data/hooks";
import { newId } from "@/data/store";
import { LEAVE_TYPES, type LeaveRequest, type LeaveType } from "@/data/types";
import { useAuth } from "@/lib/auth";

export function LeaveDialog({
  leave,
  open,
  onOpenChange,
}: {
  leave?: LeaveRequest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveLeave();
  const { data: employees } = useEmployees();
  const { user, scope } = useAuth();
  const today = new Date().toISOString().slice(0, 10);

  const blank = useMemo<LeaveRequest>(
    () => ({
      id: newId("leave"),
      employeeId: user?.employeeId ?? employees?.[0]?.id ?? "",
      employeeName: "",
      department: employees?.[0]?.department ?? "Technique",
      type: "Congé annuel",
      startDate: today,
      endDate: today,
      days: workingDays(today, today),
      reason: "",
      status: "en attente",
      createdAt: new Date().toISOString(),
    }),
    [employees, today, user?.employeeId],
  );

  const [form, setForm] = useState<LeaveRequest>(() => leave ?? blank);

  useEffect(() => {
    if (open) setForm(leave ? { ...leave } : blank);
  }, [open, leave, blank]);

  function set<K extends keyof LeaveRequest>(key: K, value: LeaveRequest[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "startDate" || key === "endDate") {
        next.days = workingDays(next.startDate, next.endDate);
      }
      return next;
    });
  }

  const selectable = scope === "all" ? (employees ?? []) : (employees ?? []).filter((e) => e.id === user?.employeeId);

  function submit() {
    const employee = (employees ?? []).find((e) => e.id === form.employeeId);
    if (!employee) {
      toast.error("Sélectionnez un collaborateur");
      return;
    }
    if (form.days <= 0) {
      toast.error("La période doit contenir au moins un jour ouvrable");
      return;
    }
    save.mutate(
      {
        next: {
          ...form,
          employeeName: `${employee.firstName} ${employee.lastName}`,
          department: employee.department,
        },
        previous: leave ?? null,
        user: user?.name,
      },
      {
        onSuccess: () => {
          toast.success(leave ? "Demande mise à jour" : "Demande déposée", {
            description: `${form.type} · ${form.days} jour(s) ouvrable(s)`,
          });
          onOpenChange(false);
        },
      },
    );
  }

  const steps: WizardStep[] = [
    {
      key: "demande",
      label: "Demande",
      hint: "Collaborateur concerné et nature de l'absence.",
      content: (
        <>
          <Field label="Collaborateur" full>
            <Select value={form.employeeId} onValueChange={(v) => set("employeeId", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir un collaborateur" />
              </SelectTrigger>
              <SelectContent>
                {selectable.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.firstName} {e.lastName} · {e.department}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Type d'absence" full>
            <Select value={form.type} onValueChange={(v) => set("type", v as LeaveType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEAVE_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Motif / justification" htmlFor="l-reason" full>
            <Textarea id="l-reason" rows={4} value={form.reason} onChange={(e) => set("reason", e.target.value)} />
          </Field>
        </>
      ),
    },
    {
      key: "periode",
      label: "Période",
      hint: "Les jours ouvrables sont calculés hors vendredi et samedi.",
      content: (
        <>
          <Field label="Du" htmlFor="l-start">
            <Input
              id="l-start"
              type="date"
              value={form.startDate}
              onChange={(e) => set("startDate", e.target.value)}
            />
          </Field>
          <Field label="Au" htmlFor="l-end">
            <Input id="l-end" type="date" value={form.endDate} onChange={(e) => set("endDate", e.target.value)} />
          </Field>
          <div className="rounded-xl border border-border bg-surface p-4 sm:col-span-2">
            <p className="text-[0.68rem] uppercase tracking-[0.18em] text-muted-foreground">Durée décomptée</p>
            <p className="text-display mt-1 text-3xl">{form.days} j</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Jours ouvrables entre le {form.startDate} et le {form.endDate}.
            </p>
          </div>
          {scope === "all" && (
            <Field label="Statut" full hint="La Direction et les RH peuvent statuer immédiatement.">
              <Select value={form.status} onValueChange={(v) => set("status", v as LeaveRequest["status"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["en attente", "approuvé", "refusé", "annulé"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        </>
      ),
    },
  ];

  return (
    <FormWizard
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Congés et absences"
      title={leave ? "Modifier la demande" : "Nouvelle demande"}
      description="Déposez une demande de congé ou d'absence justifiée ; le décompte est automatique."
      steps={steps}
      submitLabel={leave ? "Enregistrer" : "Déposer la demande"}
      pending={save.isPending}
      onSubmit={submit}
    />
  );
}

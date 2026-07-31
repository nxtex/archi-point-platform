import { Loader2 } from "lucide-react";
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
import { useSaveEmployee, useSites } from "@/data/hooks";
import { newId } from "@/data/store";
import { DEPARTMENTS, type Department, type Employee } from "@/data/types";
import { useAuth } from "@/lib/auth";

function blank(): Employee {
  return {
    id: newId("emp"),
    employeeNumber: `AR-${Math.floor(Math.random() * 900 + 100)}`,
    firstName: "",
    lastName: "",
    role: "",
    department: "Technique",
    email: "",
    phone: "",
    photo: "",
    hiredAt: new Date().toISOString().slice(0, 10),
    status: "active",
    site: "",
    monthHours: 0,
    yearHours: 0,
    attendanceRate: 100,
    lateCount: 0,
    absenceCount: 0,
    justifiedCount: 0,
    contract: "CDI",
  };
}

export function EmployeeDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee?: Employee | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveEmployee();
  const { data: sites } = useSites();
  const { user } = useAuth();
  const [form, setForm] = useState<Employee>(() => employee ?? blank());

  useEffect(() => {
    if (open) setForm(employee ? { ...employee } : blank());
  }, [open, employee]);

  function set<K extends keyof Employee>(key: K, value: Employee[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      toast.error("Nom et prénom sont obligatoires");
      return;
    }
    save.mutate(
      { next: form, previous: employee ?? null, user: user?.name },
      {
        onSuccess: () => {
          toast.success(employee ? "Collaborateur mis à jour" : "Collaborateur créé", {
            description: `${form.firstName} ${form.lastName}`,
          });
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{employee ? "Modifier le collaborateur" : "Nouveau collaborateur"}</DialogTitle>
          <DialogDescription>
            Fiche RH : fonction, pôle, contrat, statut et rattachement à un chantier.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="e-fn">Prénom</Label>
            <Input id="e-fn" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-ln">Nom</Label>
            <Input id="e-ln" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-num">Matricule</Label>
            <Input
              id="e-num"
              value={form.employeeNumber}
              onChange={(e) => set("employeeNumber", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-role">Fonction</Label>
            <Input id="e-role" value={form.role} onChange={(e) => set("role", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Pôle</Label>
            <Select value={form.department} onValueChange={(v) => set("department", v as Department)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENTS.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Chantier de rattachement</Label>
            <Select value={form.site} onValueChange={(v) => set("site", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir un chantier" />
              </SelectTrigger>
              <SelectContent>
                {(sites ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.name}>
                    {s.name} · {s.city}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Contrat</Label>
            <Select value={form.contract} onValueChange={(v) => set("contract", v as Employee["contract"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["CDI", "CDD", "Freelance"].map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Statut</Label>
            <Select value={form.status} onValueChange={(v) => set("status", v as Employee["status"])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Actif</SelectItem>
                <SelectItem value="leave">En congé</SelectItem>
                <SelectItem value="inactive">Inactif</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-mail">E-mail professionnel</Label>
            <Input id="e-mail" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-phone">Téléphone</Label>
            <Input id="e-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-hired">Date d'entrée</Label>
            <Input
              id="e-hired"
              type="date"
              value={form.hiredAt.slice(0, 10)}
              onChange={(e) => set("hiredAt", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-photo">Photo (URL)</Label>
            <Input id="e-photo" value={form.photo} onChange={(e) => set("photo", e.target.value)} />
          </div>

          <DialogFooter className="sm:col-span-2">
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
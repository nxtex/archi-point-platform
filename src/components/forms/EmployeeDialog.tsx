import { Check, Copy, Loader2, MailPlus } from "lucide-react";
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
import { invitationLink } from "@/data/accounts";
import { useInviteEmployee, useSaveEmployee, useSites } from "@/data/hooks";
import { newId } from "@/data/store";
import { DEPARTMENTS, type Department, type Employee } from "@/data/types";
import { ROLES, useAuth, type Role } from "@/lib/auth";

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
  const invite = useInviteEmployee();
  const { data: sites } = useSites();
  const { user, canManageAccounts } = useAuth();
  const [form, setForm] = useState<Employee>(() => employee ?? blank());
  const [accountRole, setAccountRole] = useState<Role>("Employé");
  const [sendInvite, setSendInvite] = useState(true);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(employee ? { ...employee } : blank());
      setAccountRole("Employé");
      setSendInvite(true);
      setLink(null);
      setCopied(false);
    }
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
    const wantsInvite = !employee && sendInvite && canManageAccounts;
    if (wantsInvite && !/.+@.+\..+/.test(form.email)) {
      toast.error("Une adresse e-mail valide est requise pour envoyer l'invitation");
      return;
    }
    save.mutate(
      { next: form, previous: employee ?? null, user: user?.name },
      {
        onSuccess: () => {
          if (wantsInvite) {
            invite.mutate(
              { employee: form, role: accountRole, user: user?.name },
              {
                onSuccess: (invitation) => {
                  setLink(invitationLink(invitation.token));
                  toast.success("Invitation envoyée", {
                    description: `${form.email} · lien valable 7 jours`,
                  });
                },
              },
            );
            return;
          }
          toast.success(employee ? "Collaborateur mis à jour" : "Collaborateur créé", {
            description: `${form.firstName} ${form.lastName}`,
          });
          onOpenChange(false);
        },
      },
    );
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Lien copié");
    } catch {
      toast.error("Copie impossible — sélectionnez le lien manuellement");
    }
  }

  if (link) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Invitation prête</DialogTitle>
            <DialogDescription>
              {form.firstName} {form.lastName} reçoit ce lien sur {form.email} pour définir son mot de passe,
              ajouter sa photo et compléter ses informations. Rôle attribué : {accountRole}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="break-all font-mono text-xs text-muted-foreground">{link}</p>
            </div>
            <Button type="button" variant="outline" className="w-full" onClick={copyLink}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Lien copié" : "Copier le lien d'inscription"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Environnement de démonstration : l'e-mail n'est pas réellement expédié, transmettez le lien au
              collaborateur. L'invitation expire dans 7 jours.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => onOpenChange(false)}>
              Terminer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

          {!employee && canManageAccounts && (
            <div className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:col-span-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <MailPlus className="size-4 text-primary" /> Invitation à créer son compte
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Le collaborateur définit lui-même son mot de passe, sa photo et ses coordonnées.
                  </p>
                </div>
                <Button
                  type="button"
                  variant={sendInvite ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSendInvite((v) => !v)}
                >
                  {sendInvite ? "Activée" : "Désactivée"}
                </Button>
              </div>
              {sendInvite && (
                <div className="space-y-2">
                  <Label>Rôle d'accès du compte</Label>
                  <Select value={accountRole} onValueChange={(v) => setAccountRole(v as Role)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Direction : accès complet · RH : périmètre RH · autres rôles : uniquement leurs propres
                    données.
                  </p>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={save.isPending || invite.isPending}>
              {save.isPending || invite.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : !employee && sendInvite && canManageAccounts ? (
                "Créer et inviter"
              ) : (
                "Enregistrer"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
import { Check, Copy, MailPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ImageField } from "@/components/forms/ImageField";

import { Field, FormWizard, type WizardStep } from "@/components/forms/FormWizard";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { invitationLink } from "@/data/accounts";
import { initials } from "@/data/demo";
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

  const wantsInvite = !employee && sendInvite && canManageAccounts;

  function submit() {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      toast.error("Nom et prénom sont obligatoires");
      return;
    }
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
            <Button type="button" variant="outline" className="min-h-11 w-full" onClick={copyLink}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Lien copié" : "Copier le lien d'inscription"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Environnement de démonstration : l'e-mail n'est pas réellement expédié, transmettez le lien au
              collaborateur. L'invitation expire dans 7 jours.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" className="min-h-11" onClick={() => onOpenChange(false)}>
              Terminer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const steps: WizardStep[] = [
    {
      key: "identite",
      label: "Identité",
      hint: "État civil, matricule et photo du collaborateur.",
      content: (
        <>
          <Field label="Prénom" htmlFor="e-fn">
            <Input id="e-fn" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} required />
          </Field>
          <Field label="Nom" htmlFor="e-ln">
            <Input id="e-ln" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} required />
          </Field>
          <Field label="Matricule" htmlFor="e-num">
            <Input
              id="e-num"
              value={form.employeeNumber}
              onChange={(e) => set("employeeNumber", e.target.value)}
            />
          </Field>
          <Field label="Date d'entrée" htmlFor="e-hired">
            <Input
              id="e-hired"
              type="date"
              value={form.hiredAt.slice(0, 10)}
              onChange={(e) => set("hiredAt", e.target.value)}
            />
          </Field>
          <ImageField
            label="Photo de l'employé"
            value={form.photo}
            onChange={(v) => set("photo", v)}
            preview="avatar"
            hint="Lien vers une photo ou import depuis l'appareil."
          />
          <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 sm:col-span-2">
            <Avatar className="size-12">
              <AvatarImage src={form.photo} alt="" />
              <AvatarFallback>{initials(form.firstName || "A", form.lastName || "R")}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {form.firstName || "Prénom"} {form.lastName || "Nom"}
              </p>
              <p className="truncate text-xs text-muted-foreground">{form.employeeNumber}</p>
            </div>
          </div>
        </>
      ),
    },
    {
      key: "poste",
      label: "Poste et rattachement",
      hint: "Fonction, pôle, contrat et chantier d'affectation.",
      content: (
        <>
          <Field label="Fonction" htmlFor="e-role" full>
            <Input id="e-role" value={form.role} onChange={(e) => set("role", e.target.value)} />
          </Field>
          <Field label="Pôle">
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
          </Field>
          <Field label="Chantier de rattachement">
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
          </Field>
          <Field label="Contrat">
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
          </Field>
          <Field label="Statut">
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
          </Field>
        </>
      ),
    },
    {
      key: "contact",
      label: "Coordonnées",
      hint: "Adresse professionnelle et téléphone de contact.",
      content: (
        <>
          <Field label="E-mail professionnel" htmlFor="e-mail" full>
            <Input id="e-mail" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label="Téléphone" htmlFor="e-phone" full>
            <Input id="e-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </Field>
        </>
      ),
    },
  ];

  if (!employee && canManageAccounts) {
    steps.push({
      key: "acces",
      label: "Accès à la plateforme",
      hint: "Le collaborateur reçoit un lien pour créer son compte lui-même.",
      content: (
        <>
          <div className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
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
                className="min-h-11"
                onClick={() => setSendInvite((v) => !v)}
              >
                {sendInvite ? "Activée" : "Désactivée"}
              </Button>
            </div>
          </div>
          {sendInvite && (
            <Field
              label="Rôle d'accès du compte"
              full
              hint="Direction : accès complet · RH : périmètre RH · autres rôles : uniquement leurs propres données."
            >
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
            </Field>
          )}
        </>
      ),
    });
  }

  return (
    <FormWizard
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Ressources humaines"
      title={employee ? "Modifier le collaborateur" : "Nouveau collaborateur"}
      description="Dossier RH complet : identité, poste, coordonnées et accès à la plateforme."
      steps={steps}
      submitLabel={wantsInvite ? "Créer et inviter" : employee ? "Enregistrer les modifications" : "Créer la fiche"}
      pending={save.isPending || invite.isPending}
      onSubmit={submit}
      aside={
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs font-medium">
            {form.firstName || "Prénom"} {form.lastName || "Nom"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {form.role || "Fonction —"} · {form.department}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{form.site || "Aucun chantier"}</p>
        </div>
      }
    />
  );
}

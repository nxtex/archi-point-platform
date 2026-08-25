import { createFileRoute } from "@tanstack/react-router";
import { KeyRound, Loader2, ShieldCheck, UserCog } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PageHeader, Panel } from "@/components/kit";
import { ImageField } from "@/components/forms/ImageField";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useEmployees } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

export const Route = createFileRoute("/profil")({
  head: () => ({
    meta: [
      { title: "Mon profil — ArchiPoint." },
      {
        name: "description",
        content: "Gérez votre identité, votre photo, votre mot de passe et vos préférences d'affichage.",
      },
      { property: "og:title", content: "Mon profil — ArchiPoint." },
      { property: "og:description", content: "Profil utilisateur, sécurité du compte et préférences d'interface." },
      { property: "og:url", content: "/profil" },
    ],
    links: [{ rel: "canonical", href: "/profil" }],
  }),
  component: Page,
});

function Page() {
  const { user, scope, updateProfile, changePassword } = useAuth();
  const { theme, toggle } = useTheme();
  const { data: employees } = useEmployees();
  const record = (employees ?? []).find((e) => e.id === user?.employeeId) ?? null;

  const [name, setName] = useState(user?.name ?? "");
  const [photo, setPhoto] = useState(user?.photo ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setName(user?.name ?? "");
    setPhoto(user?.photo ?? "");
  }, [user?.name, user?.photo]);

  async function submitProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({ name, photo });
      toast.success("Profil mis à jour");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Mise à jour impossible");
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await changePassword({ current, password, confirm });
      setCurrent("");
      setPassword("");
      setConfirm("");
      toast.success("Mot de passe modifié");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Modification impossible");
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Mon compte"
        title="Profil et sécurité"
        description="Mettez à jour votre identité, votre photo et votre mot de passe. Votre rôle détermine les modules et les données visibles."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Informations personnelles" description="Nom affiché et photo de profil.">
          <form onSubmit={submitProfile} className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar className="size-16">
                <AvatarImage src={photo} alt="" />
                <AvatarFallback>{(name || "AR").slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user?.email}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="font-normal">
                    {user?.role}
                  </Badge>
                  <Badge variant="outline" className="font-normal">
                    {scope === "all" ? "Accès global" : "Accès personnel"}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="pf-name">Nom affiché</Label>
                <Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <ImageField label="Photo de profil" value={photo} onChange={setPhoto} preview="avatar" />
              </div>
            </div>

            <Button type="submit" className="min-h-11" disabled={savingProfile}>
              {savingProfile ? <Loader2 className="size-4 animate-spin" /> : <UserCog className="size-4" />}
              Enregistrer le profil
            </Button>
          </form>
        </Panel>

        <Panel title="Sécurité du compte" description="Mot de passe et préférences d'affichage.">
          <form onSubmit={submitPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="pf-cur">Mot de passe actuel</Label>
              <Input
                id="pf-cur"
                type="password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pf-new">Nouveau mot de passe</Label>
              <Input
                id="pf-new"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pf-cfm">Confirmation</Label>
              <Input
                id="pf-cfm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <Button type="submit" variant="outline" className="min-h-11 w-full" disabled={savingPassword}>
              {savingPassword ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              Modifier le mot de passe
            </Button>
          </form>

          <Separator className="my-5" />

          <div className="space-y-3">
            <p className="text-sm font-medium">Thème de l'interface</p>
            <div className="flex flex-wrap gap-2">
              {(["light", "dark"] as const).map((t) => (
                <Button
                  key={t}
                  type="button"
                  variant={theme === t ? "default" : "outline"}
                  className="min-h-11"
                  onClick={() => {
                    if (theme !== t) toggle();
                  }}
                >
                  {t === "light" ? "Clair" : "Sombre"}
                </Button>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      {record && (
        <Panel title="Fiche collaborateur rattachée" description="Données RH visibles depuis votre compte.">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Matricule", record.employeeNumber],
              ["Fonction", record.role || "—"],
              ["Pôle", record.department],
              ["Chantier", record.site || "—"],
              ["Contrat", record.contract],
              ["Entrée", record.hiredAt.slice(0, 10)],
              ["Heures du mois", `${record.monthHours} h`],
              ["Taux de présence", `${record.attendanceRate} %`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-border bg-surface p-3">
                <dt className="text-[0.62rem] uppercase tracking-[0.18em] text-muted-foreground">{label}</dt>
                <dd className="mt-1 truncate text-sm">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      )}

      {!record && (
        <Panel title="Compte de démonstration">
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            Ce compte n'est pas rattaché à une fiche collaborateur : les données affichées correspondent au
            périmètre {scope === "all" ? "global" : "personnel"} de votre rôle.
          </p>
        </Panel>
      )}
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { LogOut, MapPinned, Moon, Palette, ShieldCheck, Sun, UserCog } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useSites } from "@/data/hooks";
import { ROLES, useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

export const Route = createFileRoute("/parametres")({
  head: () => ({
    meta: [
      { title: "Paramètres — ArchiPoint." },
      { name: "description", content: "Profil, rôles et permissions, apparence, horaires de référence et géorepérage." },
      { property: "og:title", content: "Paramètres — ArchiPoint." },
      { property: "og:description", content: "Configuration de la plateforme : rôles, apparence, horaires et zones GPS." },
      { property: "og:url", content: "/parametres" },
    ],
    links: [{ rel: "canonical", href: "/parametres" }],
  }),
  component: Page,
});

function Page() {
  const { user, setRole, signOut, can } = useAuth();
  const { theme, toggle } = useTheme();
  const { data: sites } = useSites();
  const [startAt, setStartAt] = useState("08:30");
  const [endAt, setEndAt] = useState("17:00");
  const [tolerance, setTolerance] = useState("10");
  const [geofence, setGeofence] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [weeklyReport, setWeeklyReport] = useState(false);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Administration"
        title="Paramètres"
        description="Profil, rôles et permissions, apparence, règles d'horaires et zones de pointage GPS."
        actions={
          <Button variant="outline" onClick={signOut}>
            <LogOut className="size-4" /> Se déconnecter
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Profil" description="Session en cours" actions={<UserCog className="size-4 text-muted-foreground" />}>
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar className="size-14">
                <AvatarImage src={user?.photo} alt="" />
                <AvatarFallback>{user?.name.slice(0, 2).toUpperCase() ?? "AP"}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium">{user?.name ?? "—"}</p>
                <p className="truncate text-xs text-muted-foreground">{user?.email ?? "—"}</p>
              </div>
            </div>
            <Separator />
            <div className="space-y-2">
              <Label htmlFor="role">Rôle actif</Label>
              <Select value={user?.role ?? "Employé"} onValueChange={(v) => setRole(v as (typeof ROLES)[number])}>
                <SelectTrigger id="role">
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
            </div>
            <div className="flex flex-wrap gap-2">
              {["read", "write", "validate", "export", "admin"].map((p) => (
                <Badge key={p} variant={can(p) ? "secondary" : "outline"} className={can(p) ? "" : "opacity-50"}>
                  <ShieldCheck className="size-3" /> {p}
                </Badge>
              ))}
            </div>
          </div>
        </Panel>

        <Panel title="Apparence" description="Thème de l'interface" actions={<Palette className="size-4 text-muted-foreground" />}>
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant={theme === "light" ? "default" : "outline"}
                onClick={() => theme !== "light" && toggle()}
                className="justify-start"
              >
                <Sun className="size-4" /> Clair
              </Button>
              <Button
                variant={theme === "dark" ? "default" : "outline"}
                onClick={() => theme !== "dark" && toggle()}
                className="justify-start"
              >
                <Moon className="size-4" /> Sombre
              </Button>
            </div>
            <Separator />
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm">Alertes par e-mail</p>
                <p className="text-xs text-muted-foreground">Retards et absences non justifiées</p>
              </div>
              <Switch checked={emailAlerts} onCheckedChange={setEmailAlerts} aria-label="Alertes e-mail" />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm">Rapport hebdomadaire</p>
                <p className="text-xs text-muted-foreground">Synthèse envoyée chaque lundi à la direction</p>
              </div>
              <Switch checked={weeklyReport} onCheckedChange={setWeeklyReport} aria-label="Rapport hebdomadaire" />
            </div>
          </div>
        </Panel>

        <Panel title="Horaires de référence" description="Appliqués au calcul des retards">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="start">Heure d'arrivée</Label>
              <Input id="start" type="time" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end">Heure de départ</Label>
              <Input id="end" type="time" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="tol">Tolérance de retard (minutes)</Label>
              <Input id="tol" type="number" min={0} value={tolerance} onChange={(e) => setTolerance(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Button onClick={() => toast.success("Horaires enregistrés", { description: `${startAt} — ${endAt}` })}>
                Enregistrer les horaires
              </Button>
            </div>
          </div>
        </Panel>

        <Panel
          title="Géorepérage"
          description="Zones de pointage autorisées"
          actions={<MapPinned className="size-4 text-muted-foreground" />}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm">Contrôle GPS obligatoire</p>
                <p className="text-xs text-muted-foreground">Refuser les pointages hors du rayon défini</p>
              </div>
              <Switch checked={geofence} onCheckedChange={setGeofence} aria-label="Contrôle GPS" />
            </div>
            <Separator />
            {!sites ? (
              <TableSkeleton rows={4} cols={2} />
            ) : (
              <ul className="divide-y divide-border">
                {sites.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{s.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {s.city}, {s.country}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{s.radius} m</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
import { createFileRoute } from "@tanstack/react-router";
import { LogOut, MapPinned, Moon, Palette, ShieldCheck, Sun, UserCog } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { ChangeTimeline } from "@/components/kit/history";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useLogSettings, useSites } from "@/data/hooks";
import { ROLES, useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { useSettings } from "@/lib/settings";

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
  const { settings, update } = useSettings();
  const logSettings = useLogSettings();
  const [startAt, setStartAt] = useState(settings.startAt);
  const [endAt, setEndAt] = useState(settings.endAt);
  const [tolerance, setTolerance] = useState(String(settings.toleranceMinutes));
  const [pause, setPause] = useState(String(settings.pauseMinutes));
  const [hourlyRate, setHourlyRate] = useState(String(settings.hourlyRate));
  const [overtime, setOvertime] = useState(String(settings.overtimeMultiplier));
  const [radius, setRadius] = useState(String(settings.defaultRadius));

  useEffect(() => {
    setStartAt(settings.startAt);
    setEndAt(settings.endAt);
    setTolerance(String(settings.toleranceMinutes));
    setPause(String(settings.pauseMinutes));
    setHourlyRate(String(settings.hourlyRate));
    setOvertime(String(settings.overtimeMultiplier));
    setRadius(String(settings.defaultRadius));
  }, [settings]);

  const editable = can("admin") || can("validate");

  function saveHours() {
    const next = {
      startAt,
      endAt,
      toleranceMinutes: Number(tolerance) || 0,
      pauseMinutes: Number(pause) || 0,
      hourlyRate: Number(hourlyRate) || 0,
      overtimeMultiplier: Number(overtime) || 1,
    };
    const fields = [
      { field: "Heure d'arrivée", before: settings.startAt, after: next.startAt },
      { field: "Heure de départ", before: settings.endAt, after: next.endAt },
      { field: "Tolérance retard", before: `${settings.toleranceMinutes} min`, after: `${next.toleranceMinutes} min` },
      { field: "Pause déduite", before: `${settings.pauseMinutes} min`, after: `${next.pauseMinutes} min` },
      { field: "Taux horaire", before: String(settings.hourlyRate), after: String(next.hourlyRate) },
      {
        field: "Majoration heures sup.",
        before: String(settings.overtimeMultiplier),
        after: String(next.overtimeMultiplier),
      },
    ].filter((f) => f.before !== f.after);
    update(next);
    if (fields.length) logSettings.mutate({ label: "Règles horaires et paie", fields, user: user?.name });
    toast.success("Règles enregistrées", {
      description: `${next.startAt} — ${next.endAt} · pause ${next.pauseMinutes} min`,
    });
  }

  function toggleGeofence(value: boolean) {
    update({ geofenceRequired: value });
    logSettings.mutate({
      label: "Géorepérage",
      fields: [
        { field: "Contrôle GPS", before: settings.geofenceRequired ? "activé" : "désactivé", after: value ? "activé" : "désactivé" },
      ],
      user: user?.name,
    });
  }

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
              <Switch
                checked={settings.emailAlerts}
                onCheckedChange={(v) => update({ emailAlerts: v })}
                aria-label="Alertes e-mail"
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm">Rapport hebdomadaire</p>
                <p className="text-xs text-muted-foreground">Synthèse envoyée chaque lundi à la direction</p>
              </div>
              <Switch
                checked={settings.weeklyReport}
                onCheckedChange={(v) => update({ weeklyReport: v })}
                aria-label="Rapport hebdomadaire"
              />
            </div>
          </div>
        </Panel>

        <Panel
          title="Horaires, pause et paie"
          description="Appliqués au calcul des retards, des heures supplémentaires et de la paie"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="start">Heure d'arrivée</Label>
              <Input id="start" type="time" value={startAt} onChange={(e) => setStartAt(e.target.value)} disabled={!editable} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end">Heure de départ</Label>
              <Input id="end" type="time" value={endAt} onChange={(e) => setEndAt(e.target.value)} disabled={!editable} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tol">Tolérance de retard (minutes)</Label>
              <Input id="tol" type="number" min={0} value={tolerance} onChange={(e) => setTolerance(e.target.value)} disabled={!editable} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pause">Pause déduite (minutes)</Label>
              <Input id="pause" type="number" min={0} value={pause} onChange={(e) => setPause(e.target.value)} disabled={!editable} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rate">Taux horaire ({settings.currency})</Label>
              <Input id="rate" type="number" min={0} value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} disabled={!editable} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ot">Majoration heures supplémentaires</Label>
              <Input id="ot" type="number" step="0.05" min={1} value={overtime} onChange={(e) => setOvertime(e.target.value)} disabled={!editable} />
            </div>
            <div className="sm:col-span-2">
              <Button onClick={saveHours} disabled={!editable}>
                Enregistrer les règles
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
              <Switch
                checked={settings.geofenceRequired}
                onCheckedChange={toggleGeofence}
                aria-label="Contrôle GPS"
                disabled={!editable}
              />
            </div>
            <Separator />
            <div className="space-y-2">
              <Label htmlFor="radius">Rayon par défaut des nouveaux chantiers (m)</Label>
              <Input
                id="radius"
                type="number"
                min={20}
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                onBlur={() => update({ defaultRadius: Number(radius) || 200 })}
                disabled={!editable}
              />
            </div>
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

      <Panel title="Historique de configuration" description="Toute modification des règles est tracée">
        <ChangeTimeline scope="parametre" limit={8} emptyHint="Aucune modification de paramètre enregistrée." />
      </Panel>
    </div>
  );
}
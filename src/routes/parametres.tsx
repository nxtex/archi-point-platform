import { PUNCH_RADIUS_METERS } from "@/lib/geofence";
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
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useLogSettings, useSites } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { useSettings } from "@/lib/settings";
import { readGeminiConfig, saveGeminiConfig } from "@/lib/gemini";
import { KeyRound, LockKeyhole, UserRound, HardDrive, Link2Off } from "lucide-react";
import { completePersonalDriveRedirect, connectPersonalDrive, disconnectPersonalDrive, hasPersonalDriveConnection, savePersonalDriveConnection, subscribeToPersonalDriveAccount } from "@/lib/google-drive";

export const Route = createFileRoute("/parametres")({
  head: () => ({ meta: [
    { title: "Paramètres — ArchiPoint." },
    { name: "description", content: "Profil, apparence, horaires de référence et géorepérage." },
    { property: "og:title", content: "Paramètres — ArchiPoint." },
    { property: "og:description", content: "Configuration de la plateforme : apparence, horaires et zones GPS." },
    { property: "og:url", content: "/parametres" },
  ], links: [{ rel: "canonical", href: "/parametres" }] }),
  component: Page,
});

function Page() {
  const { user, signOut, can } = useAuth();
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
  const [geminiKey, setGeminiKey] = useState(() => readGeminiConfig().apiKey);
  const [geminiModel, setGeminiModel] = useState(() => readGeminiConfig().model);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [driveConnected, setDriveConnected] = useState(() => { try { return hasPersonalDriveConnection(); } catch { return false; } });
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveEmail, setDriveEmail] = useState("");

  useEffect(() => {
    const unsubscribe = subscribeToPersonalDriveAccount((account) => {
      setDriveConnected(!!account);
      setDriveEmail(account?.email ?? "");
    });
    let active = true;
    void completePersonalDriveRedirect().then((connection) => {
      if (!connection || !active) return;
      savePersonalDriveConnection(connection);
      setDriveConnected(true);
      setDriveEmail(connection.email);
      toast.success("Compte Google associé. Ouvrez Documents pour charger vos fichiers Drive.");
    }).catch((error) => {
      if (active) toast.error("Connexion Google impossible", { description: error instanceof Error ? error.message : "Erreur OAuth Google." });
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    setStartAt(settings.startAt); setEndAt(settings.endAt); setTolerance(String(settings.toleranceMinutes));
    setPause(String(settings.pauseMinutes)); setHourlyRate(String(settings.hourlyRate)); setOvertime(String(settings.overtimeMultiplier)); setRadius(String(settings.defaultRadius));
  }, [settings]);

  const editable = can("admin") || can("validate");

  function saveHours() {
    const next = { startAt, endAt, toleranceMinutes: Number(tolerance) || 0, pauseMinutes: Number(pause) || 0, hourlyRate: Number(hourlyRate) || 0, overtimeMultiplier: Number(overtime) || 1 };
    const fields = [
      { field: "Heure d'arrivée", before: settings.startAt, after: next.startAt }, { field: "Heure de départ", before: settings.endAt, after: next.endAt },
      { field: "Tolérance retard", before: `${settings.toleranceMinutes} min`, after: `${next.toleranceMinutes} min` }, { field: "Pause déduite", before: `${settings.pauseMinutes} min`, after: `${next.pauseMinutes} min` },
      { field: "Taux horaire", before: String(settings.hourlyRate), after: String(next.hourlyRate) }, { field: "Majoration heures sup.", before: String(settings.overtimeMultiplier), after: String(next.overtimeMultiplier) },
    ].filter((f) => f.before !== f.after);
    update(next);
    if (fields.length) logSettings.mutate({ label: "Règles horaires et paie", fields, user: user?.name });
    toast.success("Règles enregistrées", { description: `${next.startAt} — ${next.endAt} · pause ${next.pauseMinutes} min` });
  }

  function toggleGeofence(value: boolean) {
    update({ geofenceRequired: value });
    logSettings.mutate({ label: "Géorepérage", fields: [{ field: "Contrôle GPS", before: settings.geofenceRequired ? "activé" : "désactivé", after: value ? "activé" : "désactivé" }], user: user?.name });
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Administration" title="Paramètres" description="Profil, apparence, règles d'horaires et zones de pointage GPS." actions={<Button variant="outline" onClick={() => { void signOut(); }}><LogOut className="size-4" /> Se déconnecter</Button>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Informations personnelles" description="Informations du compte actuellement connecté" actions={<UserRound className="size-4 text-muted-foreground" />}>
          <div className="grid gap-3 sm:grid-cols-2"><div><Label>Nom complet</Label><p className="mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">{user?.name ?? "—"}</p></div><div><Label>Adresse e-mail</Label><p className="mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">{user?.email ?? "—"}</p></div><div><Label>Rôle</Label><p className="mt-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">{user?.role ?? "—"}</p></div></div>
        </Panel>
        <Panel title="Google Drive personnel" description="Connectez votre propre compte Google pour retrouver vos documents Drive dans ArchiPoint." actions={<HardDrive className="size-4 text-muted-foreground" />}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{driveConnected ? (driveEmail || "Compte Google associé") : "Aucun compte Google associé"}</p>
                <p className="text-xs text-muted-foreground">{driveConnected ? "La connexion Google est liée à votre compte ArchiPoint." : "Chaque utilisateur connecte son propre Google Drive."}</p>
              </div>
              <Badge variant={driveConnected ? "secondary" : "outline"}>{driveConnected ? "Associé" : "Déconnecté"}</Badge>
            </div>
            {driveConnected ? (
              <Button type="button" variant="outline" disabled={driveBusy} onClick={async () => {
                setDriveBusy(true);
                try { await disconnectPersonalDrive(); setDriveConnected(false); toast.success("Compte Google personnel déconnecté."); }
                catch (error) { toast.error("Déconnexion impossible", { description: error instanceof Error ? error.message : "Erreur inconnue" }); }
                finally { setDriveBusy(false); }
              }}><Link2Off className="size-4" /> Déconnecter Google Drive</Button>
            ) : (
              <Button type="button" disabled={driveBusy} onClick={async () => {
                setDriveBusy(true);
                try { const connection = await connectPersonalDrive(); savePersonalDriveConnection(connection); setDriveConnected(true); setDriveEmail(connection.email); toast.success("Compte Google associé. Ouvrez Documents pour charger vos fichiers Drive."); }
                catch (error) { toast.error("Connexion Google impossible", { description: error instanceof Error ? error.message : "Vérifiez que Google est activé dans Firebase Authentication." }); }
                finally { setDriveBusy(false); }
              }}><HardDrive className="size-4" /> {driveBusy ? "Connexion en cours…" : "Connecter mon Google Drive"}</Button>
            )}
            <p className="text-xs leading-5 text-muted-foreground">ArchiPoint demande un accès complet à votre Google Drive pour consulter et gérer vos fichiers. Votre compte Google reste personnel et n'est pas partagé avec l'organisation. L'activation du fournisseur Google dans Firebase Authentication est nécessaire.</p>
          </div>
        </Panel>
        <Panel title="API & IA — Google Gemini" description="Connecte Archi IA à ton compte Google AI Studio via la nouvelle Interactions API. Modèle gratuit par défaut : Gemini 3.5 Flash-Lite." actions={<KeyRound className="size-4 text-muted-foreground" />}>
          <div className="space-y-4"><div className="space-y-2"><Label htmlFor="gemini-key">Clé API Gemini</Label><div className="flex gap-2"><Input id="gemini-key" type={showGeminiKey ? "text" : "password"} autoComplete="off" value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} placeholder="Colle ta clé API Google AI Studio" /><Button type="button" variant="outline" onClick={() => setShowGeminiKey((v) => !v)}>{showGeminiKey ? "Masquer" : "Afficher"}</Button></div></div><div className="space-y-2"><Label htmlFor="gemini-model">Modèle</Label><select id="gemini-model" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={geminiModel} onChange={(e) => setGeminiModel(e.target.value)}><option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite — gratuit selon quota</option></select></div><div className="flex flex-wrap gap-2"><Button onClick={() => { saveGeminiConfig({ apiKey: geminiKey.trim(), model: geminiModel }); toast.success("Configuration Gemini enregistrée sur cet appareil."); }}>Enregistrer la configuration</Button><Button variant="outline" disabled={testingGemini || !geminiKey.trim()} onClick={async () => { setTestingGemini(true); try { saveGeminiConfig({ apiKey: geminiKey.trim(), model: geminiModel }); const { askGemini } = await import("@/lib/gemini"); const answer = await askGemini("Réponds uniquement : Connexion Gemini réussie."); toast.success(answer); } catch (error) { toast.error("Test Gemini échoué", { description: error instanceof Error ? error.message : "Erreur inconnue" }); } finally { setTestingGemini(false); } }}>{testingGemini ? "Test en cours…" : "Tester la connexion"}</Button></div><p className="text-xs text-muted-foreground">La clé est stockée uniquement dans le stockage local de ce navigateur. Ne la partage pas. L'offre gratuite a des quotas et des conditions d'utilisation propres à Google.</p><a className="text-xs text-primary underline underline-offset-4" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer">Créer une clé API dans Google AI Studio ↗</a></div>
        </Panel>
        <Panel title="Sécurité & confidentialité" description="État des protections locales" actions={<LockKeyhole className="size-4 text-muted-foreground" />}>
          <div className="space-y-3 text-sm"><div className="flex items-center justify-between gap-3"><span>Clé API Gemini</span><Badge variant="outline">{geminiKey ? "Configurée sur cet appareil" : "Non configurée"}</Badge></div><Separator /><p className="text-xs leading-5 text-muted-foreground">La clé API est conservée dans le navigateur et n'est pas synchronisée avec Firestore. Les demandes envoyées à Gemini sont traitées par Google selon les conditions de l'offre utilisée. Évite d'envoyer des données personnelles ou confidentielles dans les prompts.</p><Button type="button" variant="outline" size="sm" onClick={() => { saveGeminiConfig({ apiKey: "", model: geminiModel }); setGeminiKey(""); toast.success("Clé locale effacée."); }}>Effacer la clé de cet appareil</Button></div>
        </Panel>
        <Panel title="Design & interface" description="Préférences d'apparence de l'application" actions={<Palette className="size-4 text-muted-foreground" />}>
          <div className="grid grid-cols-2 gap-3"><Button variant={theme === "light" ? "default" : "outline"} onClick={() => theme !== "light" && toggle()}><Sun className="size-4" /> Clair</Button><Button variant={theme === "dark" ? "default" : "outline"} onClick={() => theme !== "dark" && toggle()}><Moon className="size-4" /> Sombre</Button></div>
        </Panel>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Profil" description="Session en cours" actions={<UserCog className="size-4 text-muted-foreground" />}>
          <div className="space-y-5">
            <div className="flex items-center gap-4"><Avatar className="size-14"><AvatarImage src={user?.photo} alt="" /><AvatarFallback>{user?.name.slice(0, 2).toUpperCase() ?? "AP"}</AvatarFallback></Avatar><div className="min-w-0"><p className="truncate font-medium">{user?.name ?? "—"}</p><p className="truncate text-xs text-muted-foreground">{user?.email ?? "—"}</p></div></div>
            <Separator />
            <div className="space-y-2"><Label>Rôle</Label><div className="rounded-lg border border-border bg-surface px-3 py-2 text-sm">{user?.role ?? "—"}</div><p className="text-xs text-muted-foreground">Le rôle est géré depuis le profil Firestore et ne peut pas être modifié depuis l'interface.</p></div>
            <div className="flex flex-wrap gap-2">{["read", "write", "validate", "export", "admin", "payroll"].map((p) => <Badge key={p} variant={can(p) ? "secondary" : "outline"} className={can(p) ? "" : "opacity-50"}><ShieldCheck className="size-3" /> {p}</Badge>)}</div>
          </div>
        </Panel>
        <Panel title="Apparence" description="Thème de l'interface" actions={<Palette className="size-4 text-muted-foreground" />}>
          <div className="space-y-5"><div className="grid grid-cols-2 gap-3"><Button variant={theme === "light" ? "default" : "outline"} onClick={() => theme !== "light" && toggle()} className="justify-start"><Sun className="size-4" /> Clair</Button><Button variant={theme === "dark" ? "default" : "outline"} onClick={() => theme !== "dark" && toggle()} className="justify-start"><Moon className="size-4" /> Sombre</Button></div><Separator /><div className="flex items-center justify-between gap-4"><div><p className="text-sm">Alertes par e-mail</p><p className="text-xs text-muted-foreground">Retards et absences non justifiées</p></div><Switch checked={settings.emailAlerts} onCheckedChange={(v) => update({ emailAlerts: v })} aria-label="Alertes e-mail" /></div><div className="flex items-center justify-between gap-4"><div><p className="text-sm">Rapport hebdomadaire</p><p className="text-xs text-muted-foreground">Synthèse envoyée chaque lundi à la direction</p></div><Switch checked={settings.weeklyReport} onCheckedChange={(v) => update({ weeklyReport: v })} aria-label="Rapport hebdomadaire" /></div></div>
        </Panel>
        <div id="orb-settings" className="scroll-mt-24"><Panel title="Orb — Assistant IA" description="Personnalisez le rendu visuel de l’Orb dans ArchiAI. Ces préférences sont enregistrées avec les paramètres de votre organisation.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="orb-form">Forme</Label><select id="orb-form" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={settings.orbForm ?? "spatial"} onChange={(e) => update({ orbForm: e.target.value as "particles" | "planetary" | "spatial" })}><option value="particles">Particules</option><option value="planetary">Planétaire</option><option value="spatial">Spatial</option></select></div>
            <div className="space-y-2"><Label htmlFor="orb-palette">Palette de couleurs</Label><select id="orb-palette" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={settings.orbPalette ?? "archi-red"} onChange={(e) => update({ orbPalette: e.target.value as "archi-red" | "nebula" | "cosmic-blue" | "solar-gold" | "emerald" | "polar-white" })}><option value="archi-red">Archi Red</option><option value="nebula">Nébuleuse</option><option value="cosmic-blue">Bleu cosmique</option><option value="solar-gold">Or solaire</option><option value="emerald">Émeraude</option><option value="polar-white">Blanc polaire</option></select></div>
            <div className="flex items-center justify-between gap-4 sm:col-span-2"><div><p className="text-sm">Anneau orbital</p><p className="text-xs text-muted-foreground">Afficher l’anneau autour de l’Orb</p></div><Switch checked={settings.orbRing ?? false} onCheckedChange={(v) => update({ orbRing: v })} aria-label="Anneau orbital" /></div>
          </div>
        </Panel></div>
        <Panel title="Horaires, pause et paie" description="Appliqués au calcul des retards, des heures supplémentaires et de la paie"><div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="start">Heure d'arrivée</Label><Input id="start" type="time" value={startAt} onChange={(e) => setStartAt(e.target.value)} disabled={!editable} /></div><div className="space-y-2"><Label htmlFor="end">Heure de départ</Label><Input id="end" type="time" value={endAt} onChange={(e) => setEndAt(e.target.value)} disabled={!editable} /></div>
          <div className="space-y-2"><Label htmlFor="tol">Tolérance de retard (minutes)</Label><Input id="tol" type="number" min={0} value={tolerance} onChange={(e) => setTolerance(e.target.value)} disabled={!editable} /></div><div className="space-y-2"><Label htmlFor="pause">Pause déduite (minutes)</Label><Input id="pause" type="number" min={0} value={pause} onChange={(e) => setPause(e.target.value)} disabled={!editable} /></div>
          <div className="space-y-2"><Label htmlFor="rate">Taux horaire ({settings.currency})</Label><Input id="rate" type="number" min={0} value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} disabled={!editable} /></div><div className="space-y-2"><Label htmlFor="ot">Majoration heures supplémentaires</Label><Input id="ot" type="number" step="0.05" min={1} value={overtime} onChange={(e) => setOvertime(e.target.value)} disabled={!editable} /></div>
          <div className="sm:col-span-2"><Button onClick={saveHours} disabled={!editable}>Enregistrer les règles</Button></div>
        </div></Panel>
        <Panel title="Géorepérage" description="Zones de pointage autorisées" actions={<MapPinned className="size-4 text-muted-foreground" />}><div className="space-y-5"><div className="flex items-center justify-between gap-4"><div><p className="text-sm">Contrôle GPS obligatoire</p><p className="text-xs text-muted-foreground">Refuser les pointages hors du rayon défini</p></div><Switch checked={settings.geofenceRequired} onCheckedChange={toggleGeofence} aria-label="Contrôle GPS" disabled={!editable} /></div><Separator /><div className="space-y-2"><Label htmlFor="radius">Rayon de pointage (fixe, en m)</Label><Input id="radius" type="number" min={20} value={String(PUNCH_RADIUS_METERS)} onChange={(e) => setRadius(e.target.value)} onBlur={() => update({ defaultRadius: Number(radius) || 200 })} disabled={!editable} /></div>{!sites ? <TableSkeleton rows={4} cols={2} /> : <ul className="divide-y divide-border">{sites.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><span className="block truncate text-sm">{s.name}</span><span className="block truncate text-xs text-muted-foreground">{s.city}, {s.country}</span></span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{s.radius} m</span></li>)}</ul>}</div></Panel>
      </div>
      <Panel title="Historique de configuration" description="Toute modification des règles est tracée"><ChangeTimeline scope="parametre" limit={8} emptyHint="Aucune modification de paramètre enregistrée." /></Panel>
    </div>
  );
}

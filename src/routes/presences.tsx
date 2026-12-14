import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleSlash2, MapPin, Settings2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { KpiCard, PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { ChangeTimeline } from "@/components/kit/history";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import SiteMap from "@/components/map/SiteMap";
import { useEmployees, useSites } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { notifyEmployee, notifyLateCheckIn } from "@/lib/notifications";
import { ARCHIMED_OFFICE, DEFAULT_PRESENCE_POLICY, PUNCH_RADIUS_METERS, decidePunch, distanceMeters, getBestPosition, gpsErrorMessage, isOnApprovedLeave, listPresenceLeaveBlocks, listPresencePolicies, listPresenceRecords, resolveEmployeeUserId, savePresencePolicy, savePresenceRecord, withOffice, type PresenceMode, type PresencePolicy, type PresenceRecord } from "@/lib/presence";

export const Route = createFileRoute("/presences")({ head: () => ({ meta: [{ title: "Présences — ArchiPoint." }, { name: "description", content: "Pointage et gestion des présences." }] }), component: AttendancePage });

const MANAGER_ROLES = new Set(["Direction", "RH", "Chef de projet", "Conducteur de travaux"]);
const EXCLUDED_ROLE = "Direction";
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
const clock = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
function AttendancePage() {
  const { user } = useAuth();
  const manager = !!user && MANAGER_ROLES.has(user.role);
  const excludedFromPunch = user?.role === EXCLUDED_ROLE;
  const org = user?.organizationId ?? "";
  const { data: employees = [], isLoading: loadingEmployees } = useEmployees();
  const { data: sites = [] } = useSites();
  const collaborators = useMemo(() => employees.filter((item) => (item as { role?: string }).role !== EXCLUDED_ROLE), [employees]);
  // Seuls les collaborateurs non inactifs entrent dans le calcul quotidien.
  // Sans pointage PRESENT pour la date, le statut quotidien est ABSENT.
  const [employeeId, setEmployeeId] = useState(user?.employeeId ?? "");
  const [mode, setMode] = useState<PresenceMode>("site");
  const [mobileSite, setMobileSite] = useState("");
  const [fixedSite, setFixedSite] = useState("");
  const [comment, setComment] = useState("");
  const [mapPosition, setMapPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [, setMapPositionAt] = useState<number | null>(null);
  const [, setMapAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const date = today();
  const qc = useQueryClient();
  const selectedEmployee = collaborators.find((item) => item.id === employeeId) ?? (user?.employeeId ? collaborators.find((item) => item.id === user.employeeId) : undefined);

  const { data: policies = [] } = useQuery({ queryKey: ["presence-policies", org, manager ? "all" : employeeId], queryFn: () => firebaseConfigured && org ? listPresencePolicies(requireFirebase().db, org, manager ? undefined : employeeId) : Promise.resolve([]), enabled: !!org && !!user });
  const { data: records = [], isLoading: loadingRecords } = useQuery({ queryKey: ["presence-records", org, user?.uid, manager], queryFn: () => firebaseConfigured && org && user ? listPresenceRecords(requireFirebase().db, org, user.uid, manager) : Promise.resolve([]), enabled: !!org && !!user });
  const { data: leaves = [] } = useQuery({ queryKey: ["presence-leaves", org, user?.uid, manager], queryFn: () => firebaseConfigured && org && user ? listPresenceLeaveBlocks(requireFirebase().db, org, user.uid, manager) : Promise.resolve([]), enabled: !!org && !!user });

  const assignedSites = useMemo(() => sites.filter((site) => selectedEmployee?.id && site.team.includes(selectedEmployee.id)), [selectedEmployee, sites]);
  const fixedSiteOptions = useMemo(() => [ARCHIMED_OFFICE, ...assignedSites], [assignedSites]);

  const policy = policies.find((item) => item.employeeId === selectedEmployee?.id);
  const effective = useMemo<PresencePolicy>(() => policy ?? { id: selectedEmployee?.id ?? "", organizationId: org, employeeId: selectedEmployee?.id ?? "", ...DEFAULT_PRESENCE_POLICY, fixedSiteId: null, fixedSiteName: null, updatedAt: "", updatedBy: "" }, [org, policy, selectedEmployee]);
  const current = records.find((record) => record.employeeId === selectedEmployee?.id && record.date === date);
  const hasValidCheckIn = current?.state === "present" && typeof current.checkIn === "string" && current.checkIn.length > 0;
  const leave = selectedEmployee ? isOnApprovedLeave(date, leaves.filter((item) => item.employeeId === selectedEmployee.id)) : null;
  const canStartPunch = (!current || current.state === "absent" || !hasValidCheckIn) && !leave;
  // Les anciennes absences enregistrées manuellement restent pointables : elles deviennent présentes après validation du pointage.
  const modes = useMemo<PresenceMode[]>(() => [
    ...(effective.workMode === "fixed_site" ? ["site" as const] : []),
    ...(effective.workMode === "mobile" && effective.allowMobileSiteSelection ? ["mobile" as const] : []),
    ...(effective.allowNoGeolocation ? ["no_geolocation" as const] : []),
    ...(effective.allowTelework ? ["telework" as const] : []),
  ], [effective]);
  const activeMode = modes.includes(mode) ? mode : modes[0] ?? "site";

  const saveRecord = useMutation({ mutationFn: (record: PresenceRecord) => savePresenceRecord(requireFirebase().db, record), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["presence-records"] }); toast.success("Présence enregistrée"); }, onError: () => toast.error("Impossible d'enregistrer la présence. Veuillez réessayer.") });
  const savePolicy = useMutation({ mutationFn: (p: PresencePolicy) => savePresencePolicy(requireFirebase().db, p), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["presence-policies"] }); toast.success("Configuration enregistrée"); }, onError: () => toast.error("Impossible d'enregistrer la configuration. Veuillez réessayer.") });

  const punch = () => {
    if (!selectedEmployee || !user || excludedFromPunch) return;
    if (leave) { toast.error("Pointage indisponible", { description: `${leave.type} approuvé du ${leave.startDate} au ${leave.endDate}.` }); return; }
    if (current?.checkIn && !current.checkOut) { saveRecord.mutate({ ...current, checkOut: clock(), updatedAt: new Date().toISOString(), updatedBy: user.uid }); return; }
    if (current?.checkOut) { toast.error("La journée est déjà clôturée."); return; }
    const write = (coords?: { latitude: number; longitude: number; accuracy: number | null }) => {
      const decision = decidePunch(selectedEmployee, effective, sites, { mode: activeMode, siteId: activeMode === "mobile" ? mobileSite : fixedSite, latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null }, date);
      if (!decision.allowed) { toast.error("Pointage refusé", { description: decision.reason ?? "Action non autorisée." }); return; }
      const now = new Date().toISOString();
      const record: PresenceRecord = { id: `${selectedEmployee.id}_${date}`, organizationId: org, employeeId: selectedEmployee.id, userId: user.uid, createdByUid: current?.createdByUid ?? user.uid, date, checkIn: clock(), checkOut: null, mode: activeMode, state: "present", siteId: decision.site?.id ?? null, siteName: decision.site?.name ?? (activeMode === "telework" ? "Télétravail" : ""), latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null, distanceMeters: decision.distanceMeters, geolocationUsed: !!coords, authorization: decision.authorization, refusalReason: null, comment: comment.trim(), createdAt: current?.createdAt ?? now, updatedAt: now, updatedBy: user.uid };
      saveRecord.mutate(record, { onSuccess: () => { if (firebaseConfigured && record.checkIn) void notifyLateCheckIn(requireFirebase().db, org, { uid: user.uid, employeeName: `${selectedEmployee.firstName} ${selectedEmployee.lastName}`, checkIn: record.checkIn, date }); } });
    };
    if (activeMode === "site" && !fixedSite) return toast.error("Sélectionnez un chantier ou le Bureau Archimed.");
    if (activeMode === "mobile" && !mobileSite) return toast.error("Sélectionnez un chantier.");
    if (activeMode === "telework" || activeMode === "no_geolocation") return write();
    // Toujours une position fraîche : réutiliser une position récente pouvait valider un pointage après un déplacement.
    setLocating(true);
    getBestPosition()
      .then((fix) => {
        setMapPosition({ lat: fix.latitude, lng: fix.longitude });
        setMapPositionAt(Date.now());
        setMapAccuracy(fix.accuracy);
        write(fix);
      })
      .catch((error) => toast.error(gpsErrorMessage(error)))
      .finally(() => setLocating(false));
  };

  const mark = async (state: "absent" | "leave") => {
    if (!manager || !selectedEmployee || !user) return;
    let targetUid: string | null = null;
    try {
      targetUid = await resolveEmployeeUserId(requireFirebase().db, org, selectedEmployee.id);
    } catch {
      { toast.error("Impossible de retrouver le compte de cet employé. Veuillez réessayer."); return; }
    }
    if (!targetUid) { toast.error("Aucun compte utilisateur n'est lié à cet employé."); return; }
    const record: PresenceRecord = { id: `${selectedEmployee.id}_${date}`, organizationId: org, employeeId: selectedEmployee.id, userId: targetUid, createdByUid: current?.createdByUid ?? user.uid, date, checkIn: null, checkOut: null, mode: "site", state, siteId: null, siteName: "", latitude: null, longitude: null, accuracy: null, distanceMeters: null, geolocationUsed: false, authorization: "standard", refusalReason: null, comment: comment.trim() || (state === "absent" ? "Absence enregistrée par le responsable." : "Congé enregistré par le responsable."), createdAt: current?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), updatedBy: user.uid };
    const targetUserId = targetUid;
    saveRecord.mutate(record, { onSuccess: () => { if (firebaseConfigured && targetUserId !== user.uid) void notifyEmployee(requireFirebase().db, org, user.uid, selectedEmployee.id, targetUserId, { type: state === "absent" ? "absence" : "conge", severity: state === "absent" ? "warning" : "info", title: state === "absent" ? "Absence enregistrée" : "Congé enregistré", detail: state === "absent" ? `Une absence a été enregistrée pour le ${date}.` : `Un congé a été enregistré pour le ${date}.`, entityType: "attendances", entityId: record.id }); } });
  };

  const editPolicy = () => { if (!selectedEmployee) return; setDraft({ ...effective }); };
  const openPolicyEditor = (id: string) => { const employee = collaborators.find((item) => item.id === id); if (!employee) return; setEmployeeId(id); const employeePolicy = policies.find((item) => item.employeeId === id); setDraft(employeePolicy ?? { id, organizationId: org, employeeId: id, ...DEFAULT_PRESENCE_POLICY, updatedAt: "", updatedBy: "" }); };
  const [draft, setDraft] = useState<PresencePolicy | null>(null);
  const saveDraft = () => { if (!draft || !user) return; savePolicy.mutate({ ...draft, fixedSiteId: null, fixedSiteName: null, updatedAt: new Date().toISOString(), updatedBy: user.uid }); setDraft(null); };
  const dailyCollaborators = collaborators.filter((employee) => employee.status === "active");
  const presentEmployeeIds = new Set(records.filter((record) => record.date === date && typeof record.checkIn === "string" && record.checkIn.length > 0 && !["absent", "refused", "leave"].includes(record.state)).map((record) => record.employeeId));
  const presentCount = dailyCollaborators.filter((employee) => presentEmployeeIds.has(employee.id)).length;
  const stats = { present: presentCount, absent: Math.max(0, dailyCollaborators.length - presentCount) };
  const mapSites = withOffice(sites);
  const mapPoints = mapSites.filter((site) => Number.isFinite(site.lat) && Number.isFinite(site.lng)).map((site) => ({ id: site.id, name: site.name, city: site.city, lat: site.lat, lng: site.lng, radius: PUNCH_RADIUS_METERS }));
  const activeSite = activeMode === "mobile" ? mapSites.find((site) => site.id === mobileSite) : fixedSiteOptions.find((site) => site.id === fixedSite);
  const mapActive = activeSite && Number.isFinite(activeSite.lat) && Number.isFinite(activeSite.lng)
    ? { id: activeSite.id, name: activeSite.name, city: activeSite.city, lat: activeSite.lat, lng: activeSite.lng, radius: PUNCH_RADIUS_METERS }
    : mapPoints[0] ?? null;
  const activeSiteForMap = mapActive;
  const distanceToActiveSite = useMemo(() => (mapPosition && activeSiteForMap ? Math.round(distanceMeters(mapPosition.lat, mapPosition.lng, activeSiteForMap.lat, activeSiteForMap.lng)) : null), [activeSiteForMap, mapPosition]);

  const locateForMap = () => {
    setLocating(true);
    getBestPosition()
      .then((fix) => {
        setMapPosition({ lat: fix.latitude, lng: fix.longitude });
        setMapPositionAt(Date.now());
        setMapAccuracy(fix.accuracy);
        toast.success("Position récupérée.", fix.accuracy !== null ? { description: `Précision ±${Math.round(fix.accuracy)} m` } : {});
      })
      .catch((error) => toast.error(gpsErrorMessage(error)))
      .finally(() => setLocating(false));
  };

  return (
    <div className="space-y-8">
    <PageHeader eyebrow="Ressources humaines" title="Présences" description="Un espace simple pour pointer, suivre les journées et gérer les règles de présence." />
    {manager && <Panel title="Collaborateurs" description="Sélectionnez une personne pour gérer sa configuration de présence." bodyClassName="p-0"><div className="divide-y divide-border">{loadingEmployees ? <div className="p-5"><TableSkeleton rows={6} cols={3} /></div> : collaborators.length === 0 ? <div className="p-6 text-sm text-muted-foreground">Aucun collaborateur disponible.</div> : collaborators.map((item) => { const p = policies.find((entry) => entry.employeeId === item.id); return <div key={item.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{item.firstName} {item.lastName}</p><p className="text-xs text-muted-foreground">{p ? (p.workMode === "mobile" ? "Mobile" : "Choix du lieu au pointage") : "Configuration à définir"}</p></div><Button variant="outline" onClick={() => openPolicyEditor(item.id)}><Settings2 className="size-4" />Gérer</Button></div>; })}</div></Panel>}

    {!excludedFromPunch && <div data-guide="presence-page" className="space-y-6">
      <Panel title="Carte de pointage" description={mapActive ? `${mapActive.name} · zone de pointage ${PUNCH_RADIUS_METERS} m` : "Aucun chantier géolocalisé disponible."}>
        {mapActive ? <div data-guide="presence-map" className="overflow-hidden rounded-xl border border-border">
          <SiteMap points={mapPoints} active={mapActive} position={mapPosition} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface p-3">
            <div className="space-y-1 text-xs text-muted-foreground">
              <span>{mapPosition ? "Position GPS partagée avec le contrôle de pointage." : "La carte affiche les chantiers et leur zone de pointage."}</span>
              {distanceToActiveSite !== null && <p className={distanceToActiveSite <= PUNCH_RADIUS_METERS ? "font-medium text-success" : "font-medium text-destructive"}>{distanceToActiveSite} m du chantier · rayon autorisé {PUNCH_RADIUS_METERS} m</p>}
            </div>
            <Button variant="outline" size="sm" onClick={locateForMap} disabled={locating}><MapPin className="size-4" />{locating ? "Localisation…" : "Afficher ma position"}</Button>
          </div>
        </div> : <div className="flex h-[420px] items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 text-sm text-muted-foreground">Aucun chantier avec coordonnées GPS.</div>}
      </Panel>

      <div className="grid gap-4 sm:grid-cols-2"><KpiCard label="Présents aujourd'hui" value={stats.present} icon={CheckCircle2} loading={loadingRecords || loadingEmployees} /><KpiCard label="Absents aujourd'hui" value={stats.absent} icon={CircleSlash2} loading={loadingRecords || loadingEmployees} /></div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div>
          <Panel title="Pointage du jour" description={selectedEmployee ? `${selectedEmployee.firstName} ${selectedEmployee.lastName} · ${date}` : "Aucun collaborateur sélectionné."}>
            {!selectedEmployee ? (
              <p className="text-sm text-muted-foreground">Sélectionnez un collaborateur dans la liste ci-dessus.</p>
            ) : (
              <div className="space-y-5">
                <div className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${hasValidCheckIn ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                  {hasValidCheckIn ? "Présent · pointage effectué" : "Absent · en attente du pointage"}
                </div>
                {manager && <div className="space-y-2"><Label>Collaborateur</Label><Select value={employeeId} onValueChange={setEmployeeId}><SelectTrigger><SelectValue placeholder="Choisir un collaborateur" /></SelectTrigger><SelectContent>{collaborators.map((item) => <SelectItem key={item.id} value={item.id}>{item.firstName} {item.lastName}</SelectItem>)}</SelectContent></Select></div>}
                {leave && <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">Cette journée est couverte par un congé approuvé. Aucun pointage ne sera enregistré.</div>}
                {canStartPunch && modes.length > 0 && (
                  <>
                    <div data-guide="presence-mode" className="space-y-2">
                      <Label>Mode</Label>
                      <Select value={activeMode} onValueChange={(value) => setMode(value as PresenceMode)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {modes.map((item) => (
                            <SelectItem key={item} value={item}>
                              {item === "site" ? "Chantier fixe" : item === "mobile" ? "Mobile" : item === "no_geolocation" ? "Sans géolocalisation" : "Télétravail"}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {activeMode === "site" && (
                      <div data-guide="presence-location" className="space-y-2">
                        <Label>Lieu de pointage</Label>
                        <Select value={fixedSite} onValueChange={setFixedSite}>
                          <SelectTrigger><SelectValue placeholder="Choisir un chantier ou le Bureau Archimed" /></SelectTrigger>
                          <SelectContent>
                            {fixedSiteOptions.map((site) => (
                              <SelectItem key={site.id} value={site.id}>{site.name}{site.city ? ` · ${site.city}` : ""}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    {activeMode === "mobile" && (
                      <div data-guide="presence-location" className="space-y-2">
                        <Label>Chantier du jour</Label>
                        <Select value={mobileSite} onValueChange={setMobileSite}>
                          <SelectTrigger><SelectValue placeholder="Choisir un chantier" /></SelectTrigger>
                          <SelectContent>
                            {mapSites.map((site) => (
                              <SelectItem key={site.id} value={site.id}>{site.name}{site.city ? ` · ${site.city}` : ""}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="space-y-2"><Label>Commentaire</Label><Textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Ajouter une précision si nécessaire…" /></div>
                    <div data-guide="presence-punch"><Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending || locating}><MapPin className="size-4" />{locating ? "Localisation en cours…" : "Pointer l'arrivée"}</Button></div>
                  </>
                )}
                {current?.checkIn && !current.checkOut && current.state === "present" && <div className="space-y-4"><div className="rounded-xl border border-border p-4 text-sm">Arrivée <strong>{current.checkIn}</strong>{current.siteName ? ` · ${current.siteName}` : ""}</div><Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending}>Pointer la sortie</Button></div>}
                {canStartPunch && (activeMode === "site" || activeMode === "mobile") && <div className="rounded-xl border border-border bg-muted/30 p-4">
                  <div className="mb-3 flex items-center gap-2"><MapPin className="size-4" /><div><p className="text-sm font-medium">Vérification du lieu</p><p className="text-xs text-muted-foreground">"Votre position GPS sera récupérée et affichée sur la carte au moment du pointage."</p></div></div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-border bg-background p-3"><p className="text-xs text-muted-foreground">Chantier</p><p className="mt-1 text-sm font-medium">{(activeMode === "mobile" ? mapSites.find((site) => site.id === mobileSite) : fixedSiteOptions.find((site) => site.id === fixedSite))?.name ?? "Non sélectionné"}</p></div>
                    <div className="rounded-lg border border-border bg-background p-3"><p className="text-xs text-muted-foreground">Rayon autorisé</p><p className="mt-1 text-sm font-medium">{PUNCH_RADIUS_METERS} m</p></div>
                    <div className="rounded-lg border border-border bg-background p-3"><p className="text-xs text-muted-foreground">Contrôle</p><p className="mt-1 text-sm font-medium">GPS requis</p></div>
                  </div>
                </div>}
                {current?.checkOut && <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-sm"><strong>Journée clôturée.</strong> {current.checkIn} → {current.checkOut}{current.siteName ? ` · ${current.siteName}` : ""}</div>}
                {canStartPunch && modes.length === 0 && <div className="rounded-xl border border-border bg-surface p-4 text-sm">Aucun mode de pointage n'est actuellement autorisé pour ce collaborateur.</div>}
                {manager && <div className="flex flex-wrap gap-2 border-t border-border pt-4"><Button variant="outline" onClick={() => void mark("absent")}>Déclarer une absence</Button><Button variant="outline" onClick={() => void mark("leave")}>Déclarer un congé</Button></div>}
              </div>
            )}
          </Panel>
        </div>
        <Panel title="Configuration" description="Règles appliquées à ce collaborateur.">
          <div className="space-y-4 text-sm">
            <div className="flex justify-between gap-4"><span>Mode</span><strong>{effective.workMode === "mobile" ? "Mobile" : "Chantier fixe"}</strong></div>
            <div className="flex justify-between gap-4"><span>Lieu</span><strong className="text-right">Choisi au pointage</strong></div>
            <div className="flex justify-between gap-4"><span>Sans géolocalisation</span><strong>{effective.allowNoGeolocation ? "Autorisé" : "Non autorisé"}</strong></div>
            <div className="flex justify-between gap-4"><span>Télétravail</span><strong>{effective.allowTelework ? "Autorisé" : "Non autorisé"}</strong></div>
            {manager && selectedEmployee && <Button variant="outline" className="w-full" onClick={editPolicy}>Modifier la configuration</Button>}
            {manager && <Link to="/presences/configuration" className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent"><Settings2 className="size-4" />Gérer les collaborateurs</Link>}
          </div>
        </Panel>
      </div>
    </div>}

    {!excludedFromPunch && <Panel title="Historique des présences" description="Données réelles disponibles pour votre périmètre.">{loadingRecords ? <TableSkeleton rows={8} cols={7} /> : records.length === 0 ? <div className="p-2 text-sm text-muted-foreground">Aucun historique disponible.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Collaborateur</th><th className="px-4 py-3">État</th><th className="px-4 py-3">Entrée</th><th className="px-4 py-3">Sortie</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3">Lieu</th></tr></thead><tbody className="divide-y divide-border">{records.slice().sort((a,b) => b.date.localeCompare(a.date)).slice(0,100).map((record) => { const item = employees.find((e) => e.id === record.employeeId); return <tr key={record.id}><td className="px-4 py-3">{new Date(record.date).toLocaleDateString("fr-FR")}</td><td className="px-4 py-3">{item ? `${item.firstName} ${item.lastName}` : "—"}</td><td className="px-4 py-3">{record.state === "present" && record.checkIn ? "Présent" : "Absent"}</td><td className="px-4 py-3">{record.checkIn ?? "—"}</td><td className="px-4 py-3">{record.checkOut ?? "—"}</td><td className="px-4 py-3">{record.mode}</td><td className="px-4 py-3">{record.siteName || "—"}</td></tr>; })}</tbody></table></div>}</Panel>}
    <Panel title="Historique RH"><ChangeTimeline scope="rh" limit={8} emptyHint="Aucune modification RH à afficher." /></Panel>

    <Dialog
      open={!!draft}
      onOpenChange={(open) => {
        if (!open) {
          setDraft(null);
        }
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Modifier la configuration</DialogTitle>
          <DialogDescription>
            Les règles de présence s'appliquent au collaborateur sélectionné.
          </DialogDescription>
        </DialogHeader>

        {draft ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Mode de travail</Label>
              <Select
                value={draft.workMode}
                onValueChange={(value) =>
                  setDraft({
                    ...draft,
                    workMode: value as PresencePolicy["workMode"],
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed_site">Chantier fixe</SelectItem>
                  <SelectItem value="mobile">Mobile sans chantier fixe</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Sans géolocalisation</Label>
              <Select
                value={draft.allowNoGeolocation ? "yes" : "no"}
                onValueChange={(value) =>
                  setDraft({
                    ...draft,
                    allowNoGeolocation: value === "yes",
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Autorisé individuellement</SelectItem>
                  <SelectItem value="no">Non autorisé</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Télétravail</Label>
              <Select
                value={draft.allowTelework ? "yes" : "no"}
                onValueChange={(value) =>
                  setDraft({
                    ...draft,
                    allowTelework: value === "yes",
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Autorisé</SelectItem>
                  <SelectItem value="no">Non autorisé</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Choix du chantier en mobile</Label>
              <Select
                value={draft.allowMobileSiteSelection ? "yes" : "no"}
                onValueChange={(value) =>
                  setDraft({
                    ...draft,
                    allowMobileSiteSelection: value === "yes",
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Autorisé</SelectItem>
                  <SelectItem value="no">Non autorisé</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Valable du</Label>
              <Input
                type="date"
                value={draft.validFrom ?? ""}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    validFrom: event.target.value || null,
                  })
                }
              />
            </div>

            <div className="space-y-2">
              <Label>Valable jusqu'au</Label>
              <Input
                type="date"
                value={draft.validUntil ?? ""}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    validUntil: event.target.value || null,
                  })
                }
              />
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label>Motif / note</Label>
              <Textarea
                value={draft.note}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    note: event.target.value,
                  })
                }
                placeholder="Ajouter une précision…"
              />
            </div>

            <div className="md:col-span-2 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDraft(null)}>
                Annuler
              </Button>
              <Button onClick={saveDraft} disabled={savePolicy.isPending}>
                Enregistrer
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
    </div>
   );
}

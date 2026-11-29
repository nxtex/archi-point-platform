import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, CircleSlash2, MapPin, Settings2, ShieldCheck } from "lucide-react";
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
import { ARCHIMED_OFFICE, DEFAULT_PRESENCE_POLICY, PUNCH_RADIUS_METERS, decidePunch, isOnApprovedLeave, listPresenceLeaveBlocks, listPresencePolicies, listPresenceRecords, resolveEmployeeUserId, savePresencePolicy, savePresenceRecord, withOffice, type PresenceMode, type PresencePolicy, type PresenceRecord } from "@/lib/presence";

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
  const [employeeId, setEmployeeId] = useState(user?.employeeId ?? "");
  const [mode, setMode] = useState<PresenceMode>("site");
  const [mobileSite, setMobileSite] = useState("");
  const [fixedSite, setFixedSite] = useState("");
  const [comment, setComment] = useState("");
  const [mapPosition, setMapPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [mapPositionAt, setMapPositionAt] = useState<number | null>(null);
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
  const leave = selectedEmployee ? isOnApprovedLeave(date, leaves.filter((item) => item.employeeId === selectedEmployee.id)) : null;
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
    const write = (coords?: GeolocationCoordinates) => {
      const decision = decidePunch(selectedEmployee, effective, sites, { mode: activeMode, siteId: activeMode === "mobile" ? mobileSite : fixedSite, latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null }, date);
      if (!decision.allowed) { toast.error("Pointage refusé", { description: decision.reason ?? "Action non autorisée." }); return; }
      const now = new Date().toISOString();
      saveRecord.mutate({ id: `${selectedEmployee.id}_${date}`, organizationId: org, employeeId: selectedEmployee.id, userId: user.uid, createdByUid: user.uid, date, checkIn: clock(), checkOut: null, mode: activeMode, state: "present", siteId: decision.site?.id ?? null, siteName: decision.site?.name ?? (activeMode === "telework" ? "Télétravail" : ""), latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null, distanceMeters: decision.distanceMeters, geolocationUsed: !!coords, authorization: decision.authorization, refusalReason: null, comment: comment.trim(), createdAt: now, updatedAt: now, updatedBy: user.uid });
    };
    if (activeMode === "site" && !fixedSite) return toast.error("Sélectionnez un chantier ou le Bureau Archimed.");
    if (activeMode === "mobile" && !mobileSite) return toast.error("Sélectionnez un chantier.");
    if (activeMode === "telework" || activeMode === "no_geolocation") return write();
    if (mapPosition && mapPositionAt && Date.now() - mapPositionAt < 30000) {
      const coords = { latitude: mapPosition.lat, longitude: mapPosition.lng, accuracy: null } as unknown as GeolocationCoordinates;
      return write(coords);
    }
    if (!navigator.geolocation) return toast.error("La géolocalisation est indisponible sur cet appareil.");
    let attempts = 0;
    const tryPunchLocation = () => {
      attempts += 1;
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setMapPosition({ lat: position.coords.latitude, lng: position.coords.longitude });
          setMapPositionAt(Date.now());
          write(position.coords);
        },
        (error) => {
          if (attempts < 3 && (error.code === error.POSITION_UNAVAILABLE || error.code === error.TIMEOUT)) {
            window.setTimeout(tryPunchLocation, 1200);
            return;
          }
          const message = error.code === error.PERMISSION_DENIED
            ? "Localisation refusée. Autorisez la localisation pour Safari dans les réglages de l’iPhone."
            : "La position GPS n’est pas disponible. Activez la localisation précise puis réessayez.";
          toast.error(message);
        },
        { enableHighAccuracy: attempts > 1, timeout: 20000, maximumAge: attempts === 1 ? 30000 : 0 },
      );
    };
    tryPunchLocation();
  };

  const mark = async (state: "absent" | "leave") => {
    if (!manager || !selectedEmployee || !user) return;
    let targetUid: string | null = null;
    try {
      targetUid = await resolveEmployeeUserId(requireFirebase().db, org, selectedEmployee.id);
    } catch {
      return toast.error("Impossible de retrouver le compte de cet employé. Veuillez réessayer.");
    }
    if (!targetUid) return toast.error("Aucun compte utilisateur n'est lié à cet employé.");
    saveRecord.mutate({ id: `${selectedEmployee.id}_${date}`, organizationId: org, employeeId: selectedEmployee.id, userId: targetUid, createdByUid: user.uid, date, checkIn: null, checkOut: null, mode: "site", state, siteId: null, siteName: "", latitude: null, longitude: null, accuracy: null, distanceMeters: null, geolocationUsed: false, authorization: "standard", refusalReason: null, comment: comment.trim() || (state === "leave" ? "Congé enregistré par le responsable." : "Absence enregistrée par le responsable."), createdAt: current?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), updatedBy: user.uid });
  };

  const editPolicy = () => { if (!selectedEmployee) return; setDraft({ ...effective }); };
  const openPolicyEditor = (id: string) => { const employee = collaborators.find((item) => item.id === id); if (!employee) return; setEmployeeId(id); const employeePolicy = policies.find((item) => item.employeeId === id); setDraft(employeePolicy ?? { id, organizationId: org, employeeId: id, ...DEFAULT_PRESENCE_POLICY, updatedAt: "", updatedBy: "" }); };
  const [draft, setDraft] = useState<PresencePolicy | null>(null);
  const saveDraft = () => { if (!draft || !user) return; savePolicy.mutate({ ...draft, fixedSiteId: null, fixedSiteName: null, updatedAt: new Date().toISOString(), updatedBy: user.uid }); setDraft(null); };
  const stats = { present: records.filter((record) => record.date === date && record.state === "present").length, absent: records.filter((record) => record.date === date && record.state === "absent").length, leave: records.filter((record) => record.date === date && record.state === "leave").length, refused: records.filter((record) => record.date === date && record.state === "refused").length };
  const mapSites = withOffice(sites);
  const mapPoints = mapSites.filter((site) => Number.isFinite(site.lat) && Number.isFinite(site.lng)).map((site) => ({ id: site.id, name: site.name, city: site.city, lat: site.lat, lng: site.lng, radius: site.radius }));
  const activeSite = activeMode === "mobile" ? mapSites.find((site) => site.id === mobileSite) : fixedSiteOptions.find((site) => site.id === fixedSite);
  const mapActive = activeSite && Number.isFinite(activeSite.lat) && Number.isFinite(activeSite.lng)
    ? { id: activeSite.id, name: activeSite.name, city: activeSite.city, lat: activeSite.lat, lng: activeSite.lng, radius: activeSite.radius }
    : mapPoints[0] ?? null;
  const activeSiteForMap = mapActive;
  const distanceToActiveSite = useMemo(() => {
    if (!mapPosition || !activeSiteForMap) return null;
    const toRad = (value: number) => (value * Math.PI) / 180;
    const earthRadius = 6371000;
    const dLat = toRad(activeSiteForMap.lat - mapPosition.lat);
    const dLng = toRad(activeSiteForMap.lng - mapPosition.lng);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(mapPosition.lat)) * Math.cos(toRad(activeSiteForMap.lat)) * Math.sin(dLng / 2) ** 2;
    return Math.round(earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }, [activeSiteForMap, mapPosition]);

  const locateForMap = () => {
    if (!navigator.geolocation) return toast.error("La géolocalisation est indisponible sur cet appareil.");
    setLocating(true);
    let attempts = 0;
    const tryLocate = () => {
      attempts += 1;
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          setMapPosition({ lat: coords.latitude, lng: coords.longitude });
          setMapPositionAt(Date.now());
          setLocating(false);
          toast.success("Position récupérée.");
        },
        (error) => {
          if (attempts < 3 && (error.code === error.POSITION_UNAVAILABLE || error.code === error.TIMEOUT)) {
            window.setTimeout(tryLocate, 1200);
            return;
          }
          setLocating(false);
          const message = error.code === error.PERMISSION_DENIED
            ? "Localisation refusée. Autorisez la localisation pour Safari dans les réglages de l’iPhone."
            : "La position GPS n’est pas encore disponible. Activez la localisation précise puis réessayez.";
          toast.error(message);
        },
        { enableHighAccuracy: attempts > 1, timeout: 20000, maximumAge: attempts === 1 ? 30000 : 0 },
      );
    };
    tryLocate();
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><KpiCard label="Présences aujourd'hui" value={stats.present} icon={CheckCircle2} loading={loadingRecords} /><KpiCard label="Absences" value={stats.absent} icon={CircleSlash2} loading={loadingRecords} /><KpiCard label="Congés" value={stats.leave} icon={ShieldCheck} loading={loadingRecords} /><KpiCard label="Refus" value={stats.refused} icon={AlertTriangle} loading={loadingRecords} /></div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div>
          <Panel title="Pointage du jour" description={selectedEmployee ? `${selectedEmployee.firstName} ${selectedEmployee.lastName} · ${date}` : "Aucun collaborateur sélectionné."}>
            {!selectedEmployee ? (
              <p className="text-sm text-muted-foreground">Sélectionnez un collaborateur dans la liste ci-dessus.</p>
            ) : (
              <div className="space-y-5">
                {manager && <div className="space-y-2"><Label>Collaborateur</Label><Select value={employeeId} onValueChange={setEmployeeId}><SelectTrigger><SelectValue placeholder="Choisir un collaborateur" /></SelectTrigger><SelectContent>{collaborators.map((item) => <SelectItem key={item.id} value={item.id}>{item.firstName} {item.lastName}</SelectItem>)}</SelectContent></Select></div>}
                {leave && <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">Cette journée est couverte par un congé approuvé. Aucun pointage ne sera enregistré.</div>}
                {!current && !leave && modes.length > 0 && (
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
                    <div data-guide="presence-punch"><Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending}><MapPin className="size-4" />Pointer l'arrivée</Button></div>
                  </>
                )}
                {current?.checkIn && !current.checkOut && current.state === "present" && <div className="space-y-4"><div className="rounded-xl border border-border p-4 text-sm">Arrivée <strong>{current.checkIn}</strong>{current.siteName ? ` · ${current.siteName}` : ""}</div><Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending}>Pointer la sortie</Button></div>}
                {!current && !leave && (activeMode === "site" || activeMode === "mobile") && <div className="rounded-xl border border-border bg-muted/30 p-4">
                  <div className="mb-3 flex items-center gap-2"><MapPin className="size-4" /><div><p className="text-sm font-medium">Vérification du lieu</p><p className="text-xs text-muted-foreground">{mapPosition && mapPositionAt && Date.now() - mapPositionAt < 30000 ? "La position affichée sera utilisée pour le pointage." : "Votre position GPS sera récupérée et affichée sur la carte au moment du pointage."}</p></div></div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-border bg-background p-3"><p className="text-xs text-muted-foreground">Chantier</p><p className="mt-1 text-sm font-medium">{(activeMode === "mobile" ? mapSites.find((site) => site.id === mobileSite) : fixedSiteOptions.find((site) => site.id === fixedSite))?.name ?? "Non sélectionné"}</p></div>
                    <div className="rounded-lg border border-border bg-background p-3"><p className="text-xs text-muted-foreground">Rayon autorisé</p><p className="mt-1 text-sm font-medium">{PUNCH_RADIUS_METERS} m</p></div>
                    <div className="rounded-lg border border-border bg-background p-3"><p className="text-xs text-muted-foreground">Contrôle</p><p className="mt-1 text-sm font-medium">GPS requis</p></div>
                  </div>
                </div>}
                {current?.checkOut && <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-sm"><strong>Journée clôturée.</strong> {current.checkIn} → {current.checkOut}{current.siteName ? ` · ${current.siteName}` : ""}</div>}
                {!current && !leave && modes.length === 0 && <div className="rounded-xl border border-border bg-surface p-4 text-sm">Aucun mode de pointage n'est actuellement autorisé pour ce collaborateur.</div>}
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

    {!excludedFromPunch && <Panel title="Historique des présences" description="Données réelles disponibles pour votre périmètre.">{loadingRecords ? <TableSkeleton rows={8} cols={7} /> : records.length === 0 ? <div className="p-2 text-sm text-muted-foreground">Aucun historique disponible.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Collaborateur</th><th className="px-4 py-3">État</th><th className="px-4 py-3">Entrée</th><th className="px-4 py-3">Sortie</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3">Lieu</th></tr></thead><tbody className="divide-y divide-border">{records.slice().sort((a,b) => b.date.localeCompare(a.date)).slice(0,100).map((record) => { const item = employees.find((e) => e.id === record.employeeId); return <tr key={record.id}><td className="px-4 py-3">{new Date(record.date).toLocaleDateString("fr-FR")}</td><td className="px-4 py-3">{item ? `${item.firstName} ${item.lastName}` : "—"}</td><td className="px-4 py-3">{record.state === "present" ? "Présent" : record.state === "leave" ? "Congé" : record.state === "absent" ? "Absent" : "Refusé"}</td><td className="px-4 py-3">{record.checkIn ?? "—"}</td><td className="px-4 py-3">{record.checkOut ?? "—"}</td><td className="px-4 py-3">{record.mode}</td><td className="px-4 py-3">{record.siteName || "—"}</td></tr>; })}</tbody></table></div>}</Panel>}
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

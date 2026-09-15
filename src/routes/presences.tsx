import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, CircleSlash2, MapPin, ShieldCheck, WifiOff } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { KpiCard, PageHeader, Panel, StatusBadge, TableSkeleton } from "@/components/kit";
import { ChangeTimeline } from "@/components/kit/history";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useEmployees, useSites } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { DEFAULT_PRESENCE_POLICY, decidePunch, isOnApprovedLeave, listPresenceLeaveBlocks, listPresencePolicies, listPresenceRecords, resolveEmployeeUserId, savePresencePolicy, savePresenceRecord, type PresenceMode, type PresencePolicy, type PresenceRecord } from "@/lib/presence";

export const Route = createFileRoute("/presences")({ head: () => ({ meta: [{ title: "Présences — ArchiPoint." }, { name: "description", content: "Pointage et gestion des présences des collaborateurs." }] }), component: AttendancePage });
const MANAGERS = ["Direction", "RH", "Chef de projet", "Conducteur de travaux"];
const EXEMPT_ROLE = "Direction";
const today = () => new Date().toISOString().slice(0, 10);
const clock = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

function AttendancePage() {
  const { user } = useAuth();
  const manager = !!user && MANAGERS.includes(user.role);
  const exempt = user?.role === EXEMPT_ROLE;
  const org = user?.organizationId ?? "";
  const { data: employees, isLoading: loadingEmployees } = useEmployees();
  const { data: sites = [] } = useSites();
  const assignableEmployees = useMemo(() => (employees ?? []).filter((employee) => employee.role !== EXEMPT_ROLE && employee.status !== "inactive"), [employees]);
  const [employeeId, setEmployeeId] = useState("");
  const [mode, setMode] = useState<PresenceMode>("site");
  const [mobileSite, setMobileSite] = useState("");
  const [comment, setComment] = useState("");
  const [draft, setDraft] = useState<PresencePolicy | null>(null);
  const date = today();
  const qc = useQueryClient();

  useEffect(() => {
    if (!user) return;
    if (manager) {
      if (!assignableEmployees.some((employee) => employee.id === employeeId)) setEmployeeId(assignableEmployees[0]?.id ?? "");
    } else if (user.employeeId) {
      setEmployeeId(user.employeeId);
    }
  }, [user, manager, assignableEmployees, employeeId]);

  const employee = employees?.find((item) => item.id === employeeId);
  const { data: policies = [] } = useQuery({ queryKey: ["presence-policies", org, manager ? "all" : employeeId], queryFn: () => firebaseConfigured && org ? listPresencePolicies(requireFirebase().db, org, manager ? undefined : employeeId) : Promise.resolve([]), enabled: !!org && !!employeeId });
  const { data: records = [], isLoading: loadingRecords } = useQuery({ queryKey: ["presence-records", org, user?.uid, manager], queryFn: () => firebaseConfigured && org && user ? listPresenceRecords(requireFirebase().db, org, user.uid, manager) : Promise.resolve([]), enabled: !!org && !!user });
  const { data: leaves = [] } = useQuery({ queryKey: ["presence-leaves", org, user?.uid, manager], queryFn: () => firebaseConfigured && org && user ? listPresenceLeaveBlocks(requireFirebase().db, org, user.uid, manager) : Promise.resolve([]), enabled: !!org && !!user });
  const policy = policies.find((item) => item.employeeId === employee?.id);
  const effective = useMemo<PresencePolicy>(() => policy ?? ({ id: employee?.id ?? "", organizationId: org, employeeId: employee?.id ?? "", ...DEFAULT_PRESENCE_POLICY, fixedSiteId: sites.find((site) => site.name === employee?.site)?.id ?? null, fixedSiteName: employee?.site || null, updatedAt: "", updatedBy: "" }), [policy, employee, org, sites]);
  const current = records.find((record) => record.employeeId === employee?.id && record.date === date);
  const leave = employee ? isOnApprovedLeave(date, leaves.filter((item) => item.employeeId === employee.id)) : null;
  const modes = useMemo<PresenceMode[]>(() => [
    ...(effective.workMode === "fixed_site" && effective.fixedSiteId ? ["site" as const] : []),
    ...(effective.workMode === "mobile" && effective.allowMobileSiteSelection ? ["mobile" as const] : []),
    ...(effective.allowNoGeolocation ? ["no_geolocation" as const] : []),
    ...(effective.allowTelework ? ["telework" as const] : []),
  ], [effective]);
  const activeMode = modes.includes(mode) ? mode : modes[0] ?? "site";

  const saveRecord = useMutation({ mutationFn: (record: PresenceRecord) => savePresenceRecord(requireFirebase().db, record), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["presence-records"] }); toast.success("Présence enregistrée"); }, onError: () => toast.error("Impossible d’enregistrer la présence. Veuillez réessayer.") });
  const savePolicy = useMutation({ mutationFn: (item: PresencePolicy) => savePresencePolicy(requireFirebase().db, item), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["presence-policies"] }); toast.success("Configuration enregistrée"); }, onError: () => toast.error("Impossible d’enregistrer la configuration. Veuillez réessayer.") });

  const punch = () => {
    if (!employee || !user || exempt) return;
    if (leave) { toast.error("Pointage indisponible", { description: `${leave.type} approuvé aujourd’hui.` }); return; }
    if (current?.checkIn && !current.checkOut) { saveRecord.mutate({ ...current, checkOut: clock(), updatedAt: new Date().toISOString(), updatedBy: user.uid }); return; }
    if (current?.checkOut) { toast.error("La journée est déjà clôturée."); return; }
    const write = (coords?: GeolocationCoordinates) => {
      const decision = decidePunch(employee, effective, sites, { mode: activeMode, siteId: activeMode === "mobile" ? mobileSite : effective.fixedSiteId, latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null }, date);
      if (!decision.allowed) { toast.error("Pointage refusé", { description: decision.reason ?? "Action non autorisée." }); return; }
      const at = clock();
      saveRecord.mutate({ id: `${employee.id}_${date}`, organizationId: org, employeeId: employee.id, userId: user.uid, createdByUid: user.uid, date, checkIn: at, checkOut: null, mode: activeMode, state: "present", siteId: decision.site?.id ?? null, siteName: decision.site?.name ?? "Télétravail", latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null, distanceMeters: decision.distanceMeters, geolocationUsed: !!coords, authorization: decision.authorization, refusalReason: null, comment: comment.trim(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), updatedBy: user.uid });
    };
    if (activeMode === "telework" || activeMode === "no_geolocation") return write();
    if (!navigator.geolocation) return toast.error("La géolocalisation est indisponible sur cet appareil.");
    navigator.geolocation.getCurrentPosition((position) => write(position.coords), () => toast.error("Impossible de récupérer votre position. Autorisez la localisation puis réessayez."), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  };

  const mark = async (state: "absent" | "leave") => {
    if (!manager || !employee || !user) return;
    const targetUid = await resolveEmployeeUserId(requireFirebase().db, org, employee.id);
    if (!targetUid) return toast.error("Aucun compte utilisateur n’est lié à ce collaborateur.");
    saveRecord.mutate({ id: `${employee.id}_${date}`, organizationId: org, employeeId: employee.id, userId: targetUid, createdByUid: user.uid, date, checkIn: null, checkOut: null, mode: "site", state, siteId: null, siteName: "", latitude: null, longitude: null, accuracy: null, distanceMeters: null, geolocationUsed: false, authorization: "standard", refusalReason: null, comment: comment.trim() || (state === "leave" ? "Congé enregistré par le responsable." : "Absence enregistrée par le responsable."), createdAt: current?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), updatedBy: user.uid });
  };

  const editPolicy = (target: PresencePolicy) => setDraft({ ...target });
  const saveDraft = () => { if (!draft || !user) return; const site = sites.find((item) => item.id === draft.fixedSiteId); savePolicy.mutate({ ...draft, fixedSiteName: site?.name ?? null, updatedAt: new Date().toISOString(), updatedBy: user.uid }); setDraft(null); };
  const stats = { present: records.filter((record) => record.date === date && record.state === "present").length, absent: records.filter((record) => record.date === date && record.state === "absent").length, leave: records.filter((record) => record.date === date && record.state === "leave").length, refused: records.filter((record) => record.date === date && record.state === "refused").length };

  return <div className="space-y-8">
    <PageHeader eyebrow="Ressources humaines" title="Présences" description="Un espace simple pour pointer et gérer les présences des collaborateurs." />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><KpiCard label="Présences aujourd’hui" value={stats.present} icon={CheckCircle2} loading={loadingRecords} /><KpiCard label="Absences" value={stats.absent} icon={CircleSlash2} loading={loadingRecords} /><KpiCard label="Congés" value={stats.leave} icon={ShieldCheck} loading={loadingRecords} /><KpiCard label="Refus" value={stats.refused} icon={AlertTriangle} loading={loadingRecords} /></div>

    {manager && <Panel title="Collaborateurs" description="Choisissez une personne pour consulter ou modifier sa configuration de présence.">
      {loadingEmployees ? <TableSkeleton rows={5} cols={4} /> : assignableEmployees.length === 0 ? <p className="text-sm text-muted-foreground">Aucun collaborateur à configurer.</p> : <div className="divide-y divide-border">{assignableEmployees.map((item) => { const itemPolicy = policies.find((policyItem) => policyItem.employeeId === item.id); const itemSite = itemPolicy?.fixedSiteName ?? item.site || "Aucun chantier"; const configured = !!itemPolicy || !!item.site; return <div key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{item.firstName} {item.lastName}</p><p className="text-xs text-muted-foreground">{item.role} · {itemSite}</p></div><div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${configured ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{configured ? "Configuré" : "À configurer"}</span><Button variant="outline" size="sm" onClick={() => { setEmployeeId(item.id); editPolicy(itemPolicy ?? ({ id: item.id, organizationId: org, employeeId: item.id, ...DEFAULT_PRESENCE_POLICY, fixedSiteId: sites.find((site) => site.name === item.site)?.id ?? null, fixedSiteName: item.site || null, updatedAt: "", updatedBy: "" } as PresencePolicy)); }}>Configurer</Button></div></div>; })}</div>}
    </Panel>}

    {!exempt && <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
      <Panel title="Pointage du jour" description={employee ? `${employee.firstName} ${employee.lastName} · ${date}` : "Sélectionnez un collaborateur."}>
        {loadingEmployees ? <TableSkeleton rows={4} cols={3} /> : !employee ? <p className="text-sm text-muted-foreground">Aucun collaborateur associé.</p> : <div className="space-y-5">
          {manager && <div className="space-y-2"><Label>Collaborateur</Label><Select value={employeeId} onValueChange={setEmployeeId}><SelectTrigger><SelectValue placeholder="Choisir un collaborateur" /></SelectTrigger><SelectContent>{assignableEmployees.map((item) => <SelectItem key={item.id} value={item.id}>{item.firstName} {item.lastName}</SelectItem>)}</SelectContent></Select></div>}
          {leave && <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"><strong>Pointage indisponible :</strong> {leave.type} approuvé aujourd’hui.</div>}
          {current?.state === "absent" && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">Journée déclarée <strong>absente</strong>.</div>}
          {current?.state === "leave" && <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">Journée déclarée <strong>en congé</strong>.</div>}
          {!current && !leave && modes.length > 0 && <><div className="space-y-2"><Label>Mode</Label><Select value={activeMode} onValueChange={(value) => setMode(value as PresenceMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{modes.map((item) => <SelectItem key={item} value={item}>{item === "site" ? "Chantier fixe + GPS" : item === "mobile" ? "Mobile + GPS" : item === "no_geolocation" ? "Sans géolocalisation" : "Télétravail"}</SelectItem>)}</SelectContent></Select></div>{activeMode === "mobile" && <div className="space-y-2"><Label>Chantier du jour</Label><Select value={mobileSite} onValueChange={setMobileSite}><SelectTrigger><SelectValue placeholder="Choisir un chantier" /></SelectTrigger><SelectContent>{sites.map((site) => <SelectItem key={site.id} value={site.id}>{site.name} · {site.city}</SelectItem>)}</SelectContent></Select></div>}<div className="space-y-2"><Label>Commentaire</Label><Textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Ajouter une précision…" /></div><Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending}><MapPin className="size-4" /> Pointer l’arrivée</Button></>}
          {current?.checkIn && !current.checkOut && current.state === "present" && <div className="space-y-4"><div className="rounded-xl border border-border p-4 text-sm">Arrivée <strong>{current.checkIn}</strong> · {current.siteName || "Télétravail"} · {current.geolocationUsed ? `${Math.round(current.distanceMeters ?? 0)} m` : "Sans géolocalisation"}</div><Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending}>Pointer la sortie</Button></div>}
          {current?.checkOut && <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-sm"><strong>Journée clôturée.</strong> {current.checkIn} → {current.checkOut} · {current.siteName || "Télétravail"}</div>}
          {!current && !leave && modes.length === 0 && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm"><strong>Aucun mode autorisé.</strong> Configurez ce collaborateur avant le pointage.</div>}
          {manager && <div className="flex flex-wrap gap-2 border-t border-border pt-4"><Button variant="outline" onClick={() => void mark("absent")}>Déclarer une absence</Button><Button variant="outline" onClick={() => void mark("leave")}>Déclarer un congé</Button></div>}
        </div>}
      </Panel>

      <Panel title="Configuration" description="Les règles applicables à ce collaborateur.">
        <div className="space-y-4 text-sm"><div className="flex justify-between gap-4"><span>Mode</span><strong>{effective.workMode === "mobile" ? "Mobile" : "Chantier fixe"}</strong></div><div className="flex justify-between gap-4"><span>Chantier fixe</span><strong>{effective.fixedSiteName ?? "Aucun"}</strong></div><div className="flex justify-between gap-4"><span>Sans géolocalisation</span><strong>{effective.allowNoGeolocation ? "Autorisé" : "Non autorisé"}</strong></div><div className="flex justify-between gap-4"><span>Télétravail</span><strong>{effective.allowTelework ? "Autorisé" : "Non autorisé"}</strong></div><div className="flex justify-between gap-4"><span>Sélection mobile</span><strong>{effective.allowMobileSiteSelection ? "Autorisée" : "Non autorisée"}</strong></div>{manager && <Button variant="outline" className="w-full" onClick={() => editPolicy(effective)}>Modifier la configuration</Button>}</div>
      </Panel>
    </div>}

    {manager && draft && <Panel title={`Configuration de ${employee ? `${employee.firstName} ${employee.lastName}` : "ce collaborateur"}`} description="Définissez les conditions de pointage applicables."><div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2"><Label>Mode de travail</Label><Select value={draft.workMode} onValueChange={(value) => setDraft({ ...draft, workMode: value as PresencePolicy["workMode"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed_site">Chantier fixe</SelectItem><SelectItem value="mobile">Mobile</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Chantier fixe</Label><Select value={draft.fixedSiteId ?? "none"} onValueChange={(value) => setDraft({ ...draft, fixedSiteId: value === "none" ? null : value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Aucun</SelectItem>{sites.map((site) => <SelectItem key={site.id} value={site.id}>{site.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label>Pointage sans géolocalisation</Label><Select value={draft.allowNoGeolocation ? "yes" : "no"} onValueChange={(value) => setDraft({ ...draft, allowNoGeolocation: value === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisé</SelectItem><SelectItem value="no">Non autorisé</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Télétravail</Label><Select value={draft.allowTelework ? "yes" : "no"} onValueChange={(value) => setDraft({ ...draft, allowTelework: value === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisé</SelectItem><SelectItem value="no">Non autorisé</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Sélection d’un chantier en mobile</Label><Select value={draft.allowMobileSiteSelection ? "yes" : "no"} onValueChange={(value) => setDraft({ ...draft, allowMobileSiteSelection: value === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisée</SelectItem><SelectItem value="no">Non autorisée</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Valable du</Label><Input type="date" value={draft.validFrom ?? ""} onChange={(event) => setDraft({ ...draft, validFrom: event.target.value || null })} /></div>
      <div className="space-y-2"><Label>Valable jusqu’au</Label><Input type="date" value={draft.validUntil ?? ""} onChange={(event) => setDraft({ ...draft, validUntil: event.target.value || null })} /></div>
      <div className="space-y-2 md:col-span-2"><Label>Motif / note</Label><Textarea value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} placeholder="Ex. mission extérieure, télétravail exceptionnel…" /></div>
    </div><div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setDraft(null)}>Annuler</Button><Button onClick={saveDraft} disabled={savePolicy.isPending}>Enregistrer</Button></div></Panel>}

    <Panel title="Historique des présences" description="Présences, absences et congés enregistrés.">{loadingRecords ? <TableSkeleton rows={8} cols={8} /> : <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Collaborateur</th><th className="px-4 py-3">État</th><th className="px-4 py-3">Entrée</th><th className="px-4 py-3">Sortie</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3">Lieu</th><th className="px-4 py-3">GPS</th><th className="px-4 py-3">Commentaire</th></tr></thead><tbody className="divide-y divide-border">{records.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 100).map((record) => { const item = employees?.find((employeeItem) => employeeItem.id === record.employeeId); return <tr key={record.id}><td className="px-4 py-3">{new Date(record.date).toLocaleDateString("fr-FR")}</td><td className="px-4 py-3">{item ? `${item.firstName} ${item.lastName}` : "Collaborateur"}</td><td className="px-4 py-3"><StatusBadge status={record.state === "present" ? "present" : record.state === "leave" ? "justified" : "absent"} /></td><td className="px-4 py-3">{record.checkIn ?? "—"}</td><td className="px-4 py-3">{record.checkOut ?? "—"}</td><td className="px-4 py-3">{record.mode === "site" ? "Chantier fixe" : record.mode === "mobile" ? "Mobile" : record.mode === "telework" ? "Télétravail" : "Sans géolocalisation"}</td><td className="px-4 py-3">{record.siteName || "—"}</td><td className="px-4 py-3">{record.geolocationUsed ? `${Math.round(record.distanceMeters ?? 0)} m` : "Non utilisé"}</td><td className="px-4 py-3 text-xs text-muted-foreground">{record.comment || record.refusalReason || "—"}</td></tr>; })}</tbody></table></div>}</Panel>
    {manager && <Panel title="Historique RH"><ChangeTimeline scope="rh" limit={8} emptyHint="Les modifications de présence apparaîtront ici." /></Panel>}
  </div>;
}

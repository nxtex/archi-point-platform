import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, CircleSlash2, MapPin, ShieldCheck, WifiOff } from "lucide-react";
import { useMemo, useState } from "react";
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

export const Route = createFileRoute("/presences")({ head: () => ({ meta: [{ title: "Présences — ArchiPoint." }, { name: "description", content: "Pointage chantier, mobilité, géolocalisation, télétravail, congés et absences." }] }), component: AttendancePage });
const MANAGERS = ["Direction", "RH", "Chef de projet", "Conducteur de travaux"];
const today = () => new Date().toISOString().slice(0, 10);
const clock = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

function AttendancePage() {
  const { user } = useAuth();
  const manager = !!user && MANAGERS.includes(user.role);
  const org = user?.organizationId ?? "";
  const { data: employees, isLoading: loadingEmployees } = useEmployees();
  const { data: sites = [] } = useSites();
  const [employeeId, setEmployeeId] = useState(user?.employeeId ?? "");
  const [mode, setMode] = useState<PresenceMode>("site");
  const [mobileSite, setMobileSite] = useState("");
  const [comment, setComment] = useState("");
  const [draft, setDraft] = useState<PresencePolicy | null>(null);
  const employee = employees?.find((e) => e.id === employeeId) ?? (user?.employeeId ? employees?.find((e) => e.id === user.employeeId) : undefined);
  const date = today();
  const qc = useQueryClient();

  const { data: policies = [] } = useQuery({ queryKey: ["presence-policies", org, manager ? "all" : employeeId], queryFn: () => firebaseConfigured && org ? listPresencePolicies(requireFirebase().db, org, manager ? undefined : employeeId) : Promise.resolve([]), enabled: !!org && !!employee });
  const { data: records = [], isLoading: loadingRecords } = useQuery({ queryKey: ["presence-records", org, user?.uid, manager], queryFn: () => firebaseConfigured && org && user ? listPresenceRecords(requireFirebase().db, org, user.uid, manager) : Promise.resolve([]), enabled: !!org && !!user });
  const { data: leaves = [] } = useQuery({ queryKey: ["presence-leaves", org, user?.uid, manager], queryFn: () => firebaseConfigured && org && user ? listPresenceLeaveBlocks(requireFirebase().db, org, user.uid, manager) : Promise.resolve([]), enabled: !!org && !!user });
  const policy = policies.find((p) => p.employeeId === employee?.id);
  const effective = useMemo<PresencePolicy>(() => policy ?? ({ id: employee?.id ?? "", organizationId: org, employeeId: employee?.id ?? "", ...DEFAULT_PRESENCE_POLICY, fixedSiteId: sites.find((s) => s.name === employee?.site)?.id ?? null, fixedSiteName: employee?.site || null, updatedAt: "", updatedBy: "" }), [policy, employee, org, sites]);
  const current = records.find((r) => r.employeeId === employee?.id && r.date === date);
  const leave = employee ? isOnApprovedLeave(date, leaves.filter((x) => x.employeeId === employee.id)) : null;
  const modes = useMemo<PresenceMode[]>(() => [
    ...(effective.workMode === "fixed_site" && effective.fixedSiteId ? ["site" as const] : []),
    ...(effective.workMode === "mobile" && effective.allowMobileSiteSelection ? ["mobile" as const] : []),
    ...(effective.allowNoGeolocation ? ["no_geolocation" as const] : []),
    ...(effective.allowTelework ? ["telework" as const] : []),
  ], [effective]);
  const activeMode = modes.includes(mode) ? mode : modes[0] ?? "site";

  const saveRecord = useMutation({ mutationFn: (record: PresenceRecord) => savePresenceRecord(requireFirebase().db, record), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["presence-records"] }); toast.success("Présence enregistrée"); }, onError: (e) => toast.error(e instanceof Error ? e.message : "Écriture refusée par Firestore") });
  const savePolicy = useMutation({ mutationFn: (p: PresencePolicy) => savePresencePolicy(requireFirebase().db, p), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["presence-policies"] }); toast.success("Autorisation enregistrée"); }, onError: (e) => toast.error(e instanceof Error ? e.message : "Impossible d'enregistrer l'autorisation") });

  const punch = () => {
    if (!employee || !user) return;
    if (leave) { toast.error("Pointage refusé", { description: `${leave.type} approuvé du ${leave.startDate} au ${leave.endDate}.` }); return; }
    if (current?.checkIn && !current.checkOut) { saveRecord.mutate({ ...current, checkOut: clock(), updatedAt: new Date().toISOString(), updatedBy: user.uid }); return; }
    if (current?.checkOut) { toast.error("La journée est déjà clôturée."); return; }
    const write = (coords?: GeolocationCoordinates) => {
      const decision = decidePunch(employee, effective, sites, { mode: activeMode, siteId: activeMode === "mobile" ? mobileSite : effective.fixedSiteId, latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null }, date);
      if (!decision.allowed) { toast.error("Pointage refusé", { description: decision.reason ?? "Action non autorisée." }); return; }
      const at = clock();
      saveRecord.mutate({ id: `${employee.id}_${date}`, organizationId: org, employeeId: employee.id, userId: user.uid, createdByUid: user.uid, date, checkIn: at, checkOut: null, mode: activeMode, state: "present", siteId: decision.site?.id ?? null, siteName: decision.site?.name ?? "Télétravail", latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null, distanceMeters: decision.distanceMeters, geolocationUsed: !!coords, authorization: decision.authorization, refusalReason: null, comment: comment.trim(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), updatedBy: user.uid });
    };
    if (activeMode === "telework" || activeMode === "no_geolocation") return write();
    if (!navigator.geolocation) return toast.error("GPS indisponible", { description: "Ce mode exige la géolocalisation." });
    navigator.geolocation.getCurrentPosition((p) => write(p.coords), () => toast.error("Pointage refusé", { description: "La position GPS n'a pas pu être obtenue." }), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  };

  const mark = async (state: "absent" | "leave") => {
    if (!manager || !employee || !user) return;
    const targetUid = await resolveEmployeeUserId(requireFirebase().db, org, employee.id);
    if (!targetUid) return toast.error("Aucun compte Firebase n'est lié à cet employé.");
    saveRecord.mutate({ id: `${employee.id}_${date}`, organizationId: org, employeeId: employee.id, userId: targetUid, createdByUid: user.uid, date, checkIn: null, checkOut: null, mode: "site", state, siteId: null, siteName: "", latitude: null, longitude: null, accuracy: null, distanceMeters: null, geolocationUsed: false, authorization: "standard", refusalReason: null, comment: comment.trim() || (state === "leave" ? "Congé enregistré par RH / manager." : "Absence enregistrée par RH / manager."), createdAt: current?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), updatedBy: user.uid });
  };

  const editPolicy = () => { if (!employee) return; setDraft({ ...effective }); };
  const saveDraft = () => { if (!draft || !user) return; const site = sites.find((s) => s.id === draft.fixedSiteId); savePolicy.mutate({ ...draft, fixedSiteName: site?.name ?? null, updatedAt: new Date().toISOString(), updatedBy: user.uid }); setDraft(null); };
  const stats = { present: records.filter((r) => r.date === date && r.state === "present").length, absent: records.filter((r) => r.state === "absent").length, leave: records.filter((r) => r.state === "leave").length, refused: records.filter((r) => r.state === "refused").length };

  return <div className="space-y-8">
    <PageHeader eyebrow="Ressources humaines" title="Présences" description="Pointage sécurisé de A à Z : chantier fixe, mobile, GPS, sans GPS autorisé, télétravail, congés et absences." />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><KpiCard label="Présences aujourd'hui" value={stats.present} icon={CheckCircle2} loading={loadingRecords} /><KpiCard label="Absences" value={stats.absent} icon={CircleSlash2} loading={loadingRecords} /><KpiCard label="Congés" value={stats.leave} icon={ShieldCheck} loading={loadingRecords} /><KpiCard label="Refus" value={stats.refused} icon={AlertTriangle} loading={loadingRecords} /></div>
    <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
      <Panel title="Pointage du jour" description={employee ? `${employee.firstName} ${employee.lastName} · ${date}` : "Sélectionnez un collaborateur."}>
        {loadingEmployees ? <TableSkeleton rows={4} cols={3} /> : !employee ? <p className="text-sm text-muted-foreground">Aucun collaborateur associé.</p> : <div className="space-y-5">
          {manager && <div className="space-y-2"><Label>Collaborateur</Label><Select value={employeeId} onValueChange={setEmployeeId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(employees ?? []).map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent></Select></div>}
          {leave && <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"><strong>Refus réel :</strong> {leave.type} approuvé. Aucun pointage ne peut être créé ce jour.</div>}
          {current?.state === "absent" && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">Journée déclarée <strong>absente</strong>.</div>}
          {current?.state === "leave" && <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">Journée déclarée <strong>en congé</strong>.</div>}
          {!current && !leave && modes.length > 0 && <>
            <div className="space-y-2"><Label>Mode de pointage</Label><Select value={activeMode} onValueChange={(v) => setMode(v as PresenceMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{modes.map((m) => <SelectItem key={m} value={m}>{m === "site" ? "Chantier fixe + GPS" : m === "mobile" ? "Mobile + GPS" : m === "no_geolocation" ? "Sans géolocalisation — autorisé" : "Télétravail — autorisé"}</SelectItem>)}</SelectContent></Select></div>
            {activeMode === "mobile" && <div className="space-y-2"><Label>Chantier du jour</Label><Select value={mobileSite} onValueChange={setMobileSite}><SelectTrigger><SelectValue placeholder="Choisir un chantier" /></SelectTrigger><SelectContent>{sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.name} · {s.city}</SelectItem>)}</SelectContent></Select></div>}
            <div className="space-y-2"><Label>Commentaire</Label><Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Mission extérieure, précision RH…" /></div>
            <Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending}><MapPin className="size-4" /> Pointer l'arrivée</Button>
          </>}
          {current?.checkIn && !current.checkOut && current.state === "present" && <div className="space-y-4"><div className="rounded-xl border border-border p-4 text-sm">Arrivée <strong>{current.checkIn}</strong> · {current.siteName || "Télétravail"} · {current.geolocationUsed ? `${Math.round(current.distanceMeters ?? 0)} m` : "sans GPS autorisé"}</div><Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending}>Pointer la sortie</Button></div>}
          {current?.checkOut && <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-sm"><strong>Journée clôturée.</strong> {current.checkIn} → {current.checkOut} · {current.siteName || "Télétravail"}</div>}
          {!current && !leave && modes.length === 0 && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm"><strong>Aucun mode autorisé.</strong> RH / Direction doit configurer le collaborateur.</div>}
          {manager && <div className="flex flex-wrap gap-2 border-t border-border pt-4"><Button variant="outline" onClick={() => void mark("absent")}>Déclarer absence</Button><Button variant="outline" onClick={() => void mark("leave")}>Déclarer congé</Button></div>}
        </div>}
      </Panel>

      <Panel title="Autorisation individuelle" description="Contrôlée par les règles Firestore.">
        <div className="space-y-4 text-sm"><div className="flex justify-between"><span>Mode</span><strong>{effective.workMode === "mobile" ? "Mobile" : "Chantier fixe"}</strong></div><div className="flex justify-between"><span>Chantier fixe</span><strong>{effective.fixedSiteName ?? "Aucun"}</strong></div><div className="flex justify-between"><span>Sans GPS</span><strong>{effective.allowNoGeolocation ? "Autorisé" : "Refusé"}</strong></div><div className="flex justify-between"><span>Télétravail</span><strong>{effective.allowTelework ? "Autorisé" : "Refusé"}</strong></div><div className="flex justify-between"><span>Mobile + chantier</span><strong>{effective.allowMobileSiteSelection ? "Autorisé" : "Refusé"}</strong></div><div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground"><WifiOff className="size-3.5" /> Une autorisation individuelle ne peut pas être créée par l'employé lui-même.</div>{manager && <Button variant="outline" className="w-full" onClick={editPolicy}>Modifier</Button>}</div>
      </Panel>
    </div>

    {manager && draft && <Panel title="Modifier l'autorisation" description="Refus réel si le mode n'est pas explicitement autorisé."><div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2"><Label>Mode de travail</Label><Select value={draft.workMode} onValueChange={(v) => setDraft({ ...draft, workMode: v as PresencePolicy["workMode"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed_site">Chantier fixe</SelectItem><SelectItem value="mobile">Mobile sans chantier fixe</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Chantier fixe</Label><Select value={draft.fixedSiteId ?? "none"} onValueChange={(v) => setDraft({ ...draft, fixedSiteId: v === "none" ? null : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Aucun</SelectItem>{sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label>Pointage sans géolocalisation</Label><Select value={draft.allowNoGeolocation ? "yes" : "no"} onValueChange={(v) => setDraft({ ...draft, allowNoGeolocation: v === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisé individuellement</SelectItem><SelectItem value="no">Refusé</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Télétravail</Label><Select value={draft.allowTelework ? "yes" : "no"} onValueChange={(v) => setDraft({ ...draft, allowTelework: v === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisé</SelectItem><SelectItem value="no">Refusé</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Chantier sélectionnable en mobile</Label><Select value={draft.allowMobileSiteSelection ? "yes" : "no"} onValueChange={(v) => setDraft({ ...draft, allowMobileSiteSelection: v === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisé</SelectItem><SelectItem value="no">Refusé</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Valable du</Label><Input type="date" value={draft.validFrom ?? ""} onChange={(e) => setDraft({ ...draft, validFrom: e.target.value || null })} /></div>
      <div className="space-y-2"><Label>Valable jusqu'au</Label><Input type="date" value={draft.validUntil ?? ""} onChange={(e) => setDraft({ ...draft, validUntil: e.target.value || null })} /></div>
      <div className="space-y-2 md:col-span-2"><Label>Motif / note RH</Label><Textarea value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></div>
    </div><div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setDraft(null)}>Annuler</Button><Button onClick={saveDraft} disabled={savePolicy.isPending}>Enregistrer</Button></div></Panel>}

    <Panel title="Historique des présences" description="Les congés et absences restent distincts d'une présence valide.">{loadingRecords ? <TableSkeleton rows={8} cols={8} /> : <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Collaborateur</th><th className="px-4 py-3">État</th><th className="px-4 py-3">Entrée</th><th className="px-4 py-3">Sortie</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3">Lieu</th><th className="px-4 py-3">GPS</th><th className="px-4 py-3">Commentaire</th></tr></thead><tbody className="divide-y divide-border">{records.slice().sort((a,b) => b.date.localeCompare(a.date)).slice(0,100).map((r) => { const e = employees?.find((x) => x.id === r.employeeId); return <tr key={r.id}><td className="px-4 py-3">{new Date(r.date).toLocaleDateString("fr-FR")}</td><td className="px-4 py-3">{e ? `${e.firstName} ${e.lastName}` : r.employeeId}</td><td className="px-4 py-3"><StatusBadge status={r.state === "present" ? "present" : r.state === "leave" ? "justified" : "absent"} /></td><td className="px-4 py-3">{r.checkIn ?? "—"}</td><td className="px-4 py-3">{r.checkOut ?? "—"}</td><td className="px-4 py-3">{r.mode}</td><td className="px-4 py-3">{r.siteName || "—"}</td><td className="px-4 py-3">{r.geolocationUsed ? `${Math.round(r.distanceMeters ?? 0)} m` : "Non utilisé"}</td><td className="px-4 py-3 text-xs text-muted-foreground">{r.comment || r.refusalReason || "—"}</td></tr>; })}</tbody></table></div>}</Panel>
    <Panel title="Historique RH"><ChangeTimeline scope="rh" limit={8} emptyHint="Les corrections et décisions RH apparaîtront ici." /></Panel>
  </div>;
}

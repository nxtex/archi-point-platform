import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, CircleSlash2, MapPin, PencilLine, ShieldCheck, Smartphone, UserRound, WifiOff } from "lucide-react";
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
import { DEFAULT_PRESENCE_POLICY, decidePunch, isOnApprovedLeave, listPresenceLeaveBlocks, listPresencePolicies, listPresenceRecords, savePresencePolicy, savePresenceRecord, type PresenceMode, type PresencePolicy, type PresenceRecord } from "@/lib/presence";

export const Route = createFileRoute("/presences")({
  head: () => ({ meta: [{ title: "Présences — ArchiPoint." }, { name: "description", content: "Pointage sécurisé avec chantier, mobilité, géolocalisation, télétravail et autorisations individuelles." }] }),
  component: AttendancePage,
});

const MANAGER_ROLES = ["Direction", "RH", "Chef de projet", "Conducteur de travaux"];
const today = () => new Date().toISOString().slice(0, 10);
const nowTime = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

function AttendancePage() {
  const { user, can } = useAuth();
  const queryClient = useQueryClient();
  const manager = !!user && MANAGER_ROLES.includes(user.role);
  const { data: employees, isLoading: employeesLoading } = useEmployees();
  const { data: sites } = useSites();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(user?.employeeId ?? "");
  const employee = employees?.find((item) => item.id === selectedEmployeeId) ?? (user?.employeeId ? employees?.find((item) => item.id === user.employeeId) : undefined);
  const organizationId = user?.organizationId ?? "";
  const date = today();

  const { data: policies = [] } = useQuery({
    queryKey: ["presence-policies", organizationId, manager ? "all" : selectedEmployeeId],
    queryFn: () => firebaseConfigured && organizationId ? listPresencePolicies(requireFirebase().db, organizationId, manager ? undefined : selectedEmployeeId) : Promise.resolve([]),
    enabled: !!organizationId && !!employee,
  });
  const policy = policies.find((item) => item.employeeId === employee?.id);

  const { data: records = [], isLoading: recordsLoading } = useQuery({
    queryKey: ["presence-records", organizationId, user?.uid, manager],
    queryFn: () => firebaseConfigured && organizationId && user ? listPresenceRecords(requireFirebase().db, organizationId, user.uid, manager) : Promise.resolve([]),
    enabled: !!organizationId && !!user,
  });
  const { data: leaveBlocks = [] } = useQuery({
    queryKey: ["presence-leaves", organizationId, user?.uid, manager],
    queryFn: () => firebaseConfigured && organizationId && user ? listPresenceLeaveBlocks(requireFirebase().db, organizationId, user.uid, manager) : Promise.resolve([]),
    enabled: !!organizationId && !!user,
  });

  const savePolicy = useMutation({
    mutationFn: (next: PresencePolicy) => savePresencePolicy(requireFirebase().db, next),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["presence-policies"] }); toast.success("Autorisation de présence enregistrée"); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Impossible d'enregistrer l'autorisation."),
  });
  const saveRecord = useMutation({
    mutationFn: (next: PresenceRecord) => savePresenceRecord(requireFirebase().db, next),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["presence-records"] }); toast.success("Pointage enregistré"); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Le pointage a été refusé par Firebase."),
  });

  const currentRecord = records.find((record) => record.employeeId === employee?.id && record.date === date);
  const approvedLeave = employee ? isOnApprovedLeave(date, leaveBlocks.filter((block) => block.employeeId === employee.id || manager)) : null;
  const [mode, setMode] = useState<PresenceMode>("site");
  const [siteId, setSiteId] = useState("");
  const [policyDraft, setPolicyDraft] = useState<PresencePolicy | null>(null);
  const [comment, setComment] = useState("");

  const effectivePolicy = useMemo<PresencePolicy>(() => policy ?? ({ id: employee?.id ?? "", organizationId, employeeId: employee?.id ?? "", ...DEFAULT_PRESENCE_POLICY, fixedSiteId: sites?.find((site) => site.name === employee?.site)?.id ?? null, fixedSiteName: employee?.site || null, updatedAt: "", updatedBy: "" }), [policy, employee, organizationId, sites]);
  const modes = useMemo(() => {
    const result: Array<{ value: PresenceMode; label: string }> = [];
    if (effectivePolicy.workMode === "fixed_site" && effectivePolicy.fixedSiteId) result.push({ value: "site", label: "Chantier fixe + GPS" });
    if (effectivePolicy.workMode === "mobile" && effectivePolicy.allowMobileSiteSelection) result.push({ value: "mobile", label: "Mobile + GPS" });
    if (effectivePolicy.allowNoGeolocation) result.push({ value: "no_geolocation", label: "Sans géolocalisation — autorisé" });
    if (effectivePolicy.allowTelework) result.push({ value: "telework", label: "Télétravail — autorisé" });
    return result;
  }, [effectivePolicy]);

  const punch = async () => {
    if (!employee || !user) return;
    if (approvedLeave) { toast.error(`Pointage refusé : ${approvedLeave.type} approuvé du ${approvedLeave.startDate} au ${approvedLeave.endDate}.`); return; }
    if (currentRecord?.checkIn && !currentRecord.checkOut) { saveRecord.mutate({ ...currentRecord, checkOut: nowTime(), updatedAt: new Date().toISOString(), updatedBy: user.uid }); return; }
    if (currentRecord?.checkOut) { toast.error("La journée est déjà clôturée."); return; }

    const execute = (coords?: GeolocationCoordinates) => {
      const decision = decidePunch(employee, effectivePolicy, sites ?? [], { mode, siteId: mode === "mobile" ? siteId : effectivePolicy.fixedSiteId, latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null }, date);
      if (!decision.allowed) { toast.error("Pointage refusé", { description: decision.reason ?? "Cette action n'est pas autorisée." }); return; }
      const at = nowTime();
      saveRecord.mutate({ id: `${employee.id}_${date}`, organizationId, employeeId: employee.id, userId: user.uid, createdByUid: user.uid, date, checkIn: at, checkOut: null, mode, state: "present", siteId: decision.site?.id ?? null, siteName: decision.site?.name ?? "Télétravail", latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null, distanceMeters: decision.distanceMeters, geolocationUsed: !!coords, authorization: decision.authorization, refusalReason: null, comment: comment.trim(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), updatedBy: user.uid });
    };
    if (mode === "telework" || mode === "no_geolocation") { execute(); return; }
    if (!navigator.geolocation) { toast.error("Géolocalisation indisponible", { description: "Ce mode exige le GPS. Choisissez un mode autorisé sans géolocalisation." }); return; }
    navigator.geolocation.getCurrentPosition((position) => execute(position.coords), () => toast.error("Pointage refusé", { description: "La position GPS n'a pas pu être obtenue." }), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  };

  const setPolicyForEmployee = (targetId: string) => {
    const target = employees?.find((item) => item.id === targetId); if (!target) return;
    const existing = policies.find((item) => item.employeeId === target.id); setSelectedEmployeeId(target.id);
    setPolicyDraft(existing ?? { id: target.id, organizationId, employeeId: target.id, ...DEFAULT_PRESENCE_POLICY, fixedSiteId: sites?.find((site) => site.name === target.site)?.id ?? null, fixedSiteName: target.site || null, updatedAt: "", updatedBy: user?.uid ?? "" });
  };
  const saveDraft = () => { if (!policyDraft || !user) return; const selected = sites?.find((site) => site.id === policyDraft.fixedSiteId); savePolicy.mutate({ ...policyDraft, fixedSiteName: selected?.name ?? null, updatedAt: new Date().toISOString(), updatedBy: user.uid }); setPolicyDraft(null); };
  const markState = (state: "absent" | "leave") => {
    if (!employee || !user || !manager) return;
    saveRecord.mutate({ id: `${employee.id}_${date}`, organizationId, employeeId: employee.id, userId: employee.id, createdByUid: user.uid, date, checkIn: null, checkOut: null, mode: "site", state, siteId: null, siteName: "", latitude: null, longitude: null, accuracy: null, distanceMeters: null, geolocationUsed: false, authorization: "standard", refusalReason: null, comment: comment.trim() || (state === "leave" ? "Congé enregistré par RH / manager." : "Absence enregistrée par RH / manager."), createdAt: currentRecord?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), updatedBy: user.uid });
  };

  const stats = { present: records.filter((r) => r.state === "present" && r.date === date).length, absent: records.filter((r) => r.state === "absent").length, leave: records.filter((r) => r.state === "leave").length, refused: records.filter((r) => r.state === "refused").length };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Ressources humaines" title="Présences" description="Pointage de bout en bout : chantier fixe, mobilité, GPS, autorisations individuelles, télétravail, congés et absences." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Présences aujourd'hui" value={stats.present} icon={CheckCircle2} loading={recordsLoading} />
        <KpiCard label="Absences" value={stats.absent} icon={CircleSlash2} loading={recordsLoading} />
        <KpiCard label="Congés enregistrés" value={stats.leave} icon={ShieldCheck} loading={recordsLoading} />
        <KpiCard label="Refus / anomalies" value={stats.refused} icon={AlertTriangle} loading={recordsLoading} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(360px,0.7fr)]">
        <Panel title="Pointage du jour" description={employee ? `${employee.firstName} ${employee.lastName} · ${date}` : "Sélectionnez un collaborateur."}>
          {employeesLoading ? <TableSkeleton rows={5} cols={3} /> : !employee ? <p className="text-sm text-muted-foreground">Aucun collaborateur associé à cette session.</p> : (
            <div className="space-y-5">
              {manager && <div className="space-y-2"><Label>Collaborateur</Label><Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}><SelectTrigger><SelectValue placeholder="Choisir un collaborateur" /></SelectTrigger><SelectContent>{(employees ?? []).map((item) => <SelectItem key={item.id} value={item.id}>{item.firstName} {item.lastName}</SelectItem>)}</SelectContent></Select></div>}
              {approvedLeave && <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"><strong>Pointage bloqué.</strong> {approvedLeave.type} approuvé du {approvedLeave.startDate} au {approvedLeave.endDate}.</div>}
              {currentRecord?.state === "absent" && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">Cette journée est déclarée <strong>absente</strong>.</div>}
              {currentRecord?.state === "leave" && <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">Cette journée est déclarée <strong>en congé</strong>.</div>}
              {!currentRecord && modes.length > 0 && <>
                <div className="space-y-2"><Label>Mode de pointage</Label><Select value={mode} onValueChange={(value) => setMode(value as PresenceMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{modes.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div>
                {mode === "mobile" && <div className="space-y-2"><Label>Chantier du jour</Label><Select value={siteId} onValueChange={setSiteId}><SelectTrigger><SelectValue placeholder="Choisir le chantier" /></SelectTrigger><SelectContent>{(sites ?? []).map((site) => <SelectItem key={site.id} value={site.id}>{site.name} · {site.city}</SelectItem>)}</SelectContent></Select></div>}
                <div className="space-y-2"><Label>Commentaire facultatif</Label><Textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Mission extérieure, précision RH…" /></div>
                <Button className="w-full" size="lg" onClick={() => void punch()} disabled={!can("read") || saveRecord.isPending || !!approvedLeave}><MapPin className="size-4" /> Pointer l'arrivée</Button>
              </>}
              {currentRecord?.checkIn && !currentRecord.checkOut && currentRecord.state === "present" && <div className="space-y-4"><div className="rounded-xl border border-border p-4 text-sm">Arrivée enregistrée à <strong>{currentRecord.checkIn}</strong> · {currentRecord.siteName} · {currentRecord.geolocationUsed ? `${Math.round(currentRecord.distanceMeters ?? 0)} m du chantier` : "sans GPS autorisé"}.</div><Button className="w-full" size="lg" onClick={() => void punch()} disabled={saveRecord.isPending}>Pointer la sortie</Button></div>}
              {currentRecord?.checkOut && <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-sm"><strong>Journée clôturée.</strong> Entrée {currentRecord.checkIn ?? "—"} · sortie {currentRecord.checkOut} · {currentRecord.siteName || "—"}.</div>}
              {modes.length === 0 && !currentRecord && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm"><strong>Aucun mode autorisé.</strong> RH / Direction doit configurer le chantier ou une autorisation individuelle.</div>}
              {manager && employee && <div className="flex flex-wrap gap-2 border-t border-border pt-4"><Button variant="outline" onClick={() => markState("absent")} disabled={saveRecord.isPending}>Déclarer absence</Button><Button variant="outline" onClick={() => markState("leave")} disabled={saveRecord.isPending}>Déclarer congé</Button></div>}
            </div>
          )}
        </Panel>

        <Panel title="Configuration individuelle" description="La configuration est contrôlée côté Firestore.">
          {manager ? <div className="space-y-4"><p className="text-sm text-muted-foreground">Chaque collaborateur peut avoir un mode de travail, un chantier fixe et des autorisations individuelles différentes.</p><Button variant="outline" className="w-full" onClick={() => employee && setPolicyDraft({ ...effectivePolicy })} disabled={!employee}><PencilLine className="size-4" /> Modifier la configuration</Button><div className="space-y-2 text-sm"><div className="flex justify-between gap-4"><span>Mode</span><strong>{effectivePolicy.workMode === "mobile" ? "Mobile" : "Chantier fixe"}</strong></div><div className="flex justify-between gap-4"><span>Chantier fixe</span><strong>{effectivePolicy.fixedSiteName ?? "Aucun"}</strong></div><div className="flex justify-between gap-4"><span>Sans géolocalisation</span><strong>{effectivePolicy.allowNoGeolocation ? "Autorisé" : "Refusé"}</strong></div><div className="flex justify-between gap-4"><span>Télétravail</span><strong>{effectivePolicy.allowTelework ? "Autorisé" : "Refusé"}</strong></div><div className="flex justify-between gap-4"><span>Mobile + sélection chantier</span><strong>{effectivePolicy.allowMobileSiteSelection ? "Autorisé" : "Refusé"}</strong></div></div></div> : <div className="space-y-4 text-sm"><div className="flex items-center gap-2"><ShieldCheck className="size-4" /> Mode : <strong>{effectivePolicy.workMode === "mobile" ? "mobile" : "chantier fixe"}</strong></div><div className="flex items-center gap-2"><MapPin className="size-4" /> {effectivePolicy.fixedSiteName ?? "Aucun chantier fixe"}</div><div className="flex items-center gap-2"><WifiOff className="size-4" /> Sans GPS : <strong>{effectivePolicy.allowNoGeolocation ? "autorisé" : "refusé"}</strong></div><div className="flex items-center gap-2"><UserRound className="size-4" /> Télétravail : <strong>{effectivePolicy.allowTelework ? "autorisé" : "refusé"}</strong></div></div>}
        </Panel>
      </div>

      {manager && policyDraft && <Panel title="Modifier l'autorisation individuelle" description="Ces droits déterminent les modes de pointage disponibles et sont appliqués à la prochaine tentative."><div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2"><Label>Collaborateur</Label><Select value={policyDraft.employeeId} onValueChange={setPolicyForEmployee}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(employees ?? []).map((item) => <SelectItem key={item.id} value={item.id}>{item.firstName} {item.lastName}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Mode de travail</Label><Select value={policyDraft.workMode} onValueChange={(value) => setPolicyDraft({ ...policyDraft, workMode: value as PresencePolicy["workMode"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed_site">Chantier fixe</SelectItem><SelectItem value="mobile">Mobile sans chantier fixe</SelectItem></SelectContent></Select></div>
        <div className="space-y-2"><Label>Chantier fixe</Label><Select value={policyDraft.fixedSiteId ?? "none"} onValueChange={(value) => setPolicyDraft({ ...policyDraft, fixedSiteId: value === "none" ? null : value })}><SelectTrigger><SelectValue placeholder="Aucun" /></SelectTrigger><SelectContent><SelectItem value="none">Aucun</SelectItem>{(sites ?? []).map((site) => <SelectItem key={site.id} value={site.id}>{site.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Sélection de chantier en mobile</Label><Select value={policyDraft.allowMobileSiteSelection ? "yes" : "no"} onValueChange={(value) => setPolicyDraft({ ...policyDraft, allowMobileSiteSelection: value === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisé</SelectItem><SelectItem value="no">Refusé</SelectItem></SelectContent></Select></div>
        <div className="space-y-2"><Label>Pointage sans géolocalisation</Label><Select value={policyDraft.allowNoGeolocation ? "yes" : "no"} onValueChange={(value) => setPolicyDraft({ ...policyDraft, allowNoGeolocation: value === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisé individuellement</SelectItem><SelectItem value="no">Refusé</SelectItem></SelectContent></Select></div>
        <div className="space-y-2"><Label>Télétravail</Label><Select value={policyDraft.allowTelework ? "yes" : "no"} onValueChange={(value) => setPolicyDraft({ ...policyDraft, allowTelework: value === "yes" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="yes">Autorisé</SelectItem><SelectItem value="no">Refusé</SelectItem></SelectContent></Select></div>
        <div className="space-y-2"><Label>Autorisation à partir du</Label><Input type="date" value={policyDraft.validFrom ?? ""} onChange={(event) => setPolicyDraft({ ...policyDraft, validFrom: event.target.value || null })} /></div>
        <div className="space-y-2"><Label>Autorisation jusqu'au</Label><Input type="date" value={policyDraft.validUntil ?? ""} onChange={(event) => setPolicyDraft({ ...policyDraft, validUntil: event.target.value || null })} /></div>
        <div className="space-y-2 md:col-span-2"><Label>Motif / note RH</Label><Textarea value={policyDraft.note} onChange={(event) => setPolicyDraft({ ...policyDraft, note: event.target.value })} placeholder="Mission mobile, télétravail autorisé, situation particulière…" /></div>
      </div><div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setPolicyDraft(null)}>Annuler</Button><Button onClick={saveDraft} disabled={savePolicy.isPending}>Enregistrer l'autorisation</Button></div></Panel>}

      <Panel title="Historique des pointages" description="Les refus et corrections ne sont pas transformés en présence valide.">
        {recordsLoading ? <TableSkeleton rows={8} cols={7} /> : <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-sm"><thead><tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Collaborateur</th><th className="px-4 py-3">État</th><th className="px-4 py-3">Entrée</th><th className="px-4 py-3">Sortie</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3">Lieu</th><th className="px-4 py-3">GPS</th><th className="px-4 py-3">Commentaire</th></tr></thead><tbody className="divide-y divide-border">{records.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 100).map((record) => { const target = employees?.find((item) => item.id === record.employeeId); return <tr key={record.id}><td className="px-4 py-3">{new Date(record.date).toLocaleDateString("fr-FR")}</td><td className="px-4 py-3">{target ? `${target.firstName} ${target.lastName}` : record.employeeId}</td><td className="px-4 py-3"><StatusBadge status={record.state === "present" ? "present" : record.state === "leave" ? "justified" : "absent"} /></td><td className="px-4 py-3">{record.checkIn ?? "—"}</td><td className="px-4 py-3">{record.checkOut ?? "—"}</td><td className="px-4 py-3">{record.mode}</td><td className="px-4 py-3">{record.siteName || "—"}</td><td className="px-4 py-3">{record.geolocationUsed ? `${Math.round(record.distanceMeters ?? 0)} m` : "Non utilisé"}</td><td className="max-w-[260px] px-4 py-3 text-xs text-muted-foreground">{record.comment || record.refusalReason || "—"}</td></tr>; })}</tbody></table></div>}
      </Panel>

      <Panel title="Historique RH" description="Les corrections de présence restent auditables."><ChangeTimeline scope="rh" limit={8} emptyHint="Les corrections RH apparaîtront ici." /></Panel>
    </div>
  );
}

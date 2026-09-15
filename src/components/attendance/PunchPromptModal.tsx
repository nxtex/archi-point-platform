import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Crosshair, LogIn, LogOut, MapPin, ShieldAlert, ShieldCheck } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEmployees, useSites } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { DEFAULT_PRESENCE_POLICY, activePolicy, decidePunch, isOnApprovedLeave, listPresenceLeaveBlocks, listPresencePolicies, listPresenceRecords, savePresenceRecord, type PresenceMode, type PresencePolicy, type PresenceRecord } from "@/lib/presence";

const ARRIVAL_START = 7 * 60;
const ARRIVAL_END = 9 * 60;
const DEPARTURE_START = 17 * 60;
const DEPARTURE_END = 20 * 60;
const EXEMPT_ROLE = "Direction";
const MANAGEMENT_ROLES = ["Direction", "RH", "Chef de projet", "Conducteur de travaux"];

type PromptKind = "arrivée" | "départ";

function minutesNow() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

function currentWindow(): PromptKind | null {
  const now = minutesNow();
  if (now >= ARRIVAL_START && now < ARRIVAL_END) return "arrivée";
  if (now >= DEPARTURE_START && now < DEPARTURE_END) return "départ";
  return null;
}

function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const earth = 6371000;
  const p1 = (a.lat * Math.PI) / 180;
  const p2 = (b.lat * Math.PI) / 180;
  const dp = ((b.lat - a.lat) * Math.PI) / 180;
  const dl = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return Math.round(2 * earth * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function effectivePolicy(policy: PresencePolicy | undefined, employeeSite: string, sites: ReturnType<typeof useSites>["data"] = []) {
  return policy ?? ({
    id: "",
    organizationId: "",
    employeeId: "",
    ...DEFAULT_PRESENCE_POLICY,
    fixedSiteId: sites?.find((site) => site.name === employeeSite)?.id ?? null,
    fixedSiteName: employeeSite || null,
    updatedAt: "",
    updatedBy: "",
  } as PresencePolicy);
}

export function PunchPromptModal({ enabled = true }: { enabled?: boolean }) {
  const { user, ready } = useAuth();
  const queryClient = useQueryClient();
  const { data: employees } = useEmployees();
  const { data: sites = [] } = useSites();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PromptKind | null>(null);
  const [mode, setMode] = useState<PresenceMode>("site");
  const [siteId, setSiteId] = useState("");
  const [position, setPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [done, setDone] = useState(false);

  const employee = employees?.find((item) => item.id === user?.employeeId);
  const organizationId = user?.organizationId ?? "";
  const eligible = !!user && ready && user.role !== EXEMPT_ROLE && !MANAGEMENT_ROLES.includes(user.role) && !!employee && employee.status === "active";

  const { data: policies = [] } = useQuery({
    queryKey: ["presence-policies", organizationId, user?.employeeId, "prompt"],
    queryFn: () => listPresencePolicies(requireFirebase().db, organizationId, user!.employeeId!),
    enabled: eligible && firebaseConfigured && !!organizationId && !!user?.employeeId,
  });
  const { data: records = [] } = useQuery({
    queryKey: ["presence-records", organizationId, user?.uid, "prompt"],
    queryFn: () => listPresenceRecords(requireFirebase().db, organizationId, user!.uid, false),
    enabled: eligible && firebaseConfigured && !!organizationId && !!user?.uid,
  });
  const { data: leaveBlocks = [] } = useQuery({
    queryKey: ["presence-leaves", organizationId, user?.uid, "prompt"],
    queryFn: () => listPresenceLeaveBlocks(requireFirebase().db, organizationId, user!.uid, false),
    enabled: eligible && firebaseConfigured && !!organizationId && !!user?.uid,
  });

  const policy = useMemo(() => activePolicy(effectivePolicy(policies.find((item) => item.employeeId === employee?.id), employee?.site ?? "", sites), dayKey()), [policies, employee?.id, employee?.site, sites]);
  const availableModes = useMemo<PresenceMode[]>(() => [
    ...(policy.workMode === "fixed_site" && policy.fixedSiteId ? ["site" as const] : []),
    ...(policy.workMode === "mobile" && policy.allowMobileSiteSelection ? ["mobile" as const] : []),
    ...(policy.allowNoGeolocation ? ["no_geolocation" as const] : []),
    ...(policy.allowTelework ? ["telework" as const] : []),
  ], [policy]);
  const current = records.find((record) => record.employeeId === employee?.id && record.date === dayKey());
  const leave = isOnApprovedLeave(dayKey(), leaveBlocks);
  const activeSite = sites.find((site) => site.id === siteId) ?? (policy.fixedSiteId ? sites.find((site) => site.id === policy.fixedSiteId) : null);
  const distance = activeSite && position ? distanceMeters(position, activeSite) : null;
  const inside = distance !== null && activeSite ? distance <= (activeSite.radius > 0 ? activeSite.radius : 200) : false;

  useEffect(() => {
    if (!eligible || !enabled || !firebaseConfigured || !records) return;
    const windowKind = currentWindow();
    if (!windowKind || leave || availableModes.length === 0) return;
    const today = dayKey();
    const todayRecord = records.find((record) => record.employeeId === employee?.id && record.date === today);
    if (windowKind === "arrivée" && todayRecord) return;
    if (windowKind === "départ" && (!todayRecord?.checkIn || todayRecord.checkOut || todayRecord.state !== "present")) return;
    setKind(windowKind);
    setMode(availableModes[0] ?? "site");
    setSiteId(policy.fixedSiteId ?? sites[0]?.id ?? "");
    setPosition(null);
    setDone(false);
    setOpen(true);
  }, [eligible, enabled, records, leave, availableModes, employee?.id, policy.fixedSiteId, sites]);

  const saveRecord = useMutation({
    mutationFn: (record: PresenceRecord) => savePresenceRecord(requireFirebase().db, record),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["presence-records"] });
      setDone(true);
      toast.success(kind === "arrivée" ? "Arrivée enregistrée" : "Départ enregistré");
      window.setTimeout(() => setOpen(false), 900);
    },
    onError: () => toast.error("Impossible d’enregistrer le pointage. Veuillez réessayer."),
  });

  function locate() {
    if (!navigator.geolocation) {
      toast.error("La géolocalisation est indisponible sur cet appareil.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) });
      },
      () => {
        setLocating(false);
        toast.error("Impossible de récupérer votre position. Autorisez la localisation puis réessayez.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  function punch() {
    if (!user || !employee || !kind) return;
    if (leave) {
      toast.error("Pointage indisponible", { description: `${leave.type} approuvé aujourd’hui.` });
      return;
    }
    const input = {
      mode,
      siteId: mode === "mobile" ? siteId : policy.fixedSiteId,
      latitude: position?.lat ?? null,
      longitude: position?.lng ?? null,
      accuracy: position?.accuracy ?? null,
    };
    const decision = decidePunch(employee, policy, sites, input, dayKey());
    if (!decision.allowed) {
      toast.error("Pointage refusé", { description: decision.reason ?? "Action non autorisée." });
      return;
    }
    const now = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const existing = current;
    saveRecord.mutate(existing && existing.checkIn && !existing.checkOut ? {
      ...existing,
      checkOut: now,
      updatedAt: new Date().toISOString(),
      updatedBy: user.uid,
    } : {
      id: `${employee.id}_${dayKey()}`,
      organizationId,
      employeeId: employee.id,
      userId: user.uid,
      createdByUid: user.uid,
      date: dayKey(),
      checkIn: now,
      checkOut: null,
      mode,
      state: "present",
      siteId: decision.site?.id ?? null,
      siteName: decision.site?.name ?? "Télétravail",
      latitude: position?.lat ?? null,
      longitude: position?.lng ?? null,
      accuracy: position?.accuracy ?? null,
      distanceMeters: decision.distanceMeters,
      geolocationUsed: !!position,
      authorization: decision.authorization,
      refusalReason: null,
      comment: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: user.uid,
    });
  }

  if (!eligible || !enabled || !firebaseConfigured || !ready || user?.role === EXEMPT_ROLE) return null;
  if (!kind || !availableModes.length) return null;

  const needsGps = mode !== "telework" && mode !== "no_geolocation";
  const title = kind === "arrivée" ? "Votre arrivée" : "Votre départ";
  const action = kind === "arrivée" ? "Pointer mon arrivée" : "Pointer mon départ";

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent className="max-w-md overflow-hidden p-0">
      <div className="border-b border-border bg-surface px-6 py-5">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-3 text-xl"><span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">{kind === "arrivée" ? <LogIn className="size-5" /> : <LogOut className="size-5" />}</span>{title}</DialogTitle>
          <DialogDescription>{kind === "arrivée" ? "Enregistrez votre arrivée pour aujourd’hui." : "Enregistrez votre départ pour clôturer la journée."}</DialogDescription>
        </DialogHeader>
      </div>
      <div className="space-y-5 p-6">
        {done ? <div className="flex flex-col items-center gap-3 py-8 text-center"><CheckCircle2 className="size-14 text-success" /><p className="text-lg font-semibold">{kind === "arrivée" ? "Arrivée enregistrée" : "Départ enregistré"}</p></div> : <>
          {availableModes.length > 1 && <div className="space-y-2"><p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Mode</p><Select value={mode} onValueChange={(value) => { setMode(value as PresenceMode); setPosition(null); }}><SelectTrigger className="h-12"><SelectValue /></SelectTrigger><SelectContent>{availableModes.map((item) => <SelectItem key={item} value={item}>{item === "site" ? "Chantier fixe" : item === "mobile" ? "Mobile" : item === "no_geolocation" ? "Sans géolocalisation" : "Télétravail"}</SelectItem>)}</SelectContent></Select></div>}
          {mode === "mobile" && <div className="space-y-2"><p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Chantier du jour</p><Select value={siteId} onValueChange={(value) => { setSiteId(value); setPosition(null); }}><SelectTrigger className="h-12"><SelectValue placeholder="Choisir un chantier" /></SelectTrigger><SelectContent>{sites.map((site) => <SelectItem key={site.id} value={site.id}>{site.name} · {site.city}</SelectItem>)}</SelectContent></Select></div>}
          {needsGps && <div className="rounded-2xl border border-border bg-background/60 p-4"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><MapPin className="size-4 text-muted-foreground" /><span className="text-sm font-medium">Position</span></div>{position && <Badge variant={inside ? "secondary" : "destructive"}>{inside ? "Zone validée" : "Hors zone"}</Badge>}</div>{position ? <div className="mt-3 space-y-1 text-xs text-muted-foreground"><p className="flex items-center gap-2">{inside ? <ShieldCheck className="size-3.5 text-success" /> : <ShieldAlert className="size-3.5 text-destructive" />}{inside ? `À ${distance} m du chantier` : `À ${distance} m · rayon ${activeSite?.radius ?? 0} m`}</p><p>Précision GPS ±{position.accuracy} m</p></div> : <p className="mt-2 text-xs text-muted-foreground">La position est nécessaire pour valider le pointage.</p>}</div>}
          {mode === "no_geolocation" && <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Le pointage sans géolocalisation est autorisé pour votre configuration.</div>}
          {mode === "telework" && <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Votre télétravail est autorisé pour aujourd’hui.</div>}
          {needsGps && <Button variant="outline" className="w-full" onClick={locate} disabled={locating}>{<Crosshair className="size-4" />}{locating ? "Localisation…" : position ? "Actualiser ma position" : "Détecter ma position"}</Button>}
          <Button size="lg" className="w-full" onClick={punch} disabled={saveRecord.isPending || (needsGps && (!position || !activeSite || !inside))}>{kind === "arrivée" ? <LogIn className="size-4" /> : <LogOut className="size-4" />}{action}</Button>
        </>}
      </div>
    </DialogContent>
  </Dialog>;
}

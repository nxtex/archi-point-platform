import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Crosshair, LogIn, LogOut, MapPin, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEmployees, useSites } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { DEFAULT_PRESENCE_POLICY, decidePunch, isOnApprovedLeave, listPresenceLeaveBlocks, listPresencePolicies, listPresenceRecords, savePresenceRecord, type PresenceMode, type PresencePolicy, type PresenceRecord } from "@/lib/presence";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const ARRIVAL_START = 7 * 60;
const ARRIVAL_END = 9 * 60;
const DEPARTURE_START = 17 * 60;
const DEPARTURE_END = 19 * 60;
const MANAGER_ROLES = ["RH", "Chef de projet", "Conducteur de travaux"];
const EXCLUDED_ROLE = "Direction";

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

function toMode(policy: PresencePolicy): PresenceMode | null {
  if (policy.workMode === "mobile" && policy.allowMobileSiteSelection) return "mobile";
  if (policy.workMode === "fixed_site" && policy.fixedSiteId) return "site";
  if (policy.allowNoGeolocation) return "no_geolocation";
  if (policy.allowTelework) return "telework";
  return null;
}

export function PunchPromptModal({ enabled = true }: { enabled?: boolean }) {
  const { user, ready } = useAuth();
  const { data: employees } = useEmployees();
  const { data: sites = [] } = useSites();
  const employee = user?.employeeId ? employees?.find((item) => item.id === user.employeeId) : undefined;
  const org = user?.organizationId ?? "";
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PromptKind | null>(null);
  const [mobileSiteId, setMobileSiteId] = useState("");
  const [position, setPosition] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();

  const eligible = !!user && user.role !== EXCLUDED_ROLE && !!employee && !MANAGER_ROLES.includes(user.role) || !!user && user.role === "Chef de projet" && !!employee;

  const { data: policies = [] } = useQuery({
    queryKey: ["presence-prompt-policies", org, employee?.id],
    queryFn: () => firebaseConfigured && org && employee ? listPresencePolicies(requireFirebase().db, org, employee.id) : Promise.resolve([]),
    enabled: ready && eligible && !!employee && !!org,
  });

  const { data: records = [] } = useQuery({
    queryKey: ["presence-prompt-records", org, user?.uid],
    queryFn: () => firebaseConfigured && org && user ? listPresenceRecords(requireFirebase().db, org, user.uid, false) : Promise.resolve([]),
    enabled: ready && eligible && !!user && !!org,
  });

  const { data: leaves = [] } = useQuery({
    queryKey: ["presence-prompt-leaves", org, user?.uid],
    queryFn: () => firebaseConfigured && org && user ? listPresenceLeaveBlocks(requireFirebase().db, org, user.uid, false) : Promise.resolve([]),
    enabled: ready && eligible && !!user && !!org,
  });

  const policy = policies.find((item) => item.employeeId === employee?.id);
  const effective = useMemo<PresencePolicy | null>(() => {
    if (!employee || !org) return null;
    return policy ?? {
      id: employee.id,
      organizationId: org,
      employeeId: employee.id,
      ...DEFAULT_PRESENCE_POLICY,
      fixedSiteId: sites.find((site) => site.name === employee.site)?.id ?? null,
      fixedSiteName: employee.site || null,
      updatedAt: "",
      updatedBy: "",
    };
  }, [employee, org, policy, sites]);

  const current = records.find((record) => record.employeeId === employee?.id && record.date === dayKey());
  const leave = employee ? isOnApprovedLeave(dayKey(), leaves.filter((item) => item.employeeId === employee.id)) : null;
  const mode = effective ? toMode(effective) : null;
  const activeSite = useMemo(() => {
    if (!mode) return null;
    if (mode === "mobile") return sites.find((site) => site.id === mobileSiteId) ?? null;
    if (mode === "site") return sites.find((site) => site.id === effective?.fixedSiteId) ?? null;
    return null;
  }, [effective, mobileSiteId, mode, sites]);

  const shouldPrompt = ready && enabled && eligible && !!employee && !!effective && !!mode && !leave && !!firebaseConfigured;

  useEffect(() => {
    if (!shouldPrompt || !user || !employee || !effective || !mode) return;
    const windowKind = currentWindow();
    if (!windowKind) return;
    const today = dayKey();
    if (windowKind === "arrivée" && current?.checkIn) return;
    if (windowKind === "départ" && (!current?.checkIn || current.checkOut)) return;
    setKind(windowKind);
    setPosition(null);
    setMobileSiteId(effective.fixedSiteId ?? sites[0]?.id ?? "");
    setOpen(true);
  }, [current, effective, employee, mode, shouldPrompt, sites, user]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      const windowKind = currentWindow();
      if (!windowKind) setOpen(false);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [open]);

  if (!ready || !user || user.role === EXCLUDED_ROLE || !employee || !eligible || !mode || leave || !firebaseConfigured) return null;

  function locate() {
    if (!navigator.geolocation) {
      toast.error("La géolocalisation est indisponible sur cet appareil.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setPosition({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) });
      },
      () => {
        setLocating(false);
        toast.error("Impossible de récupérer votre position. Autorisez la localisation puis réessayez.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  async function punch() {
    if (!kind || !effective || !user || !employee || !mode) return;
    if (kind === "départ" && !current?.checkIn) return;
    if (kind === "arrivée" && current?.checkIn) return;
    if (mode === "mobile" && !activeSite) {
      toast.error("Sélectionnez un chantier.");
      return;
    }
    if (mode !== "telework" && mode !== "no_geolocation" && !position) {
      toast.error("Détectez votre position avant de pointer.");
      return;
    }
    setSaving(true);
    try {
      if (kind === "départ" && current) {
        await savePresenceRecord(requireFirebase().db, { ...current, checkOut: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }), updatedAt: new Date().toISOString(), updatedBy: user.uid });
      } else {
        const decision = decidePunch(employee, effective, sites, {
          mode,
          siteId: mode === "mobile" ? mobileSiteId : effective.fixedSiteId,
          latitude: position?.latitude ?? null,
          longitude: position?.longitude ?? null,
          accuracy: position?.accuracy ?? null,
        }, dayKey());
        if (!decision.allowed) {
          toast.error("Pointage refusé", { description: decision.reason ?? "Action non autorisée." });
          return;
        }
        const now = new Date().toISOString();
        const record: PresenceRecord = {
          id: `${employee.id}_${dayKey()}`,
          organizationId: org,
          employeeId: employee.id,
          userId: user.uid,
          createdByUid: user.uid,
          date: dayKey(),
          checkIn: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
          checkOut: null,
          mode,
          state: "present",
          siteId: decision.site?.id ?? null,
          siteName: decision.site?.name ?? "Télétravail",
          latitude: position?.latitude ?? null,
          longitude: position?.longitude ?? null,
          accuracy: position?.accuracy ?? null,
          distanceMeters: decision.distanceMeters,
          geolocationUsed: !!position,
          authorization: decision.authorization,
          refusalReason: null,
          comment: "",
          createdAt: now,
          updatedAt: now,
          updatedBy: user.uid,
        };
        await savePresenceRecord(requireFirebase().db, record);
      }
      await qc.invalidateQueries({ queryKey: ["presence-prompt-records"] });
      await qc.invalidateQueries({ queryKey: ["presence-records"] });
      toast.success(kind === "arrivée" ? "Arrivée enregistrée" : "Départ enregistré");
      setOpen(false);
    } catch {
      toast.error("Impossible d'enregistrer le pointage. Veuillez réessayer.");
    } finally {
      setSaving(false);
    }
  }

  const isArrival = kind === "arrivée";
  const requiresGps = mode !== "telework" && mode !== "no_geolocation";
  const siteName = activeSite?.name ?? effective.fixedSiteName ?? "";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md overflow-hidden p-0">
        <div className="border-b border-border bg-surface px-6 py-5">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-3 text-xl">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">{isArrival ? <LogIn className="size-5" /> : <LogOut className="size-5" />}</span>
              {isArrival ? "Enregistrer votre arrivée" : "Enregistrer votre départ"}
            </DialogTitle>
            <DialogDescription>{employee.firstName} {employee.lastName}{siteName ? ` · ${siteName}` : ""}</DialogDescription>
          </DialogHeader>
        </div>
        <div className="space-y-5 p-6">
          {mode === "mobile" && <div className="space-y-2"><p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Chantier du jour</p><Select value={mobileSiteId} onValueChange={setMobileSiteId}><SelectTrigger className="h-12"><SelectValue placeholder="Choisir un chantier" /></SelectTrigger><SelectContent>{sites.map((site) => <SelectItem key={site.id} value={site.id}>{site.name}{site.city ? ` · ${site.city}` : ""}</SelectItem>)}</SelectContent></Select></div>}
          {requiresGps && <div className="rounded-2xl border border-border bg-background/60 p-4"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><MapPin className="size-4 text-muted-foreground" /><span className="text-sm font-medium">Position</span></div>{position && <Badge variant="secondary"><ShieldCheck className="mr-1 size-3" />Position détectée</Badge>}</div>{position ? <p className="mt-2 text-xs text-muted-foreground">Précision d’environ ±{position.accuracy} m.</p> : <p className="mt-2 text-xs text-muted-foreground">Votre position sera utilisée pour vérifier la zone autorisée.</p>}</div>}
          {mode === "no_geolocation" && <div className="rounded-2xl border border-border bg-background/60 p-4 text-sm">Le pointage sans géolocalisation est autorisé pour votre profil.</div>}
          {mode === "telework" && <div className="rounded-2xl border border-border bg-background/60 p-4 text-sm">Votre télétravail est autorisé pour cette journée.</div>}
          {requiresGps && <Button variant="outline" className="w-full" onClick={locate} disabled={locating}>{locating ? "Localisation…" : position ? "Actualiser ma position" : <><Crosshair className="size-4" />Détecter ma position</>}</Button>}
          <Button size="lg" className="w-full" onClick={() => void punch()} disabled={saving || (requiresGps && !position) || (mode === "mobile" && !activeSite)}>{isArrival ? <LogIn className="size-4" /> : <LogOut className="size-4" />}{saving ? "Enregistrement…" : isArrival ? "Pointer mon arrivée" : "Pointer mon départ"}</Button>
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldAlert className="size-3.5" /> Vous pouvez fermer cette fenêtre et pointer plus tard pendant la plage autorisée.</div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

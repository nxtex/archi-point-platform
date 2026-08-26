import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Crosshair, LogIn, LogOut, MapPin, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePunches, useSites } from "@/data/hooks";
import type { PunchEntry } from "@/data/types";
import { useSettings } from "@/lib/settings";

const ARRIVAL_START = 7 * 60;
const ARRIVAL_END = 9 * 60;
const DEPARTURE_START = 16 * 60;
const DEPARTURE_END = 18 * 60;

function minutesNow() { const now = new Date(); return now.getHours() * 60 + now.getMinutes(); }
function dayKey() { return new Date().toISOString().slice(0, 10); }
function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) { const R = 6371000; const dLat = ((b.lat - a.lat) * Math.PI) / 180; const dLng = ((b.lng - a.lng) * Math.PI) / 180; const lat1 = (a.lat * Math.PI) / 180; const lat2 = (b.lat * Math.PI) / 180; const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2; return Math.round(2 * R * Math.asin(Math.sqrt(h))); }
function currentWindow(): "arrivée" | "départ" | null { const now = minutesNow(); if (now >= ARRIVAL_START && now < ARRIVAL_END) return "arrivée"; if (now >= DEPARTURE_START && now < DEPARTURE_END) return "départ"; return null; }

export function PunchPromptModal({ enabled = true }: { enabled?: boolean }) {
  const { data: sites } = useSites();
  const { data: history } = usePunches();
  const { settings } = useSettings();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"arrivée" | "départ" | null>(null);
  const [siteId, setSiteId] = useState("");
  const [position, setPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [done, setDone] = useState(false);
  const active = useMemo(() => sites?.find((s) => s.id === siteId) ?? sites?.[0] ?? null, [sites, siteId]);
  const distance = active && position ? distanceMeters(position, active) : null;
  const inside = distance !== null && active ? distance <= active.radius : false;

  useEffect(() => { if (sites?.length && !siteId) setSiteId(sites[0]!.id); }, [sites, siteId]);
  useEffect(() => {
    if (!enabled || !sites || !history) return;
    const windowKind = currentWindow();
    if (!windowKind) return;
    const today = dayKey();
    const hasToday = history.some((p: PunchEntry) => p.at.startsWith(today) && p.kind === windowKind);
    if (hasToday) return;
    setKind(windowKind); setDone(false); setPosition(null); setOpen(true);
  }, [enabled, sites, history]);

  function locate() {
    if (!navigator.geolocation) { toast.error("La géolocalisation est indisponible sur cet appareil."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocating(false); setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) }); },
      () => { setLocating(false); toast.error("Impossible de récupérer votre position. Autorisez la localisation puis réessayez."); },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  }

  function punch() {
    if (!kind || !active || !position) { toast.error("Détectez votre position avant de pointer."); return; }
    if (!inside && settings.geofenceRequired) { toast.error("Pointage refusé — hors zone autorisée", { description: `${distance} m du chantier · rayon ${active.radius} m.` }); return; }
    setDone(true);
    toast.success(`${kind === "arrivée" ? "Arrivée" : "Départ"} enregistrée`, { description: active.name });
    setTimeout(() => setOpen(false), 900);
  }

  const title = kind === "arrivée" ? "Votre arrivée" : "Votre départ";
  const subtitle = kind === "arrivée" ? "Bienvenue. Enregistrez votre arrivée sur le chantier." : "Fin de journée ? Enregistrez votre départ.";

  return <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-md overflow-hidden p-0"><div className="border-b border-border bg-surface px-6 py-5"><div className="flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">{kind === "arrivée" ? <LogIn className="size-5" /> : <LogOut className="size-5" />}</div><div><DialogHeader className="space-y-1 text-left"><DialogTitle className="text-xl">Pointer maintenant</DialogTitle><DialogDescription>{title} · {subtitle}</DialogDescription></DialogHeader></div></div></div><div className="space-y-5 p-6">{done ? <div className="flex flex-col items-center justify-center gap-3 py-8 text-center"><CheckCircle2 className="size-14 text-success"/><div><p className="text-lg font-semibold">{kind === "arrivée" ? "Arrivée enregistrée" : "Départ enregistré"}</p><p className="mt-1 text-sm text-muted-foreground">{active?.name} · {new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</p></div></div> : <><div className="space-y-2"><p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Chantier</p><Select value={siteId} onValueChange={setSiteId}><SelectTrigger className="h-12"><SelectValue placeholder="Sélectionner un chantier" /></SelectTrigger><SelectContent>{(sites ?? []).map((site) => <SelectItem key={site.id} value={site.id}>{site.name} — {site.city}</SelectItem>)}</SelectContent></Select></div><div className="rounded-2xl border border-border bg-background/60 p-4"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><MapPin className="size-4 text-muted-foreground"/><span className="text-sm font-medium">Votre position</span></div>{position && <Badge variant={inside ? "secondary" : "destructive"}>{inside ? "Zone validée" : "Hors zone"}</Badge>}</div>{position ? <div className="mt-3 space-y-1 text-xs text-muted-foreground"><p className="flex items-center gap-2">{inside ? <ShieldCheck className="size-3.5 text-success"/> : <ShieldAlert className="size-3.5 text-destructive"/>}{inside ? `À ${distance} m du chantier` : `À ${distance} m · rayon autorisé ${active?.radius ?? 0} m`}</p><p>Précision GPS ±{position.accuracy} m</p></div> : <p className="mt-2 text-xs text-muted-foreground">La position est nécessaire pour valider le pointage.</p>}</div><Button variant="outline" className="w-full" onClick={locate} disabled={locating}><Crosshair className="size-4"/>{locating ? "Localisation…" : position ? "Actualiser ma position" : "Détecter ma position"}</Button><Button size="lg" className="w-full" onClick={punch} disabled={!position || !active || (settings.geofenceRequired && !inside)}>{kind === "arrivée" ? <LogIn className="size-4"/> : <LogOut className="size-4"/>}Pointer maintenant</Button></>}</div></DialogContent></Dialog>;
}

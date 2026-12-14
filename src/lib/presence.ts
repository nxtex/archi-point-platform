import { collection, deleteDoc, doc, getDocs, query, setDoc, where, type Firestore } from "firebase/firestore";
import type { Employee, Site } from "@/data/types";
import { commitWrite } from "@/lib/firestoreData";

import { ARCHIMED_OFFICE, ARCHIMED_OFFICE_ID, PUNCH_RADIUS_METERS, withOffice } from "@/lib/geofence";
export { ARCHIMED_OFFICE, ARCHIMED_OFFICE_ID, PUNCH_RADIUS_METERS, withOffice };

export type PresenceMode = "site" | "mobile" | "no_geolocation" | "telework";
export type PresenceState = "present" | "absent" | "leave" | "refused";

export interface PresencePolicy { id: string; organizationId: string; employeeId: string; workMode: "fixed_site" | "mobile"; fixedSiteId: string | null; fixedSiteName: string | null; allowNoGeolocation: boolean; allowTelework: boolean; allowMobileSiteSelection: boolean; validFrom: string | null; validUntil: string | null; note: string; updatedAt: string; updatedBy: string; }
export interface PresenceRecord { id: string; organizationId: string; employeeId: string; userId: string; createdByUid: string; date: string; checkIn: string | null; checkOut: string | null; mode: PresenceMode; state: PresenceState; siteId: string | null; siteName: string; latitude: number | null; longitude: number | null; accuracy: number | null; distanceMeters: number | null; geolocationUsed: boolean; authorization: "standard" | "individual" | "telework" | "none"; refusalReason: string | null; comment: string; createdAt: string; updatedAt: string; updatedBy: string; }
export interface PresenceLeaveBlock { id: string; employeeId: string; startDate: string; endDate: string; status: string; type: string; }

export const DEFAULT_PRESENCE_POLICY: Omit<PresencePolicy, "id" | "organizationId" | "employeeId" | "updatedAt" | "updatedBy"> = { workMode: "fixed_site", fixedSiteId: null, fixedSiteName: null, allowNoGeolocation: false, allowTelework: false, allowMobileSiteSelection: false, validFrom: null, validUntil: null, note: "" };

export async function listPresencePolicies(db: Firestore, organizationId: string, employeeId?: string): Promise<PresencePolicy[]> { const ref = collection(db, "presencePolicies"); const snap = employeeId ? await getDocs(query(ref, where("organizationId", "==", organizationId), where("employeeId", "==", employeeId))) : await getDocs(query(ref, where("organizationId", "==", organizationId))); return snap.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<PresencePolicy, "id">) })); }
export async function savePresencePolicy(db: Firestore, policy: PresencePolicy): Promise<PresencePolicy> { await setDoc(doc(db, "presencePolicies", policy.id), policy, { merge: true }); return policy; }
export async function deletePresencePolicy(db: Firestore, id: string): Promise<void> { await deleteDoc(doc(db, "presencePolicies", id)); }
export async function listPresenceRecords(db: Firestore, organizationId: string, userId: string, canManage: boolean): Promise<PresenceRecord[]> { const ref = collection(db, "attendances"); const snap = canManage ? await getDocs(query(ref, where("organizationId", "==", organizationId))) : await getDocs(query(ref, where("organizationId", "==", organizationId), where("userId", "==", userId))); return snap.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<PresenceRecord, "id">) })); }
export async function savePresenceRecord(db: Firestore, record: PresenceRecord): Promise<PresenceRecord> {
  // L'identifiant du document est son chemin : on ne l'écrit pas comme champ (les règles n'autorisent
  // une sortie que si seuls checkOut/updatedAt/updatedBy changent : aucune autre valeur ne doit être modifiée).
  const { id, ...data } = record;
  await commitWrite(setDoc(doc(db, "attendances", id), data, { merge: true }), `upsert attendances/${id}`);
  return record;
}
export async function resolveEmployeeUserId(db: Firestore, organizationId: string, employeeId: string): Promise<string | null> { const snap = await getDocs(query(collection(db, "users"), where("organizationId", "==", organizationId), where("employeeId", "==", employeeId))); return snap.docs[0]?.id ?? null; }
export async function listPresenceLeaveBlocks(db: Firestore, organizationId: string, userId: string, canManage: boolean): Promise<PresenceLeaveBlock[]> { const ref = collection(db, "leaveRequests"); const snap = canManage ? await getDocs(query(ref, where("organizationId", "==", organizationId), where("status", "==", "approuvé"))) : await getDocs(query(ref, where("organizationId", "==", organizationId), where("userId", "==", userId), where("status", "==", "approuvé"))); return snap.docs.map((item) => { const data = item.data() as Record<string, unknown>; return { id: item.id, employeeId: String(data["employeeId"] ?? ""), startDate: String(data["startDate"] ?? ""), endDate: String(data["endDate"] ?? ""), status: String(data["status"] ?? ""), type: String(data["type"] ?? "Congé") }; }); }

export function activePolicy(policy: PresencePolicy | undefined, date: string): PresencePolicy { const base = policy ?? ({ id: "", organizationId: "", employeeId: "", ...DEFAULT_PRESENCE_POLICY, updatedAt: "", updatedBy: "" } as PresencePolicy); if (base.validFrom && date < base.validFrom) return { ...base, allowNoGeolocation: false, allowTelework: false }; if (base.validUntil && date > base.validUntil) return { ...base, allowNoGeolocation: false, allowTelework: false }; return base; }
export function isOnApprovedLeave(date: string, blocks: PresenceLeaveBlock[]): PresenceLeaveBlock | null { return blocks.find((block) => block.startDate <= date && date <= block.endDate && block.status === "approuvé") ?? null; }
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number { const earth = 6371000; const p1 = (lat1 * Math.PI) / 180; const p2 = (lat2 * Math.PI) / 180; const dp = ((lat2 - lat1) * Math.PI) / 180; const dl = ((lng2 - lng1) * Math.PI) / 180; const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 2 * earth * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); }
export interface PunchDecision { allowed: boolean; mode: PresenceMode; authorization: PresenceRecord["authorization"]; reason: string | null; site: Site | null; distanceMeters: number | null; }
export function decidePunch(employee: Employee, policy: PresencePolicy | undefined, sites: Site[], input: { mode: PresenceMode; siteId?: string | null; latitude?: number | null; longitude?: number | null; accuracy?: number | null }, date: string): PunchDecision { const current = activePolicy(policy, date); const allSites = withOffice(sites); const selectedSite = input.siteId ? allSites.find((site) => site.id === input.siteId) ?? null : null; const fixedSite = current.fixedSiteId ? allSites.find((site) => site.id === current.fixedSiteId) ?? null : null; const site = selectedSite ?? (input.mode === "mobile" ? null : fixedSite); const hasGps = Number.isFinite(input.latitude) && Number.isFinite(input.longitude); if (employee.status !== "active") return { allowed: false, mode: input.mode, authorization: "none", reason: "Ce collaborateur n'est pas actif.", site, distanceMeters: null }; if (input.mode === "telework") return current.allowTelework ? { allowed: true, mode: input.mode, authorization: "telework", reason: null, site: null, distanceMeters: null } : { allowed: false, mode: input.mode, authorization: "none", reason: "Le télétravail n'est pas autorisé individuellement pour ce collaborateur.", site: null, distanceMeters: null }; if (input.mode === "no_geolocation") return current.allowNoGeolocation ? { allowed: true, mode: input.mode, authorization: "individual", reason: null, site, distanceMeters: null } : { allowed: false, mode: input.mode, authorization: "none", reason: "Le pointage sans géolocalisation n'est pas autorisé pour ce collaborateur.", site, distanceMeters: null }; if (input.mode === "mobile" && (current.workMode !== "mobile" || !current.allowMobileSiteSelection)) return { allowed: false, mode: input.mode, authorization: "none", reason: "Ce collaborateur n'est pas autorisé à sélectionner un chantier en mode mobile.", site, distanceMeters: null }; if (input.mode === "site" && current.workMode === "mobile" && !input.siteId) return { allowed: false, mode: input.mode, authorization: "none", reason: "Sélectionnez un chantier.", site, distanceMeters: null }; if (!site) return { allowed: false, mode: input.mode, authorization: "none", reason: "Aucun chantier de pointage n'est configuré.", site: null, distanceMeters: null }; if (!hasGps) return { allowed: false, mode: input.mode, authorization: "none", reason: "La géolocalisation est obligatoire pour ce mode de pointage.", site, distanceMeters: null }; const distance = distanceMeters(Number(input.latitude), Number(input.longitude), site.lat, site.lng); const radius = PUNCH_RADIUS_METERS; if (distance > radius) return { allowed: false, mode: input.mode, authorization: "none", reason: `Vous êtes à ${Math.round(distance)} m du chantier, au-delà du rayon autorisé de ${Math.round(radius)} m.${Number.isFinite(input.accuracy) && Number(input.accuracy) > radius ? ` Précision GPS faible (±${Math.round(Number(input.accuracy))} m) : réessayez en extérieur ou à proximité du point.` : ""}`, site, distanceMeters: distance }; return { allowed: true, mode: input.mode, authorization: "standard", reason: null, site, distanceMeters: distance }; }

export interface GpsFix { latitude: number; longitude: number; accuracy: number | null; }
export type GpsFailure = "unsupported" | "denied" | "unavailable";
export class GpsError extends Error { constructor(public readonly reason: GpsFailure) { super(reason); } }

/**
 * Position GPS la plus précise obtenue en quelques secondes. Le rayon de pointage est de 20 m : une
 * position en cache ou une première mesure approximative (wifi / antenne) provoquerait des refus à tort.
 * On écoute donc le GPS en haute précision, sans cache, et on garde la meilleure mesure.
 */
export function getBestPosition(options: { timeoutMs?: number; goodAccuracyMeters?: number } = {}): Promise<GpsFix> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const good = options.goodAccuracyMeters ?? 10;
  return new Promise<GpsFix>((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) { reject(new GpsError("unsupported")); return; }
    let best: GeolocationPosition | null = null;
    let settled = false;
    let watchId: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cleanup = () => { settled = true; if (watchId !== null) navigator.geolocation.clearWatch(watchId); if (timer) clearTimeout(timer); };
    const succeed = () => { if (settled || !best) return; cleanup(); resolve({ latitude: best.coords.latitude, longitude: best.coords.longitude, accuracy: Number.isFinite(best.coords.accuracy) ? best.coords.accuracy : null }); };
    const fail = (reason: GpsFailure) => { if (settled) return; cleanup(); reject(new GpsError(reason)); };
    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
        if (position.coords.accuracy <= good) succeed();
      },
      (error) => { if (error.code === error.PERMISSION_DENIED) fail("denied"); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    );
    timer = setTimeout(() => { if (best) succeed(); else fail("unavailable"); }, timeoutMs);
  });
}

export function gpsErrorMessage(error: unknown): string {
  const reason = error instanceof GpsError ? error.reason : "unavailable";
  if (reason === "unsupported") return "La géolocalisation est indisponible sur cet appareil.";
  if (reason === "denied") return "Localisation refusée. Autorisez la localisation pour ce site dans les réglages du navigateur ou du téléphone.";
  return "La position GPS n'est pas disponible. Activez la localisation précise puis réessayez.";
}

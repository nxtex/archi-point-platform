import type { Site } from "@/data/types";

/** Rayon de pointage autorisé autour d'un lieu, en mètres (règle métier : 20 m, pour tous les lieux). */
export const PUNCH_RADIUS_METERS = 20;

/** Bureau des collaborateurs : lieu de pointage fixe, disponible pour tous sans configuration préalable. */
export const ARCHIMED_OFFICE_ID = "archimed-office";
export const ARCHIMED_OFFICE: Site = { id: ARCHIMED_OFFICE_ID, name: "Bureau Archimed", city: "Alger", country: "Algérie", image: "", manager: "", team: [], progress: 100, status: "active", priority: "normale", lat: 36.749722, lng: 3.038333, radius: PUNCH_RADIUS_METERS, startedAt: "", deliveryAt: "" };

/** Chantiers Firestore + Bureau Archimed (sans doublon). */
export function withOffice(sites: Site[]): Site[] {
  return [ARCHIMED_OFFICE, ...sites.filter((site) => site.id !== ARCHIMED_OFFICE_ID)];
}

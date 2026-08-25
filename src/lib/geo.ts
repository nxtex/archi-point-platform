/** Résultat de recherche d'adresse (OpenStreetMap / Nominatim). */
export interface GeoResult {
  label: string;
  lat: number;
  lng: number;
}

const NOMINATIM = "https://nominatim.openstreetmap.org";

/** Recherche une adresse ou un lieu et renvoie les meilleures correspondances. */
export async function searchAddress(query: string, signal?: AbortSignal): Promise<GeoResult[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const url = `${NOMINATIM}/search?format=jsonv2&limit=6&accept-language=fr&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { signal: signal ?? null, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Recherche d'adresse indisponible");
  const data = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
  return data.map((d) => ({ label: d.display_name, lat: Number(d.lat), lng: Number(d.lon) }));
}

/** Adresse approximative correspondant à un point de la carte. */
export async function reverseGeocode(lat: number, lng: number, signal?: AbortSignal): Promise<string | null> {
  const url = `${NOMINATIM}/reverse?format=jsonv2&accept-language=fr&lat=${lat}&lon=${lng}`;
  const res = await fetch(url, { signal: signal ?? null, headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  const data = (await res.json()) as { display_name?: string };
  return data.display_name ?? null;
}

/** Coordonnées de repli pour situer un projet à partir de sa localisation. */
export const CITY_COORDS: Record<string, [number, number]> = {
  alger: [36.7538, 3.0588],
  "alger-centre": [36.7681, 3.0586],
  casbah: [36.7857, 3.0602],
  "bab el oued": [36.7936, 3.0498],
  hydra: [36.7455, 3.0339],
  kouba: [36.7215, 3.0888],
  "bir mourad rais": [36.7383, 3.0473],
  "dar el beida": [36.7133, 3.2124],
  boumerdes: [36.7593, 3.4721],
  blida: [36.4703, 2.8277],
  tipaza: [36.5892, 2.4479],
  oran: [35.6971, -0.6308],
  constantine: [36.365, 6.6147],
  annaba: [36.9, 7.7667],
  setif: [36.19, 5.4137],
  "sétif": [36.19, 5.4137],
  batna: [35.5559, 6.1741],
  tlemcen: [34.8828, -1.3167],
  bejaia: [36.7509, 5.0567],
  "béjaïa": [36.7509, 5.0567],
  tizi: [36.7169, 4.0497],
  "tizi ouzou": [36.7169, 4.0497],
  ghardaia: [32.4909, 3.6735],
  biskra: [34.8504, 5.7281],
  djelfa: [34.6704, 3.263],
  ouargla: [31.9494, 5.3253],
  bechar: [31.6167, -2.2167],
  mostaganem: [35.9315, 0.0894],
  tiaret: [35.3706, 1.3195],
  skikda: [36.8762, 6.9092],
};

/** Devine des coordonnées à partir d'un texte de localisation libre. */
export function coordsFromLocation(location: string): [number, number] | null {
  const text = location.toLowerCase();
  for (const [city, coords] of Object.entries(CITY_COORDS)) {
    if (text.includes(city)) return coords;
  }
  return null;
}

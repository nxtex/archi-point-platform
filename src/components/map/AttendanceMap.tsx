import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";

export interface AttendanceMapPoint {
  id: string;
  name: string;
  site: string;
  status: "present" | "late";
  checkIn: string | null;
  lat: number;
  lng: number;
  accuracy: number | null;
}
interface SitePoint { id: string; name: string; city: string; lat: number; lng: number; }

export default function AttendanceMap({ points, sites }: { points: AttendanceMapPoint[]; sites: SitePoint[] }) {
  const center: [number, number] = points.length
    ? [points.reduce((sum, point) => sum + point.lat, 0) / points.length, points.reduce((sum, point) => sum + point.lng, 0) / points.length]
    : sites.length ? [sites[0]!.lat, sites[0]!.lng] : [36.75, 3.05];
  return <div className="db-map-wrap"><MapContainer center={center} zoom={6} scrollWheelZoom={false} className="db-attendance-map">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
    {sites.filter((site) => Number.isFinite(site.lat) && Number.isFinite(site.lng)).map((site) => <CircleMarker key={site.id} center={[site.lat, site.lng]} radius={5} pathOptions={{ color:"#777", fillColor:"#777", fillOpacity:.65, weight:1 }}><Popup>{site.name} · {site.city}</Popup></CircleMarker>)}
    {points.map((point) => <CircleMarker key={point.id} center={[point.lat, point.lng]} radius={8} pathOptions={{ color:"#fff", fillColor:point.status === "late" ? "#C58A2C" : "#D0392E", fillOpacity:1, weight:2 }}><Popup><strong>{point.name}</strong><br/>{point.site}<br/>{point.status === "late" ? "En retard" : "Présent"} · {point.checkIn ?? "heure non renseignée"}{point.accuracy ? <><br/>Précision GPS : ±{Math.round(point.accuracy)} m</> : null}</Popup></CircleMarker>)}
  </MapContainer>{!points.length && <div className="db-map-empty">Aucune position GPS de collaborateur n’a été enregistrée aujourd’hui.<br/>Les pointages sans géolocalisation ne sont pas estimés.</div>}</div>;
}

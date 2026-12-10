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
  return <div className="db-map-wrap db-map-brand"><MapContainer center={center} zoom={6} scrollWheelZoom={false} className="db-attendance-map">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · &copy; <a href="https://carto.com/attributions">CARTO</a>' url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"/>
    {sites.filter((site) => Number.isFinite(site.lat) && Number.isFinite(site.lng)).map((site) => <CircleMarker key={site.id} center={[site.lat, site.lng]} radius={6} pathOptions={{ color:"#FFFFFF", fillColor:"#111111", fillOpacity:1, weight:2 }}><Popup><strong>{site.name}</strong><br/>{site.city}<br/>Site ArchiPoint</Popup></CircleMarker>)}
    {points.map((point) => <CircleMarker key={point.id} center={[point.lat, point.lng]} radius={point.status === "late" ? 9 : 8} pathOptions={{ color:"#FFFFFF", fillColor:point.status === "late" ? "#FFFFFF" : "#E3342F", fillOpacity:1, weight:2.5 }}><Popup><strong>{point.name}</strong><br/>{point.site}<br/>{point.status === "late" ? "En retard" : "Présent"} · {point.checkIn ?? "heure non renseignée"}{point.accuracy ? <><br/>Précision GPS : ±{Math.round(point.accuracy)} m</> : null}</Popup></CircleMarker>)}
  </MapContainer>{!points.length && <div className="db-map-empty">Aucune position GPS de collaborateur n’a été enregistrée aujourd’hui.<br/>Les pointages sans géolocalisation ne sont pas estimés.</div>}<div className="db-map-brand-legend"><span><i className="person-present"/> Présent</span><span><i className="person-late"/> En retard</span><span><i className="site-marker"/> Site</span></div></div>;
}

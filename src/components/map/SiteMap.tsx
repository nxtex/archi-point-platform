import "leaflet/dist/leaflet.css";

import { Circle, CircleMarker, MapContainer, Popup } from "react-leaflet";
import { PremiumTiles } from "@/components/map/style";

export interface SiteMapPoint {
  id: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  radius: number;
}

export default function SiteMap({
  points,
  active,
  position,
}: {
  points: SiteMapPoint[];
  active: SiteMapPoint;
  position: { lat: number; lng: number } | null;
}) {
  return (
    <MapContainer
      key={active.id}
      center={[active.lat, active.lng]}
      zoom={14}
      scrollWheelZoom={false}
      style={{ height: 420, width: "100%" }}
      className="z-0"
    >
      <PremiumTiles />
      {points.map((p) => (
        <Circle
          key={p.id}
          center={[p.lat, p.lng]}
          radius={p.radius}
          pathOptions={{
            color: p.id === active.id ? "var(--ap-red-500)" : "var(--ap-neutral-400)",
            fillColor: p.id === active.id ? "var(--ap-red-500)" : "var(--ap-neutral-400)",
            fillOpacity: p.id === active.id ? 0.18 : 0.06,
            weight: p.id === active.id ? 2 : 1,
          }}
        >
          <Popup>
            {p.name} — {p.city} · rayon {p.radius} m
          </Popup>
        </Circle>
      ))}
      {position && (
        <CircleMarker
          center={[position.lat, position.lng]}
          radius={9}
          pathOptions={{
            color: "#FFFFFF",
            fillColor: "var(--ap-info)",
            fillOpacity: 1,
            weight: 3,
          }}
        >
          <Popup>Votre position estimée</Popup>
        </CircleMarker>
      )}
    </MapContainer>
  );
}
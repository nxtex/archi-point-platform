import "leaflet/dist/leaflet.css";

import { Circle, MapContainer, Marker, Popup, CircleMarker } from "react-leaflet";
import { pinIcon, PremiumTiles, type MapPinStatus } from "@/components/map/style";

export interface SiteMapPoint {
  id: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  radius: number;
  status?: MapPinStatus;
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
            color: p.id === active.id ? "#E04444" : "#7C8490",
            fillColor: p.id === active.id ? "#E04444" : "#7C8490",
            fillOpacity: p.id === active.id ? 0.15 : 0.05,
            weight: p.id === active.id ? 2 : 1,
          }}
        />
      ))}
      {points.map((p) => (
        <Marker
          key={p.id}
          position={[p.lat, p.lng]}
          icon={pinIcon({ status: p.status, selected: p.id === active.id })}
        >
          <Popup>{p.name} — {p.city} · rayon {p.radius} m</Popup>
        </Marker>
      ))}
      {position && (
        <CircleMarker
          center={[position.lat, position.lng]}
          radius={8}
          pathOptions={{ color: "#FFFFFF", fillColor: "#20242D", fillOpacity: 1, weight: 3 }}
        >
          <Popup>Votre position estimée</Popup>
        </CircleMarker>
      )}
    </MapContainer>
  );
}

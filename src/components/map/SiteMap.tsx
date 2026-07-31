import "leaflet/dist/leaflet.css";

import { Circle, MapContainer, Marker, Popup, TileLayer } from "react-leaflet";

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
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {points.map((p) => (
        <Circle
          key={p.id}
          center={[p.lat, p.lng]}
          radius={p.radius}
          pathOptions={{
            color: p.id === active.id ? "#6B1E2D" : "#8a8a8a",
            fillColor: p.id === active.id ? "#6B1E2D" : "#8a8a8a",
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
        <Marker position={[position.lat, position.lng]}>
          <Popup>Votre position estimée</Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
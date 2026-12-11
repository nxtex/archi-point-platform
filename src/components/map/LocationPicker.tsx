import "leaflet/dist/leaflet.css";

import { useEffect } from "react";
import { Circle, MapContainer, Marker, useMap, useMapEvents } from "react-leaflet";
import { pinIcon, PremiumTiles } from "@/components/map/style";

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom() < 13 ? 15 : map.getZoom());
  }, [map, lat, lng]);
  return null;
}

function ClickCapture({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click: (e) => onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))),
  });
  return null;
}

/** Carte interactive : un clic (ou un glisser du repère) définit la position du chantier. */
export default function LocationPicker({
  lat,
  lng,
  radius,
  onPick,
  height = 320,
}: {
  lat: number;
  lng: number;
  radius: number;
  onPick: (lat: number, lng: number) => void;
  height?: number;
}) {
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={15}
      scrollWheelZoom={false}
      style={{ height, width: "100%" }}
      className="z-0"
    >
      <PremiumTiles />
      <Recenter lat={lat} lng={lng} />
      <ClickCapture onPick={onPick} />
      <Circle
        center={[lat, lng]}
        radius={radius}
        pathOptions={{ color: "#E04444", fillColor: "#E04444", fillOpacity: 0.18, weight: 2 }}
      />
      <Marker
        position={[lat, lng]}
        icon={pinIcon({ selected: true })}
        draggable
        eventHandlers={{
          dragend: (e) => {
            const p = e.target.getLatLng();
            onPick(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
          },
        }}
      />
    </MapContainer>
  );
}

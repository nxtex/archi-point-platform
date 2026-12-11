import "leaflet/dist/leaflet.css";

import { Circle, MapContainer, Marker, Popup, useMap } from "react-leaflet";
import { pinIcon, PremiumTiles, type MapPinStatus } from "@/components/map/style";
import { Fragment, useEffect } from "react";

export interface MapPoint {
  id: string;
  label: string;
  sublabel?: string;
  lat: number;
  lng: number;
  radius?: number;
  accent?: boolean;
  selected?: boolean;
  status?: MapPinStatus;
}

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0]!.lat, points[0]!.lng], 13);
      return;
    }
    map.fitBounds(
      points.map((p) => [p.lat, p.lng] as [number, number]),
      { padding: [40, 40], maxZoom: 13 },
    );
  }, [map, points]);
  return null;
}

/** Carte de synthèse affichant plusieurs chantiers ou projets. */
export default function PointsMap({
  points,
  height = 460,
  onSelect,
}: {
  points: MapPoint[];
  height?: number;
  onSelect?: (id: string) => void;
}) {
  const first = points[0];
  return (
    <MapContainer
      center={first ? [first.lat, first.lng] : [36.7538, 3.0588]}
      zoom={11}
      scrollWheelZoom={false}
      style={{ height, width: "100%" }}
      className="z-0"
    >
      <PremiumTiles />
      <FitBounds points={points} />
      {points.map((p) => (
        <Fragment key={p.id}>
          {p.radius ? (
            <Circle
              center={[p.lat, p.lng]}
              radius={p.radius}
              pathOptions={{
                color: p.accent ? "#E04444" : "#7C8490",
                fillColor: p.accent ? "#E04444" : "#7C8490",
                fillOpacity: p.accent ? 0.18 : 0.07,
                weight: p.accent ? 2 : 1,
              }}
            />
          ) : null}
          <Marker
            position={[p.lat, p.lng]}
            icon={pinIcon({ status: p.status, selected: p.selected })}
            eventHandlers={{ click: () => onSelect?.(p.id) }}
          >
            <Popup>
              <strong>{p.label}</strong>
              {p.sublabel ? (
                <>
                  <br />
                  {p.sublabel}
                </>
              ) : null}
            </Popup>
          </Marker>
        </Fragment>
      ))}
    </MapContainer>
  );
}

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { pinIcon, PremiumTiles, type MapPinStatus } from "@/components/map/style";
import { Button } from "@/components/ui/button";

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
  address?: string;
  progress?: number;
  overdueDays?: number;
  teamCount?: number;
  teamMembers?: string[];
  kind?: string;
}

type FilterStatus = "all" | MapPinStatus;

const STATUS_LABELS: Record<MapPinStatus, string> = {
  in_progress: "En cours",
  planned: "Planifié",
  at_risk: "À risque",
  overdue: "En retard",
  delivered: "Livré",
  selection: "Sélection",
};
const STATUS_COLORS: Record<MapPinStatus, string> = {
  in_progress: "#16181D",
  planned: "#5C6270",
  at_risk: "#8A5A14",
  overdue: "#A8322A",
  delivered: "#2F7D4F",
  selection: "#D9534A",
};

function ZoomWatcher({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMapEvents({ zoomend: (event) => onZoom(event.target.getZoom()) });
  useEffect(() => onZoom(map.getZoom()), [map, onZoom]);
  return null;
}

function MapLayer({
  points,
  onSelect,
}: {
  points: MapPoint[];
  onSelect?: (id: string) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  const [, setMapRevision] = useState(0);
  useMapEvents({ zoomend: () => { setZoom(map.getZoom()); setMapRevision((n) => n + 1); }, moveend: () => setMapRevision((n) => n + 1) });
  const [openedId, setOpenedId] = useState<string | null>(null);
  const onZoom = (value: number) => setZoom(value);

  const groups = useMemo(() => {
    const threshold = 52;
    const result: MapPoint[][] = [];
    for (const point of points) {
      const pixel = map.latLngToContainerPoint([point.lat, point.lng]);
      const group = result.find((items) => items.some((item) => {
        const other = map.latLngToContainerPoint([item.lat, item.lng]);
        return pixel.distanceTo(other) <= threshold;
      }));
      if (group) group.push(point);
      else result.push([point]);
    }
    return result;
  }, [map, points, zoom]);

  return (
    <>
      <ZoomWatcher onZoom={onZoom} />
      {groups.map((group) => {
        if (group.length > 1) {
          const lat = group.reduce((sum, p) => sum + p.lat, 0) / group.length;
          const lng = group.reduce((sum, p) => sum + p.lng, 0) / group.length;
          const clusterIcon = L.divIcon({
            className: "ap-cluster-wrapper",
            html: `<span class="ap-map-cluster">${group.length}</span>`,
            iconSize: [38, 38],
            iconAnchor: [19, 19],
          });
          return (
            <Marker
              key={group.map((p) => p.id).join("-")}
              position={[lat, lng]}
              icon={clusterIcon}
              eventHandlers={{
                click: () => {
                  const bounds = L.latLngBounds(group.map((p) => [p.lat, p.lng] as [number, number]));
                  map.fitBounds(bounds, { padding: [48, 48], maxZoom: Math.max(map.getZoom() + 2, 15) });
                },
              }}
            />
          );
        }
        const p = group[0]!;
        const status = p.status ?? "in_progress";
        const isOpened = openedId === p.id;
        const lateText = p.overdueDays && p.overdueDays > 0 ? `${p.overdueDays} jour${p.overdueDays > 1 ? "s" : ""} de retard` : "Aucun retard signalé";
        return (
          <Fragment key={p.id}>
            {p.radius ? (
              <Circle
                center={[p.lat, p.lng]}
                radius={p.radius}
                pathOptions={{ color: STATUS_COLORS[status], fillColor: STATUS_COLORS[status], fillOpacity: 0.07, weight: 1 }}
              />
            ) : null}
            <Marker
              position={[p.lat, p.lng]}
              icon={pinIcon({ status, selected: p.selected })}
              eventHandlers={{
                click: () => {
                  if (isOpened && onSelect) onSelect(p.id);
                  else setOpenedId(p.id);
                },
              }}
            >
              <Popup
                closeButton={false}
                autoPan
                className="ap-site-popup"
                eventHandlers={{ remove: () => setOpenedId((current) => current === p.id ? null : current) }}
              >
                <div className="ap-site-card">
                  <div className="ap-site-card-head">
                    <span className="ap-site-status" style={{ backgroundColor: STATUS_COLORS[status] }} />
                    <span>{STATUS_LABELS[status]}</span>
                    <span className="ap-site-progress">{p.progress ?? 0}%</span>
                    <button type="button" className="ap-site-close" aria-label="Fermer la fiche" onClick={(event) => { event.stopPropagation(); map.closePopup(); }}>×</button>
                  </div>
                  <h3>{p.label}</h3>
                  <p className="ap-site-address">{p.address || p.sublabel || "Adresse non renseignée"}</p>
                  <div className="ap-site-metrics">
                    <div><small>Avancement</small><strong>{p.progress ?? 0}%</strong></div>
                    <div><small>Retard</small><strong>{lateText}</strong></div>
                    <div><small>Équipe affectée ({p.teamMembers?.length ?? p.teamCount ?? 0})</small><strong>{p.teamMembers?.length ? p.teamMembers.join(", ") : p.teamCount ? `${p.teamCount} collaborateur(s) affecté(s)` : "Aucun membre renseigné"}</strong></div>
                  </div>
                  <button
                    type="button"
                    className="ap-site-link"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      // Let Leaflet finish its popup event before opening the React dialog.
                      window.requestAnimationFrame(() => onSelect?.(p.id));
                    }}
                  >
                    Voir le chantier <span aria-hidden="true">→</span>
                  </button>
                </div>
              </Popup>
            </Marker>
          </Fragment>
        );
      })}
    </>
  );
}

/** Carte interactive ArchiPoint : statuts, regroupement, fiche courte et vue liste. */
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
  const [view, setView] = useState<"map" | "list">("map");
  const [status, setStatus] = useState<FilterStatus>("all");
  const [kind, setKind] = useState("all");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const savedStatus = params.get("mapStatus");
    const savedKind = params.get("mapKind");
    if (savedStatus && ["all", "in_progress", "planned", "at_risk", "overdue", "delivered", "selection"].includes(savedStatus)) setStatus(savedStatus as FilterStatus);
    if (savedKind) setKind(savedKind);
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (status === "all") url.searchParams.delete("mapStatus");
    else url.searchParams.set("mapStatus", status);
    if (kind === "all") url.searchParams.delete("mapKind");
    else url.searchParams.set("mapKind", kind);
    window.history.replaceState(window.history.state, "", url);
  }, [status, kind]);

  const kinds = useMemo(() => Array.from(new Set(points.map((p) => p.kind).filter(Boolean))) as string[], [points]);
  const filtered = useMemo(() => points.filter((p) =>
    (status === "all" || (p.status ?? "in_progress") === status) &&
    (kind === "all" || p.kind === kind) &&
    (!query || `${p.label} ${p.address ?? ""} ${p.sublabel ?? ""}`.toLowerCase().includes(query.toLowerCase()))
  ), [points, status, kind, query]);

  return (
    <div className="ap-map-module">
      <div className="ap-map-toolbar">
        <div className="ap-map-filters">
          <input aria-label="Rechercher un chantier" placeholder="Rechercher…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select aria-label="Filtrer par statut" value={status} onChange={(e) => setStatus(e.target.value as FilterStatus)}>
            <option value="all">Tous les statuts</option>
            {Object.entries(STATUS_LABELS).filter(([key]) => key !== "selection").map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <select aria-label="Filtrer par type" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="all">Tous les types</option>
            {kinds.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <div className="ap-map-view-switch">
          <Button size="sm" variant={view === "map" ? "secondary" : "ghost"} onClick={() => setView("map")}>Carte</Button>
          <Button size="sm" variant={view === "list" ? "secondary" : "ghost"} onClick={() => setView("list")}>Liste ({filtered.length})</Button>
        </div>
      </div>
      <div className="ap-map-legend" aria-label="Légende des statuts">
        {(["in_progress", "planned", "at_risk", "overdue", "delivered"] as MapPinStatus[]).map((key) => (
          <button type="button" key={key} className={status === key ? "active" : ""} onClick={() => setStatus(status === key ? "all" : key)}>
            <span style={{ background: STATUS_COLORS[key] }} />{STATUS_LABELS[key]}
          </button>
        ))}
      </div>
      {view === "map" ? (
        <MapContainer
          center={first ? [first.lat, first.lng] : [36.7538, 3.0588]}
          zoom={11}
          scrollWheelZoom
          style={{ height, width: "100%" }}
          className="z-0"
        >
          <PremiumTiles />
          <MapLayer points={filtered} onSelect={onSelect} />
        </MapContainer>
      ) : (
        <div className="ap-map-list" style={{ maxHeight: height, overflow: "auto" }}>
          {filtered.map((point) => {
            const key = point.status ?? "in_progress";
            return (
              <button type="button" key={point.id} className="ap-map-list-row" onClick={() => onSelect?.(point.id)}>
                <span className="ap-map-list-pin" style={{ background: STATUS_COLORS[key] }} />
                <span className="ap-map-list-copy"><strong>{point.label}</strong><small>{point.address || point.sublabel || "Adresse non renseignée"}</small></span>
                <span className="ap-map-list-status">{STATUS_LABELS[key]}</span>
                <span className="ap-map-list-progress">{point.progress ?? 0}%</span>
              </button>
            );
          })}
          {filtered.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Aucun chantier pour ces filtres.</p>}
        </div>
      )}
    </div>
  );
}

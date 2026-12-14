import { Suspense, lazy, useEffect, useState } from "react";
import type { MapBlock } from "@/lib/archi/contract";
import { WidgetFrame } from "./shared";

const PointsMap = lazy(() => import("@/components/map/PointsMap"));
const STATUS_LABEL: Record<MapBlock["points"][number]["status"], string> = {
  in_progress: "En cours", planned: "Planifié", at_risk: "À risque", overdue: "En retard", delivered: "Livré", selection: "Position",
};

export function MapWidget({ block }: { block: MapBlock }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const counts = new Map<string, number>();
  for (const point of block.points) counts.set(point.status, (counts.get(point.status) ?? 0) + 1);
  return (
    <WidgetFrame block={block} eyebrow="CARTE" className="ax-map-card">
      <div className="ax-map" aria-label={block.points.length + " position(s) sur la carte"}>
        {ready ? (
          <Suspense fallback={<div className="ax-map-loading">Chargement de la carte…</div>}>
            <PointsMap
              height={320}
              points={block.points.map((point) => ({
                id: point.id, label: point.label, lat: point.lat, lng: point.lng, status: point.status,
                ...(point.sublabel ? { sublabel: point.sublabel, address: point.sublabel } : {}),
                ...(point.progress !== undefined ? { progress: point.progress } : {}),
                ...(point.teamCount !== undefined ? { teamCount: point.teamCount } : {}),
                ...(point.kind ? { kind: point.kind } : {}),
              }))}
            />
          </Suspense>
        ) : <div className="ax-map-loading">Chargement de la carte…</div>}
      </div>
      <div className="ax-legend">{[...counts.entries()].map(([status, count]) => <span key={status}>{STATUS_LABEL[status as keyof typeof STATUS_LABEL]}<b>{count}</b></span>)}</div>
    </WidgetFrame>
  );
}

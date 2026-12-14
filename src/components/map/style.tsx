import "maplibre-gl/dist/maplibre-gl.css";
import L from "leaflet";
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import { useEffect, useState } from "react";
import { useMap } from "react-leaflet";

function useIsDark() {
  const [dark, setDark] = useState(
    () => typeof document !== "undefined" && document.documentElement.classList.contains("dark"),
  );
  useEffect(() => {
    const el = document.documentElement;
    const obs = new MutationObserver(() => setDark(el.classList.contains("dark")));
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/** Fond vectoriel MapLibre GL alimenté par les tuiles OpenFreeMap. */
export function PremiumTiles() {
  const map = useMap();
  const dark = useIsDark();

  useEffect(() => {
    const layer = maplibreGL({
      style: dark ? "/maps/archipoint-dark.json" : "/maps/archipoint-light.json",
      interactive: false,
      attributionControl: false,
      maxPitch: 0,
    });
    layer.addTo(map);
    return () => {
      if (map.hasLayer(layer)) map.removeLayer(layer);
    };
  }, [map, dark]);

  return null;
}

/** Corrige la taille de la carte lorsqu'elle est révélée dans un onglet ou une modale. */
export function InvalidateOnMount() {
  const map = useMap();
  useEffect(() => {
    const fix = () => map.invalidateSize();
    const t1 = window.setTimeout(fix, 60);
    const t2 = window.setTimeout(fix, 320);
    window.addEventListener("resize", fix);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", fix);
    };
  }, [map]);
  return null;
}

export type MapPinStatus = "in_progress" | "planned" | "at_risk" | "overdue" | "delivered" | "selection";

const PIN_COLORS: Record<MapPinStatus, string> = {
  "in_progress": "#16181D",
  "planned": "#5C6270",
  "at_risk": "#8A5A14",
  "overdue": "#A8322A",
  "delivered": "#2F7D4F",
  "selection": "#D9534A"
};

const PIN_GLYPHS: Record<MapPinStatus, string> = {
  "in_progress": "<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"2\"/><path d=\"M9 7h1M14 7h1M9 11h1M14 11h1M10 21v-4h4v4\"/>",
  "planned": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>",
  "at_risk": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>",
  "overdue": "<path d=\"m10.3 3.9-7.9 14.1a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z\"/><path d=\"M12 9v4M12 17h.01\"/>",
  "delivered": "<path d=\"m5 12 4.5 4.5L19 7.5\"/>",
  "selection": "<circle cx=\"12\" cy=\"12\" r=\"5\"/>"
};

/** SVG natifs ArchiPoint : aucun chargement d'image externe. */
export function pinIcon(options?: { status?: MapPinStatus | undefined; selected?: boolean | undefined; label?: string | undefined; pulse?: boolean | undefined }) {
  const status = options?.selected ? "selection" : options?.status ?? "in_progress";
  const color = PIN_COLORS[status];
  const glyph = PIN_GLYPHS[status];
  return L.divIcon({
    className: "ap-pin-wrapper",
    iconSize: [36, 48],
    iconAnchor: [18, 46],
    popupAnchor: [0, -42],
    html: `<svg viewBox="0 0 48 64" width="36" height="48" aria-hidden="true">
      <path d="M24 62 L10.8 38.6 A21.2 21.2 0 1 1 37.2 38.6 Z" fill="${color}"/>
      <g transform="translate(15 13) scale(0.75)" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
    </svg>`,
  });
}

/** Repère GPS utilisateur distinct des chantiers. */
export function userIcon() {
  return L.divIcon({
    className: "ap-pin-wrapper",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: '<div class="ap-user-dot"></div>',
  });
}

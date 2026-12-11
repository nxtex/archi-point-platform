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
  in_progress: "#17191D",
  planned: "#626873",
  at_risk: "#A87512",
  overdue: "#B42318",
  delivered: "#12805C",
  selection: "#E04444",
};

const PIN_GLYPHS: Record<MapPinStatus, string> = {
  in_progress: '<path d="M7 3h10v14H7z M4 17h16 M10 6h4 M10 9h4 M10 12h4" />',
  planned: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4 M16 3v4 M4 10h16"/>',
  at_risk: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6 M12 16h.01"/>',
  overdue: '<path d="M12 3 22 20H2L12 3Z"/><path d="M12 9v5 M12 17h.01"/>',
  delivered: '<path d="m5 12 4 4L19 6"/>',
  selection: '<path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.2"/>',
};

/** Marqueur vectoriel ArchiPoint : aucune image distante, donc aucun pictogramme cassé. */
export function pinIcon(options?: { status?: MapPinStatus; selected?: boolean; label?: string; pulse?: boolean }) {
  const status = options?.selected ? "selection" : options?.status ?? "in_progress";
  const color = PIN_COLORS[status];
  const label = options?.label ?? "";
  const pulse = options?.pulse ?? false;
  const selectedMarkup = `
    <div class="ap-map-pin ap-map-pin-selected${pulse ? " ap-map-pin-pulse" : ""}">
      <svg viewBox="0 0 64 76" width="64" height="76" aria-hidden="true">
        <path d="M32 73C32 73 59 43 59 29A27 27 0 1 0 5 29C5 43 32 73 32 73Z"
          fill="#E04444" stroke="#FFFFFF" stroke-width="5"/>
        <circle cx="32" cy="29" r="16" fill="#FFFFFF"/>
        <path d="M32 43S43 31 43 24A11 11 0 1 0 21 24C21 31 32 43 32 43Z"
          fill="#E04444"/>
        <circle cx="32" cy="24" r="3.5" fill="#FFFFFF"/>
      </svg>
    </div>`;
  if (options?.selected) {
    return L.divIcon({
      className: "ap-pin-wrapper",
      iconSize: [68, 80],
      iconAnchor: [34, 76],
      popupAnchor: [0, -72],
      html: selectedMarkup,
    });
  }
  return L.divIcon({
    className: "ap-pin-wrapper",
    iconSize: [38, 48],
    iconAnchor: [19, 46],
    popupAnchor: [0, -42],
    html: `
      <div class="ap-map-pin${pulse ? " ap-map-pin-pulse" : ""}" style="--pin-color:${color}">
        <svg viewBox="0 0 24 28" width="38" height="44" aria-hidden="true">
          <path d="M12 27S22 16.8 22 10.8A10 10 0 1 0 2 10.8C2 16.8 12 27 12 27Z"
            fill="${color}" stroke="rgba(255,255,255,.94)" stroke-width="1.5"/>
          <g transform="translate(4 3.8)" fill="none" stroke="#fff" stroke-width="1.7"
            stroke-linecap="round" stroke-linejoin="round">${PIN_GLYPHS[status]}</g>
        </svg>
        ${label ? `<span class="ap-pin-label">${label}</span>` : ""}
      </div>`,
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

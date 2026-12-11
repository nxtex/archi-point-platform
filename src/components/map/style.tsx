import L from "leaflet";
import { useEffect, useState } from "react";
import { TileLayer, useMap } from "react-leaflet";

const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

/** Fonds de carte vectorisés premium (dessin, jamais satellite). */
const TILES = {
  light: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
  dark: "https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png",
} as const;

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

/** Couche de tuiles élégante qui suit le thème clair / sombre de l'application. */
export function PremiumTiles() {
  const dark = useIsDark();
  return (
    <TileLayer
      key={dark ? "dark" : "light"}
      attribution={CARTO_ATTRIBUTION}
      url={dark ? TILES.dark : TILES.light}
      maxZoom={20}
      detectRetina
    />
  );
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

const WINE = "var(--ap-red-500)";

/** Repère sur mesure : goutte pleine, halo et ombre portée (aucune image externe). */
export function pinIcon(options?: { color?: string; label?: string; pulse?: boolean }) {
  const color = options?.color ?? WINE;
  const label = options?.label ?? "";
  const pulse = options?.pulse ?? false;
  return L.divIcon({
    className: "ap-pin-wrapper",
    iconSize: [34, 44],
    iconAnchor: [17, 42],
    popupAnchor: [0, -38],
    html: `
      <div class="ap-pin${pulse ? " ap-pin-pulse" : ""}" style="--pin:${color}">
        <svg viewBox="0 0 34 44" width="34" height="44" aria-hidden="true">
          <path d="M17 43C17 43 32 26.5 32 16.2C32 7.7 25.3 1 17 1S2 7.7 2 16.2C2 26.5 17 43 17 43Z"
            fill="var(--pin)" stroke="rgba(255,255,255,.92)" stroke-width="2"/>
          <circle cx="17" cy="16" r="5.6" fill="rgba(255,255,255,.95)"/>
        </svg>
        ${label ? `<span class="ap-pin-label">${label}</span>` : ""}
      </div>`,
  });
}

/** Repère de position de l'utilisateur (point bleu façon GPS). */
export function userIcon() {
  return L.divIcon({
    className: "ap-pin-wrapper",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -12],
    html: '<div class="ap-user-dot"></div>',
  });
}

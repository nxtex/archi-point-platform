import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

type Theme = "light" | "dark";

const THEME_WIPE_MS = 1500;

type PourEdge = { x: number; y: number }[];

/**
 * Peinture qui se verse : le nouveau thème descend depuis le haut avec un bord irrégulier.
 * Chaque colonne a son propre retard (plus marqué loin du bouton) et une vitesse légèrement différente,
 * puis le profil est lissé pour obtenir des coulures arrondies plutôt que des pointes.
 * On renvoie une suite de profils (même nombre de points) à interpoler comme keyframes de clip-path.
 */
function buildPourEdges(width: number, height: number, originX: number): PourEdge[] {
  const columns = 96;
  const steps = 52;
  const reach = height * 1.18;
  const spread = Math.max(width, 1);
  // Bruit basse fréquence (somme de sinusoïdes) : de larges coulures plutôt que des pointes colonne par colonne.
  const waves = Array.from({ length: 4 }, (_, k) => ({ freq: 1.5 + k * 1.7 + Math.random(), phase: Math.random() * Math.PI * 2, weight: 1 / (k + 1) }));
  const waveTotal = waves.reduce((sum, w) => sum + w.weight, 0);
  const delays = Array.from({ length: columns + 1 }, (_, i) => {
    const x = (i / columns) * width;
    const noise = waves.reduce((sum, w) => sum + w.weight * (0.5 + 0.5 * Math.sin((i / columns) * Math.PI * 2 * w.freq + w.phase)), 0) / waveTotal;
    return 0.28 * (Math.abs(x - originX) / spread) + 0.26 * noise + Math.random() * 0.02;
  });
  const maxDelay = Math.max(...delays);
  const speeds = delays.map(() => 1);
  const frames: PourEdge[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const progress = step / steps;
    const raw = delays.map((delay, i) => {
      const local = Math.min(1, Math.max(0, ((progress - delay) / Math.max(0.0001, 1 - maxDelay)) * (speeds[i] ?? 1)));
      const eased = local * local * (3 - 2 * local); // lent au départ (la peinture s'accroche), puis elle file
      return eased * reach;
    });
    // Lissage répété : bords en coulures arrondies. Les valeurs finales restent ≥ la hauteur de l'écran.
    let smooth = raw;
    for (let pass = 0; pass < 6; pass += 1) {
      smooth = smooth.map((value, i) => {
        const left = smooth[Math.max(0, i - 1)] ?? value;
        const right = smooth[Math.min(columns, i + 1)] ?? value;
        return (left + value * 2 + right) / 4;
      });
    }
    frames.push(smooth.map((y, i) => ({ x: (i / columns) * width, y })));
  }
  return frames;
}

const polygonAbove = (edge: PourEdge, width: number) => `polygon(0px 0px, ${width}px 0px, ${[...edge].reverse().map((p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(", ")})`;
const polygonBelow = (edge: PourEdge, width: number, height: number) => `polygon(${edge.map((p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(", ")}, ${width}px ${height * 1.4}px, 0px ${height * 1.4}px)`;

const ThemeContext = createContext<{ theme: Theme; toggle: (origin?: HTMLElement) => void }>({
  theme: "light",
  toggle: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const stored = window.localStorage.getItem("archipoint-theme");
    if (stored === "dark" || stored === "light") setTheme(stored);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.dataset["theme"] = theme;
    const themeColor = document.querySelector<HTMLMetaElement>("meta[name=theme-color]");
    themeColor?.setAttribute("content", theme === "dark" ? "#111318" : "#F3F4F6");
  }, [theme]);

  const toggle = useCallback((origin?: HTMLElement) => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const commit = () => {
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.dataset["theme"] = next;
      document.querySelector<HTMLMetaElement>("meta[name=theme-color]")?.setAttribute("content", next === "dark" ? "#111318" : "#F3F4F6");
      try { window.localStorage.setItem("archipoint-theme", next); } catch { /* stockage indisponible : le thème reste appliqué pour la session */ }
      // flushSync : l'interface React (icône du bouton, graphiques…) est à jour avant la capture « après » de la transition.
      flushSync(() => setTheme(next));
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      commit();
      return;
    }
    // Le versement part du bouton de thème (en-tête, paramètres ou commande vocale) quand il est affiché.
    const source = origin ?? document.querySelector<HTMLElement>("[data-theme-toggle]");
    const rect = source?.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const edges = buildPourEdges(width, height, rect ? rect.left + rect.width / 2 : width / 2);
    const doc = document as Document & { startViewTransition?: (callback: () => void) => { ready: Promise<void>; finished: Promise<void> } };
    const timing = { duration: THEME_WIPE_MS, easing: "linear" } as const;

    if (typeof doc.startViewTransition === "function") {
      const transition = doc.startViewTransition(commit);
      transition.ready.then(() => {
        document.documentElement.animate(
          { clipPath: edges.map((edge) => polygonAbove(edge, width)) },
          { ...timing, pseudoElement: "::view-transition-new(root)" },
        );
      }).catch(() => { /* transition annulée ou interrompue : le thème est déjà appliqué */ });
      return;
    }

    // Navigateurs sans View Transitions : l'ancien thème recouvre la page puis se découvre de haut en bas, à l'identique.
    const cover = document.createElement("div");
    Object.assign(cover.style, {
      position: "fixed", inset: "0", background: theme === "dark" ? "#111318" : "#F3F4F6",
      zIndex: "2147483000", pointerEvents: "none", clipPath: polygonBelow(edges[0] ?? [], width, height), willChange: "clip-path",
    });
    document.body.appendChild(cover);
    commit();
    const animation = cover.animate({ clipPath: edges.map((edge) => polygonBelow(edge, width, height)) }, { ...timing, fill: "forwards" });
    animation.onfinish = () => cover.remove();
    animation.oncancel = () => cover.remove();
    window.setTimeout(() => cover.remove(), THEME_WIPE_MS + 400);
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
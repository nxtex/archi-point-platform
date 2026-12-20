import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

type Theme = "light" | "dark";

const THEME_WIPE_MS = 650;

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
    // Sans origine explicite (paramètres, commande vocale), le wipe part du bouton de thème de l'en-tête s'il est affiché.
    const source = origin ?? document.querySelector<HTMLElement>("[data-theme-toggle]");
    if (!source || reducedMotion) {
      commit();
      return;
    }
    const rect = source.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) * 1.05;
    const doc = document as Document & { startViewTransition?: (callback: () => void) => { ready: Promise<void>; finished: Promise<void> } };

    if (typeof doc.startViewTransition === "function") {
      // Le nouveau thème se déploie en cercle depuis le bouton. L'animation est pilotée en JS avec des valeurs
      // numériques (et non des variables CSS dans des @keyframes), ce qui la rend fiable aussi sous Safari.
      const transition = doc.startViewTransition(commit);
      transition.ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: THEME_WIPE_MS, easing: "cubic-bezier(.2,.8,.2,1)", pseudoElement: "::view-transition-new(root)" },
        );
      }).catch(() => { /* transition annulée ou interrompue : le thème est déjà appliqué */ });
      return;
    }

    // Navigateurs sans View Transitions : un vrai élément recouvre la page avec l'ancien thème, puis se rétracte vers le bouton.
    const cover = document.createElement("div");
    const diameter = Math.ceil(radius * 2);
    Object.assign(cover.style, {
      position: "fixed", left: `${x - radius}px`, top: `${y - radius}px`, width: `${diameter}px`, height: `${diameter}px`,
      borderRadius: "50%", background: theme === "dark" ? "#111318" : "#F3F4F6", zIndex: "2147483000", pointerEvents: "none",
      transform: "scale(1)", transformOrigin: "50% 50%", willChange: "transform",
    });
    document.body.appendChild(cover);
    commit();
    const animation = cover.animate([{ transform: "scale(1)" }, { transform: "scale(0)" }], { duration: THEME_WIPE_MS, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
    animation.onfinish = () => cover.remove();
    animation.oncancel = () => cover.remove();
    window.setTimeout(() => cover.remove(), THEME_WIPE_MS + 400);
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
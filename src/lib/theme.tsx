import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type Theme = "light" | "dark";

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
    const next = theme === "dark" ? "light" : "dark";
    const apply = () => {
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.dataset["theme"] = next;
      document.querySelector<HTMLMetaElement>("meta[name=theme-color]")?.setAttribute("content", next === "dark" ? "#111318" : "#F3F4F6");
      window.localStorage.setItem("archipoint-theme", next);
      setTheme(next);
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement as HTMLElement & { startViewTransition?: (callback: () => void) => { finished: Promise<void> } };
    if (!origin || reducedMotion) {
      apply();
      return;
    }
    const rect = origin.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) * 1.2;
    root.style.setProperty("--ap-theme-origin-x", `${x}px`);
    root.style.setProperty("--ap-theme-origin-y", `${y}px`);
    root.style.setProperty("--ap-theme-wipe-radius", `${radius}px`);
    if (root.startViewTransition) {
      root.startViewTransition(apply);
    } else {
      // Keep the previous theme as a temporary full-screen cover, then
      // retract it toward the toggle to reveal the newly applied theme.
      root.style.setProperty("--ap-theme-wipe-cover", theme === "dark" ? "#111318" : "#F3F4F6");
      root.dataset["themeWipe"] = "true";
      apply();
      window.setTimeout(() => {
        delete root.dataset["themeWipe"];
        root.style.removeProperty("--ap-theme-wipe-cover");
      }, 700);
    }
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
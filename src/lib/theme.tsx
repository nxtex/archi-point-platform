import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type Theme = "light" | "dark";

const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({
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

  const toggle = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    const apply = () => {
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.dataset["theme"] = next;
      document.querySelector<HTMLMetaElement>("meta[name=theme-color]")?.setAttribute("content", next === "dark" ? "#111318" : "#F3F4F6");
      window.localStorage.setItem("archipoint-theme", next);
      setTheme(next);
    };
    const root = document.documentElement as HTMLElement & { startViewTransition?: (callback: () => void) => { finished: Promise<void> } };
    if (root.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) root.startViewTransition(apply);
    else apply();
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
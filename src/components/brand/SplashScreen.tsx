import { useEffect, useState } from "react";

import mark from "@/assets/archipoint-mark.png";

const SEEN_KEY = "archipoint.splash.seen";

/**
 * Écran de lancement façon application native : le monogramme apparaît,
 * la marque se dessine, puis l'écran s'efface sur l'interface.
 * Affiché une fois par session (à chaque ouverture de l'app installée).
 */
export function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let seen = true;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen) return;
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* stockage indisponible */
    }
    setVisible(true);
    const out = window.setTimeout(() => setLeaving(true), 2200);
    const done = window.setTimeout(() => setVisible(false), 3000);
    return () => {
      window.clearTimeout(out);
      window.clearTimeout(done);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-background transition-[opacity,transform] duration-[600ms] ease-out ${
        leaving ? "pointer-events-none scale-[1.04] opacity-0" : "opacity-100"
      }`}
    >
      <div className="rule-grid absolute inset-0 opacity-40" />
      <div className="relative flex flex-col items-center">
        <img
          src={mark}
          alt=""
          width={88}
          height={88}
          className="size-20 animate-[splash-mark_900ms_cubic-bezier(0.22,1,0.36,1)_both] object-contain"
        />
        <p className="text-display mt-6 animate-[splash-rise_700ms_260ms_cubic-bezier(0.22,1,0.36,1)_both] text-2xl tracking-[0.08em]">
          ARCHIPOINT
        </p>
        <p className="mt-2 animate-[splash-rise_700ms_420ms_cubic-bezier(0.22,1,0.36,1)_both] font-mono text-[0.62rem] uppercase tracking-[0.16em] text-muted-foreground">
          Architectural Intelligence
        </p>
        <span className="mt-8 block h-[2px] w-28 overflow-hidden rounded-full bg-border">
          <span className="block h-full w-full origin-left animate-[splash-bar_1200ms_ease-out_both] bg-primary" />
        </span>
      </div>
    </div>
  );
}

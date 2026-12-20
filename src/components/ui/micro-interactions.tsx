import { useEffect, useRef, useState, type ReactNode } from "react";

export function NumberOdometer({ value }: { value: string | number }) {
  const numeric = typeof value === "number" && Number.isFinite(value);
  const [shown, setShown] = useState(numeric ? 0 : value);
  const current = useRef(typeof shown === "number" ? shown : 0);
  useEffect(() => {
    if (!numeric) { setShown(value); return; }
    const target = value as number;
    const from = current.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const duration = 720;
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      const next = from + (target - from) * eased;
      current.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else { current.current = target; setShown(target); }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [numeric, value]);
  const formatted = typeof shown === "number"
    ? new Intl.NumberFormat("fr-FR", { maximumFractionDigits: Number.isInteger(value as number) ? 0 : 1 }).format(shown)
    : shown;
  return <span className="ap-odometer" aria-label={String(value)}>{formatted}</span>;
}
export function DecodeText({ children }: { children: string }) { return <span className="ap-decode-text">{children}</span>; }
export function DeleteCollapse({ children, deleting }: { children: ReactNode; deleting: boolean }) {
  return <div className={deleting ? "ap-delete-collapse" : undefined} aria-hidden={deleting || undefined}>{children}</div>;
}

import { useEffect, useState, type ReactNode } from "react";

export function NumberOdometer({ value }: { value: string | number }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (typeof value !== "number" || !Number.isFinite(value) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 520);
      setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="ap-odometer" aria-label={String(value)}>{shown}</span>;
}
export function DecodeText({ children }: { children: string }) { return <span className="ap-decode-text">{children}</span>; }
export function DeleteCollapse({ children, deleting }: { children: ReactNode; deleting: boolean }) {
  return <div className={deleting ? "ap-delete-collapse" : undefined} aria-hidden={deleting || undefined}>{children}</div>;
}

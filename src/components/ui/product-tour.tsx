"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";

export type TourPlacement = "top" | "bottom" | "left" | "right" | "auto" | "center";
export type TourStep = { target?: string; path?: string; chapter?: string; title: string; content: React.ReactNode; placement?: TourPlacement; padding?: number };
export type TourProps = {
  steps: TourStep[]; open: boolean; onOpenChange?: (open: boolean) => void;
  index?: number; onIndexChange?: (index: number) => void; onFinish?: () => void; onSkip?: () => void;
  showProgress?: boolean; clickToNext?: boolean; dark?: boolean; className?: string;
};

type Rect = { top: number; left: number; width: number; height: number };
const SPRING = { type: "spring" as const, stiffness: 320, damping: 32, mass: 0.7 };

function findVisible(selector?: string) {
  if (!selector) return null;
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find((el) => {
    const r = el.getBoundingClientRect();
    return window.getComputedStyle(el).visibility !== "hidden" && r.width > 0 && r.height > 0;
  }) ?? null;
}

export function Tour({ steps, open, onOpenChange, index: controlledIndex, onIndexChange, onFinish, onSkip, showProgress = true, clickToNext = false, dark, className }: TourProps) {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = React.useState(false);
  const [localIndex, setLocalIndex] = React.useState(0);
  const [rect, setRect] = React.useState<Rect | null>(null);
  const [viewport, setViewport] = React.useState({ w: 1024, h: 768 });
  const [card, setCard] = React.useState({ w: 340, h: 240 });
  const [direction, setDirection] = React.useState(1);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const primaryRef = React.useRef<HTMLButtonElement>(null);
  const index = controlledIndex ?? localIndex;
  const step = steps[index];
  const first = index === 0;
  const last = index === steps.length - 1;
  const mobile = viewport.w < 768;
  // Sur mobile, la feuille se place à l'opposé de l'élément montré.
  const atTop = mobile && !!rect && rect.top + rect.height / 2 > viewport.h * 0.55;
  const chapters = Array.from(new Set(steps.flatMap((s) => (s.chapter ? [s.chapter] : []))));

  React.useEffect(() => { setMounted(true); setViewport({ w: window.innerWidth, h: window.innerHeight }); }, []);
  const setIndex = React.useCallback((i: number) => { setDirection(i >= index ? 1 : -1); onIndexChange?.(i); setLocalIndex(i); }, [index, onIndexChange]);
  const close = React.useCallback((finish = false) => {
    if (finish) onFinish?.(); else onSkip?.();
    onOpenChange?.(false); setLocalIndex(0);
  }, [onFinish, onSkip, onOpenChange]);
  const next = React.useCallback(() => (last ? close(true) : setIndex(index + 1)), [last, close, setIndex, index]);
  const back = React.useCallback(() => { if (!first) setIndex(index - 1); }, [first, setIndex, index]);

  React.useEffect(() => {
    if (!open) return;
    setRect(null);
    let scrolled = false;
    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = findVisible(step?.target);
      if (!el) { setRect(null); return; }
      if (!scrolled) {
        scrolled = true;
        const small = window.innerWidth < 768;
        if (small) el.style.scrollMarginTop = "88px";
        el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: small ? "start" : "center" });
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const timers = Array.from({ length: 11 }, (_, i) => window.setTimeout(measure, 60 + i * 150));
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { timers.forEach((t) => window.clearTimeout(t)); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [open, step, reduce]);

  React.useLayoutEffect(() => {
    if (cardRef.current) setCard({ w: cardRef.current.offsetWidth, h: cardRef.current.offsetHeight });
  }, [open, index, rect, mounted]);
  React.useEffect(() => {
    if (open && mounted) primaryRef.current?.focus({ preventScroll: true });
  }, [open, mounted, index, mobile, atTop]);
  React.useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(false); }
      else if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, close, next, back]);

  if (!mounted || !open || !step) return null;

  const isDark = dark ?? document.documentElement.classList.contains("dark");
  const pad = step.padding ?? 8;
  let left = viewport.w / 2 - card.w / 2;
  let top = viewport.h / 2 - card.h / 2;
  if (rect && step.placement !== "center") {
    const gap = pad + 14;
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const spots = {
      bottom: { left: cx - card.w / 2, top: rect.top + rect.height + gap, fits: rect.top + rect.height + gap + card.h <= viewport.h },
      top: { left: cx - card.w / 2, top: rect.top - gap - card.h, fits: rect.top - gap - card.h >= 0 },
      right: { left: rect.left + rect.width + gap, top: cy - card.h / 2, fits: rect.left + rect.width + gap + card.w <= viewport.w },
      left: { left: rect.left - gap - card.w, top: cy - card.h / 2, fits: rect.left - gap - card.w >= 0 },
    };
    const wanted = step.placement && step.placement !== "auto" ? spots[step.placement] : undefined;
    const chosen = wanted?.fits ? wanted : [spots.bottom, spots.top, spots.right, spots.left].find((s) => s.fits) ?? spots.bottom;
    left = chosen.left; top = chosen.top;
  }
  left = Math.min(Math.max(12, left), Math.max(12, viewport.w - card.w - 12));
  top = Math.min(Math.max(12, top), Math.max(12, viewport.h - card.h - 12));
  const spot = rect ? { top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 } : null;
  const ink = isDark ? "rgba(4,4,6,.66)" : "rgba(17,17,20,.52)";

  return createPortal(
    <motion.div className="pointer-events-auto fixed inset-0 z-[100]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.2 }} role="dialog" aria-modal="true" aria-label={step.title}>
      {clickToNext && <button type="button" aria-label="Étape suivante" className="absolute inset-0" onClick={next} />}
      {spot ? (
        <motion.div className="pointer-events-none absolute rounded-xl" initial={false} animate={spot} transition={reduce ? { duration: 0 } : SPRING} style={{ boxShadow: `0 0 0 9999px ${ink}`, outline: "2px solid var(--primary)", outlineOffset: 2 }}>
          {!reduce && <motion.span key={index} className="absolute inset-0 rounded-xl border-2 border-primary" initial={{ opacity: 0.9, scale: 1 }} animate={{ opacity: 0, scale: 1.18 }} transition={{ duration: 1.1, repeat: 2 }} />}
        </motion.div>
      ) : <div className="pointer-events-none absolute inset-0" style={{ background: ink }} />}
      <motion.div
        key={mobile ? (atTop ? "top" : "bottom") : "desktop"}
        ref={cardRef}
        className={`absolute max-h-[70dvh] overflow-y-auto overflow-x-hidden border border-border bg-card p-4 text-card-foreground shadow-2xl ${mobile ? `inset-x-2 rounded-3xl ${atTop ? "top-[calc(8px+env(safe-area-inset-top))]" : "bottom-[calc(8px+env(safe-area-inset-bottom))]"}` : "w-[340px] rounded-2xl"}`}
        initial={reduce ? false : mobile ? { y: atTop ? "-110%" : "110%" } : { opacity: 0, scale: 0.96, left, top }}
        animate={mobile ? { y: 0 } : { opacity: 1, scale: 1, left, top }}
        transition={reduce ? { duration: 0 } : SPRING}
      >
        {chapters.length > 1 && (
          <nav aria-label="Chapitres de la visite" className="mb-3 flex gap-1 overflow-x-auto">
            {chapters.map((chapter) => (
              <button key={chapter} type="button" aria-current={chapter === step.chapter ? "step" : undefined} onClick={() => setIndex(steps.findIndex((s) => s.chapter === chapter))} className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium ${chapter === step.chapter ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}>{chapter}</button>
            ))}
          </nav>
        )}
        <motion.div
          key={index}
          initial={reduce ? false : { opacity: 0, x: direction * 48 }}
          animate={{ opacity: 1, x: 0 }}
          transition={reduce ? { duration: 0 } : SPRING}
          {...(mobile ? { drag: "x" as const, dragConstraints: { left: 0, right: 0 }, dragElastic: 0.35, onDragEnd: (_: unknown, info: { offset: { x: number } }) => { if (info.offset.x < -60 && !last) next(); else if (info.offset.x > 60) back(); } } : {})}
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-semibold md:text-sm">{step.title}</h3>
            <button type="button" onClick={() => close(false)} className="min-h-9 min-w-9 rounded-md text-muted-foreground hover:bg-secondary" aria-label="Fermer la visite">×</button>
          </div>
          <div className="mt-1.5 text-sm leading-relaxed text-muted-foreground md:text-[13px]" aria-live="polite">{step.content}</div>
        </motion.div>
        {showProgress && (
          <div className="mt-4 flex items-center gap-2">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
            </div>
            <span className="text-[11px] tabular-nums text-muted-foreground">{index + 1} / {steps.length}</span>
          </div>
        )}
        <div className="mt-3 flex justify-end gap-2">
          {!first && <button type="button" onClick={back} className="min-h-11 rounded-lg px-4 text-xs text-muted-foreground hover:bg-secondary">Retour</button>}
          <motion.button ref={primaryRef} type="button" onClick={next} data-tour-primary whileTap={reduce ? {} : { scale: 0.95 }} className="min-h-11 rounded-lg bg-primary px-5 text-xs font-medium text-primary-foreground max-md:flex-1">{last ? "Terminer" : "Suivant"}</motion.button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

export function useTour(storageKey?: string) {
  const [open, setOpen] = React.useState(false);
  const [index, setIndex] = React.useState(0);
  const start = React.useCallback(() => { setIndex(0); setOpen(true); }, []);
  const seen = React.useCallback(() => {
    if (!storageKey) return false;
    try { return localStorage.getItem(storageKey) === "1"; } catch { return false; }
  }, [storageKey]);
  const markSeen = React.useCallback(() => {
    if (!storageKey) return;
    try { localStorage.setItem(storageKey, "1"); } catch {}
  }, [storageKey]);
  return { open, setOpen, index, setIndex, start, seen, markSeen };
}

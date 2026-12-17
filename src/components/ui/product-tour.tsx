"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";

export type TourPlacement = "top" | "bottom" | "left" | "right" | "auto" | "center";
export type TourStep = { target?: string; path?: string; chapter?: string; title: string; content: React.ReactNode; placement?: TourPlacement; padding?: number };
export type TourProps = {
  steps: TourStep[]; open: boolean; onOpenChange?: (open: boolean) => void;
  index?: number; onIndexChange?: (index: number) => void; onFinish?: () => void; onSkip?: () => void;
  showProgress?: boolean; clickToNext?: boolean; dark?: boolean; className?: string;
};

type Rect = { top: number; left: number; width: number; height: number };
type Side = "top" | "bottom" | "left" | "right";
const SPRING = { type: "spring" as const, stiffness: 320, damping: 32, mass: 0.7 };

function findVisible(selector?: string) {
  if (!selector) return null;
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find((el) => {
    const r = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && r.width > 0 && r.height > 0;
  }) ?? null;
}

export function Tour({ steps, open, onOpenChange, index: controlledIndex, onIndexChange, onFinish, onSkip, showProgress = true, clickToNext = false, dark, className }: TourProps) {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = React.useState(false);
  const [localIndex, setLocalIndex] = React.useState(0);
  const [rect, setRect] = React.useState<Rect | null>(null);
  const [viewport, setViewport] = React.useState({ w: 1024, h: 768 });
  const [card, setCard] = React.useState({ w: 340, h: 220 });
  const cardRef = React.useRef<HTMLDivElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const primaryRef = React.useRef<HTMLButtonElement>(null);
  const index = controlledIndex ?? localIndex;
  const step = steps[index];
  const first = index === 0;
  const last = index === steps.length - 1;
  const chapters = Array.from(new Set(steps.flatMap((s) => (s.chapter ? [s.chapter] : []))));

  React.useEffect(() => setMounted(true), []);
  const setIndex = React.useCallback((i: number) => { onIndexChange?.(i); setLocalIndex(i); }, [onIndexChange]);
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
        el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center", inline: "center" });
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    // La page cible peut se charger après la navigation : on mesure plusieurs fois.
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
  }, [open, mounted, index]);

  React.useEffect(() => {
    if (!open) return;
    // Entrée n'est pas interceptée : elle active le bouton qui a le focus.
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(false); }
      else if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, close, next, back]);

  if (!mounted || !open || !step) return null;

  const isDark = dark ?? !!rootRef.current?.closest(".dark");
  const pad = step.padding ?? 8;
  const gap = 14;
  let placement: TourPlacement = rect ? step.placement ?? "auto" : "center";
  if (rect && placement !== "center") {
    const space = {
      top: rect.top - gap - pad,
      bottom: viewport.h - (rect.top + rect.height) - gap - pad,
      left: rect.left - gap - pad,
      right: viewport.w - (rect.left + rect.width) - gap - pad,
    };
    const fits = (side: Side) => space[side] >= (side === "top" || side === "bottom" ? card.h : card.w);
    if (placement === "auto" || !fits(placement)) {
      const sides: Side[] = ["bottom", "top", "right", "left"];
      placement = sides.find(fits) ?? "bottom";
    }
  }
  let left = viewport.w / 2 - card.w / 2;
  let top = viewport.h / 2 - card.h / 2;
  if (rect) {
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    if (placement === "bottom") { left = cx - card.w / 2; top = rect.top + rect.height + gap + pad; }
    if (placement === "top") { left = cx - card.w / 2; top = rect.top - gap - pad - card.h; }
    if (placement === "right") { left = rect.left + rect.width + gap + pad; top = cy - card.h / 2; }
    if (placement === "left") { left = rect.left - gap - pad - card.w; top = cy - card.h / 2; }
  }
  left = Math.min(Math.max(12, left), Math.max(12, viewport.w - card.w - 12));
  top = Math.min(Math.max(12, top), Math.max(12, viewport.h - card.h - 12));
  const spot = rect ? { top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 } : null;
  const ink = isDark ? "rgba(4,4,6,.66)" : "rgba(17,17,20,.52)";

  return createPortal(
    <div ref={rootRef} className={`${isDark ? "dark" : ""} ${className ?? ""}`}>
      <AnimatePresence>
        <motion.div className="pointer-events-auto fixed inset-0 z-[100]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.2 }} role="dialog" aria-modal="true" aria-label={step.title}>
          {clickToNext && <button type="button" aria-label="Étape suivante" className="absolute inset-0 cursor-default" onClick={next} />}
          {spot ? (
            <motion.div className="pointer-events-none absolute rounded-xl" initial={false} animate={spot} transition={reduce ? { duration: 0 } : SPRING} style={{ boxShadow: `0 0 0 9999px ${ink}`, outline: "2px solid var(--primary)", outlineOffset: 2 }} />
          ) : <div className="pointer-events-none absolute inset-0" style={{ background: ink }} />}
          <motion.div ref={cardRef} className="absolute max-h-[calc(100dvh-24px)] w-[340px] overflow-y-auto rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl max-md:w-[calc(100vw-24px)]" initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1, left, top }} transition={reduce ? { duration: 0 } : SPRING} style={{ left, top }} onClick={(e) => e.stopPropagation()}>
            {chapters.length > 1 && (
              <nav aria-label="Chapitres de la visite" className="mb-3 flex flex-wrap gap-1">
                {chapters.map((chapter) => (
                  <button key={chapter} type="button" aria-current={chapter === step.chapter ? "step" : undefined} onClick={() => setIndex(steps.findIndex((s) => s.chapter === chapter))} className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${chapter === step.chapter ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}>{chapter}</button>
                ))}
              </nav>
            )}
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-semibold">{step.title}</h3>
              <button type="button" onClick={() => close(false)} className="rounded-md px-2 py-0.5 text-muted-foreground hover:bg-secondary" aria-label="Fermer la visite">×</button>
            </div>
            <div className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">{step.content}</div>
            {showProgress && (
              <div className="mt-4 flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
                </div>
                <span className="text-[11px] tabular-nums text-muted-foreground">{index + 1} / {steps.length}</span>
              </div>
            )}
            <div className="mt-3 flex justify-end gap-1.5">
              {!first && <button type="button" onClick={back} className="min-h-10 rounded-lg px-3 py-2 text-xs text-muted-foreground hover:bg-secondary">Retour</button>}
              <button ref={primaryRef} type="button" onClick={next} data-tour-primary className="min-h-10 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:opacity-90">{last ? "Terminer" : "Suivant"}</button>
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </div>,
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

"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";

export type TourPlacement = "top" | "bottom" | "left" | "right" | "auto" | "center";
export type TourStep = { target?: string; path?: string; title: string; content: React.ReactNode; placement?: TourPlacement; padding?: number };
export type TourProps = {
  steps: TourStep[]; open: boolean; onOpenChange?: (open: boolean) => void;
  index?: number; onIndexChange?: (index: number) => void; onFinish?: () => void; onSkip?: () => void;
  showProgress?: boolean; clickToNext?: boolean; dark?: boolean; className?: string;
};

type Rect = { top: number; left: number; width: number; height: number };
const SPRING = { type: "spring" as const, stiffness: 320, damping: 32, mass: 0.7 };

export function Tour({ steps, open, onOpenChange, index: controlledIndex, onIndexChange, onFinish, onSkip, showProgress = true, clickToNext = false, dark, className }: TourProps) {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = React.useState(false);
  const [localIndex, setLocalIndex] = React.useState(0);
  const [rect, setRect] = React.useState<Rect | null>(null);
  const [viewport, setViewport] = React.useState({ w: 1024, h: 768 });
  const [card, setCard] = React.useState({ w: 320, h: 180 });
  const cardRef = React.useRef<HTMLDivElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const index = controlledIndex ?? localIndex;
  const step = steps[index];
  const first = index === 0;
  const last = index === steps.length - 1;

  React.useEffect(() => setMounted(true), []);
  const setIndex = React.useCallback((i: number) => { onIndexChange?.(i); setLocalIndex(i); }, [onIndexChange]);
  const close = React.useCallback((finish = false) => {
    if (finish) onFinish?.(); else onSkip?.();
    onOpenChange?.(false); setLocalIndex(0);
  }, [onFinish, onSkip, onOpenChange]);

  const next = React.useCallback(() => last ? close(true) : setIndex(index + 1), [last, close, setIndex, index]);
  const back = React.useCallback(() => !first && setIndex(index - 1), [first, setIndex, index]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const candidates = step?.target ? Array.from(document.querySelectorAll(step.target)) as HTMLElement[] : [];
      const el = candidates.find((candidate) => {
        const r = candidate.getBoundingClientRect();
        const style = window.getComputedStyle(candidate);
        return style.display !== "none" && style.visibility !== "hidden" && r.width > 0 && r.height > 0;
      }) ?? null;
      if (!el) { setRect(null); return; }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const timers: number[] = [];
    const focusTarget = () => {
      const candidates = step?.target ? Array.from(document.querySelectorAll(step.target)) as HTMLElement[] : [];
      const el = candidates.find((candidate) => {
        const r = candidate.getBoundingClientRect();
        const style = window.getComputedStyle(candidate);
        return style.display !== "none" && style.visibility !== "hidden" && r.width > 0 && r.height > 0;
      }) ?? null;
      if (el) {
        el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center", inline: "center" });
        measure();
        return true;
      }
      measure();
      return false;
    };
    timers.push(window.setTimeout(focusTarget, 60));
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      timers.push(window.setTimeout(focusTarget, attempt * 150));
    }
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { cancelled = true; timers.forEach((timer) => window.clearTimeout(timer)); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [open, step, reduce, index]);

  React.useLayoutEffect(() => {
    if (cardRef.current) { const r = cardRef.current.getBoundingClientRect(); setCard({ w: r.width, h: r.height }); }
  }, [open, index, rect]);

  React.useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(false); }
      else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, close, next, back]);

  if (!mounted || !open || !step) return null;

  const isDark = dark ?? !!rootRef.current?.closest(".dark");
  const pad = step.padding ?? 8;
  const gap = 14;
  let placement = step.placement ?? "auto";
  if (!rect) placement = "center";
  if (rect) {
    const space = {
      top: rect.top - gap - pad,
      bottom: viewport.h - (rect.top + rect.height) - gap - pad,
      left: rect.left - gap - pad,
      right: viewport.w - (rect.left + rect.width) - gap - pad,
    };
    const preferred = placement === "auto" ? null : placement;
    const fits = (side: "top" | "bottom" | "left" | "right") =>
      side === "top" || side === "bottom" ? space[side] >= card.h : space[side] >= card.w;
    if (preferred && preferred !== "center" && !fits(preferred)) {
      const alternatives: Array<"top" | "bottom" | "left" | "right"> =
        preferred === "bottom" ? ["top", "right", "left"]
        : preferred === "top" ? ["bottom", "right", "left"]
        : preferred === "right" ? ["left", "bottom", "top"]
        : ["right", "bottom", "top"];
      placement = alternatives.find(fits) ?? preferred;
    } else if (!preferred || preferred === "auto") {
      const alternatives: Array<"top" | "bottom" | "right" | "left"> =
        viewport.w < 640 ? ["bottom", "top", "right", "left"] : ["bottom", "top", "right", "left"];
      placement = alternatives.find(fits) ?? "bottom";
    }
  }
  let left = viewport.w / 2 - card.w / 2;
  let top = viewport.h / 2 - card.h / 2;
  if (rect) {
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    if (placement === "bottom") { left = cx - card.w / 2; top = rect.bottom + gap + pad; }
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
        <motion.div className="fixed inset-0 z-[100]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : .2 }} role="dialog" aria-modal="true" aria-label={step.title}>
          {clickToNext && <button aria-label="Next tour step" className="absolute inset-0 cursor-default" onClick={next} />}
          {spot ? (
            <motion.div className="pointer-events-none absolute rounded-xl" initial={false} animate={spot} transition={reduce ? { duration: 0 } : SPRING} style={{ boxShadow: `0 0 0 9999px ${ink}`, outline: "1px solid rgba(255,255,255,.2)", outlineOffset: 2 }} />
          ) : <div className="pointer-events-none absolute inset-0" style={{ background: ink }} />}
          <motion.div ref={cardRef} className="absolute w-[320px] max-w-[calc(100vw-24px)] max-md:w-[calc(100vw-24px)] rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900" initial={reduce ? false : { opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1, left, top }} transition={reduce ? { duration: 0 } : SPRING} style={{ left, top }} onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">{step.title}</h3>
              <button type="button" onClick={() => close(false)} className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Close tour">×</button>
            </div>
            <div className="mt-1.5 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">{step.content}</div>
            <div className="mt-4 flex items-center justify-between">
              {showProgress ? <div className="flex gap-1.5">{steps.map((_, i) => <span key={i} className={`h-1.5 rounded-full ${i === index ? "w-4 bg-zinc-900 dark:bg-zinc-100" : "w-1.5 bg-zinc-200 dark:bg-zinc-700"}`} />)}</div> : <span className="text-[11px] text-zinc-400">{index + 1} / {steps.length}</span>}
              <div className="flex gap-1.5">
                {!first && <button type="button" onClick={back} className="min-h-10 rounded-lg px-3 py-2 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">Back</button>}
                <button type="button" onClick={next} data-tour-primary className="min-h-10 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900">{last ? "Done" : "Next"} {!last && "→"}</button>
              </div>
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

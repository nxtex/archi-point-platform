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
const SPRING = { type: "spring" as const, stiffness: 260, damping: 24, mass: 0.8 };
const NO_SCROLLBAR = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const SLIDE = {
  enter: (d: number) => ({ opacity: 0, x: d * 70, scale: 0.94, filter: "blur(8px)" }),
  center: { opacity: 1, x: 0, scale: 1, filter: "blur(0px)" },
  exit: (d: number) => ({ opacity: 0, x: d * -70, scale: 0.94, filter: "blur(8px)" }),
};

function findVisible(selector?: string) {
  if (!selector) return null;
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find((el) => {
    const r = el.getBoundingClientRect();
    return window.getComputedStyle(el).visibility !== "hidden" && r.width > 0 && r.height > 0;
  }) ?? null;
}

// Orbe animé pour les étapes sans cible (accueil et fin).
function Orb({ still }: { still: boolean }) {
  return (
    <div aria-hidden className="relative mx-auto mb-4 mt-2 size-20">
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="absolute inset-0 rounded-full border border-primary" style={{ opacity: 0.3 }} {...(still ? {} : { animate: { scale: [0.6, 1.25], opacity: [0.8, 0] }, transition: { duration: 2.4, delay: i * 0.8, repeat: Infinity, ease: "easeOut" } })} />
      ))}
      <motion.span className="absolute inset-5 rounded-full bg-primary shadow-[0_0_32px_var(--primary)]" {...(still ? {} : { animate: { scale: [1, 1.18, 1] }, transition: { duration: 2.4, repeat: Infinity } })} />
    </div>
  );
}

export function Tour({ steps, open, onOpenChange, index: controlledIndex, onIndexChange, onFinish, onSkip, showProgress = true, clickToNext = false, dark }: TourProps) {
  const reduce = !!useReducedMotion();
  const [mounted, setMounted] = React.useState(false);
  const [localIndex, setLocalIndex] = React.useState(0);
  const [rect, setRect] = React.useState<Rect | null>(null);
  const [viewport, setViewport] = React.useState({ w: 1024, h: 768 });
  const [card, setCard] = React.useState({ w: 340, h: 240 });
  const [direction, setDirection] = React.useState(1);
  const [cardEl, setCardEl] = React.useState<HTMLDivElement | null>(null);
  const primaryRef = React.useRef<HTMLButtonElement>(null);
  const index = controlledIndex ?? localIndex;
  const step = steps[index];
  const first = index === 0;
  const last = index === steps.length - 1;
  const mobile = viewport.w < 768;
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

  React.useEffect(() => {
    if (!cardEl) return;
    const observer = new ResizeObserver(() => setCard({ w: cardEl.offsetWidth, h: cardEl.offsetHeight }));
    observer.observe(cardEl);
    return () => observer.disconnect();
  }, [cardEl]);
  React.useEffect(() => {
    if (open && cardEl) primaryRef.current?.focus({ preventScroll: true });
  }, [open, index, cardEl]);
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
  const ink = isDark ? "rgba(4,4,6,.68)" : "rgba(17,17,20,.54)";

  return createPortal(
    <motion.div className="pointer-events-auto fixed inset-0 z-[100] overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.3 }} role="dialog" aria-modal="true" aria-label={step.title}>
      {clickToNext && <button type="button" aria-label="Étape suivante" className="absolute inset-0" onClick={next} />}
      {spot ? (
        <motion.div className="pointer-events-none absolute rounded-2xl" initial={reduce ? false : { top: 0, left: 0, width: viewport.w, height: viewport.h }} animate={spot} transition={reduce ? { duration: 0 } : SPRING} style={{ boxShadow: `0 0 0 9999px ${ink}`, outline: "2px solid var(--primary)", outlineOffset: 3 }}>
          {!reduce && [0, 1].map((i) => <motion.span key={`${index}-${i}`} className="absolute inset-0 rounded-2xl shadow-[0_0_24px_var(--primary)]" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.9, 0], scale: [1, 1.12 + i * 0.08] }} transition={{ duration: 1.8, delay: i * 0.6, repeat: Infinity }} />)}
        </motion.div>
      ) : <div className="pointer-events-none absolute inset-0 backdrop-blur-sm" style={{ background: ink }} />}
      <motion.div
        key={mobile ? (atTop ? "top" : "bottom") : "desktop"}
        ref={setCardEl}
        className={`absolute max-h-[75dvh] overflow-y-auto overflow-x-hidden border border-border bg-card p-4 text-card-foreground shadow-2xl ${NO_SCROLLBAR} ${mobile ? `inset-x-2 rounded-3xl ${atTop ? "top-[calc(8px+env(safe-area-inset-top))]" : "bottom-[calc(8px+env(safe-area-inset-bottom))]"}` : "w-[340px] rounded-2xl"}`}
        style={{ transformPerspective: 900 }}
        initial={reduce ? false : mobile ? { y: atTop ? "-120%" : "120%", scale: 0.85, rotateX: atTop ? -25 : 25 } : { opacity: 0, scale: 0.85, rotateX: 18, left, top }}
        animate={mobile ? { y: 0, scale: 1, rotateX: 0 } : { opacity: 1, scale: 1, rotateX: 0, left, top }}
        transition={reduce ? { duration: 0 } : SPRING}
      >
        {chapters.length > 1 && (
          <nav aria-label="Chapitres de la visite" className="mb-3 flex flex-wrap gap-1">
            {chapters.map((chapter) => (
              <button key={chapter} type="button" aria-current={chapter === step.chapter ? "step" : undefined} onClick={() => setIndex(steps.findIndex((s) => s.chapter === chapter))} className={`relative rounded-full px-2.5 py-1.5 text-[11px] font-medium ${chapter === step.chapter ? "text-primary-foreground" : "text-muted-foreground"}`}>
                {chapter === step.chapter && <motion.span layoutId="tour-chapter" className="absolute inset-0 rounded-full bg-primary" transition={reduce ? { duration: 0 } : SPRING} />}
                <span className="relative">{chapter}</span>
              </button>
            ))}
          </nav>
        )}
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={index}
            custom={direction}
            variants={SLIDE}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: reduce ? 0 : 0.22 }}
            {...(mobile ? { drag: "x" as const, dragConstraints: { left: 0, right: 0 }, dragElastic: 0.5, onDragEnd: (_: unknown, info: { offset: { x: number } }) => { if (info.offset.x < -60 && !last) next(); else if (info.offset.x > 60) back(); } } : {})}
          >
            {!step.target && <Orb still={reduce} />}
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-semibold md:text-sm">{step.title}</h3>
              <button type="button" onClick={() => close(false)} className="min-h-9 min-w-9 rounded-md text-muted-foreground hover:bg-secondary" aria-label="Fermer la visite">×</button>
            </div>
            <motion.div className="mt-1.5 text-sm leading-relaxed text-muted-foreground md:text-[13px]" aria-live="polite" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.14 }}>{step.content}</motion.div>
          </motion.div>
        </AnimatePresence>
        {showProgress && (
          <div className="mt-4 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
              <motion.div className="h-full rounded-full bg-primary shadow-[0_0_10px_var(--primary)]" initial={false} animate={{ width: `${((index + 1) / steps.length) * 100}%` }} transition={reduce ? { duration: 0 } : SPRING} />
            </div>
            <span className="text-[11px] tabular-nums text-muted-foreground">{index + 1} / {steps.length}</span>
          </div>
        )}
        <div className="mt-3 flex justify-end gap-2">
          {!first && <button type="button" onClick={back} className="min-h-11 rounded-lg px-4 text-xs text-muted-foreground hover:bg-secondary">Retour</button>}
          <motion.button ref={primaryRef} type="button" onClick={next} data-tour-primary {...(reduce ? {} : { whileHover: { scale: 1.04 }, whileTap: { scale: 0.92 } })} className="min-h-11 rounded-lg bg-primary px-5 text-xs font-medium text-primary-foreground max-md:flex-1">{last ? "Terminer" : "Suivant"}</motion.button>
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

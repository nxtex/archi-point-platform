import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CircleHelp,
  Command,
  Compass,
  Gauge,
  HardHat,
  HelpCircle,
  Keyboard,
  MousePointer2,
  Search,
  Sparkles,
  Target,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type GuideStep = {
  target?: string;
  eyebrow: string;
  title: string;
  description: string;
  action?: string;
  hint?: string;
  icon: typeof Sparkles;
  interactive?: boolean;
};

const STEPS: GuideStep[] = [
  {
    eyebrow: "Bienvenue",
    title: "Bienvenue dans ArchiPoint.",
    description:
      "On ne va pas vous faire défiler 15 bulles inutiles. Ce guide vous fait découvrir l'essentiel directement dans l'interface, avec une vraie action à chaque fois.",
    hint: "Objectif : comprendre l'espace de travail en moins de 2 minutes.",
    icon: Sparkles,
  },
  {
    target: "[data-guide='sidebar-dashboard']",
    eyebrow: "01 · Pilotage",
    title: "Votre cockpit commence ici.",
    description:
      "Le Dashboard rassemble les indicateurs et informations utiles pour savoir immédiatement ce qui mérite votre attention.",
    action: "Cliquez sur Dashboard",
    hint: "Touchez la zone mise en évidence pour continuer.",
    icon: Gauge,
    interactive: true,
  },
  {
    target: "[data-guide='sidebar-presences']",
    eyebrow: "02 · Présences",
    title: "Le pointage, sans prise de tête.",
    description:
      "ArchiPoint gère le pointage selon le lieu de travail, la géolocalisation et les règles de présence configurées.",
    action: "Ouvrez Présences",
    hint: "C'est ici que commence le parcours arrivée → journée → départ.",
    icon: Target,
    interactive: true,
  },
  {
    target: "[data-guide='sidebar-chantiers']",
    eyebrow: "03 · Terrain",
    title: "Le terrain devient visible.",
    description:
      "Les chantiers permettent de retrouver les informations opérationnelles et de garder le contexte terrain au même endroit.",
    action: "Découvrez Chantiers",
    hint: "Un clic suffit : le guide vous suit.",
    icon: HardHat,
    interactive: true,
  },
  {
    target: "[data-guide='sidebar-projets']",
    eyebrow: "04 · Production",
    title: "Transformez les missions en projets.",
    description:
      "Les projets structurent le pilotage : avancement, informations clés et coordination des équipes.",
    action: "Ouvrez Projets",
    icon: Compass,
    interactive: true,
  },
  {
    target: "[data-guide='sidebar-taches']",
    eyebrow: "05 · Exécution",
    title: "Les tâches font avancer le travail.",
    description:
      "Une tâche permet de transformer un objectif en action concrète, avec suivi et responsabilité.",
    action: "Ouvrez Tâches",
    hint: "Projet → tâches → exécution : le fil conducteur d'ArchiPoint.",
    icon: Check,
    interactive: true,
  },
  {
    target: "[data-guide='sidebar-documents']",
    eyebrow: "06 · Centralisation",
    title: "Un seul endroit pour les documents.",
    description:
      "Retrouvez les documents liés à l'activité sans multiplier les chemins et les dossiers.",
    action: "Découvrez Documents",
    icon: Search,
    interactive: true,
  },
  {
    target: "[data-guide='search']",
    eyebrow: "07 · Recherche instantanée",
    title: "Vous cherchez quelque chose ? Tapez ⌘K.",
    description:
      "La recherche globale permet de naviguer rapidement dans les modules. Sur ordinateur, le raccourci ⌘K / Ctrl+K ouvre directement la palette.",
    action: "Essayez la recherche",
    hint: "Astuce : vous n'avez pas besoin de mémoriser toute la navigation.",
    icon: Command,
    interactive: true,
  },
  {
    target: "[data-guide='notifications']",
    eyebrow: "08 · Attention",
    title: "Les informations importantes viennent à vous.",
    description:
      "Les notifications regroupent les éléments qui demandent votre attention au lieu de vous obliger à tout vérifier manuellement.",
    action: "Ouvrez les notifications",
    icon: Bell,
    interactive: true,
  },
  {
    target: "[data-guide='profile']",
    eyebrow: "09 · Votre espace",
    title: "Votre profil, vos réglages.",
    description:
      "Le menu personnel donne accès à votre profil, aux paramètres et à la déconnexion.",
    action: "Ouvrez votre profil",
    hint: "C'est également un point d'accès rapide aux paramètres.",
    icon: CircleHelp,
    interactive: true,
  },
  {
    eyebrow: "10 · Maîtrise",
    title: "Vous connaissez maintenant le système.",
    description:
      "Dashboard pour piloter. Présences pour le quotidien. Chantiers, projets et tâches pour produire. Documents pour centraliser. Recherche et notifications pour aller vite.",
    hint: "Vous pourrez relancer ce guide à tout moment depuis « Guide & aide ».",
    icon: Zap,
  },
];

const STORAGE_PREFIX = "archipoint:guide-completed:";

function storageKey(uid: string | null | undefined) {
  return uid ? `${STORAGE_PREFIX}${uid}` : STORAGE_PREFIX;
}

export function InteractiveGuide({
  uid,
  forceOpen,
  onClose,
}: {
  uid?: string | null;
  forceOpen: boolean;
  onClose: () => void;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [intro, setIntro] = useState(true);
  const [actionDone, setActionDone] = useState(false);

  const step = STEPS[stepIndex];
  const progress = useMemo(() => ((stepIndex + 1) / STEPS.length) * 100, [stepIndex]);

  const close = useCallback(
    () => {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey(uid), "true");
      }
      onClose();
    },
    [onClose, uid],
  );

  useEffect(() => {
    if (!forceOpen) return;
    setStepIndex(0);
    setIntro(true);
    setActionDone(false);
  }, [forceOpen, uid]);

  useEffect(() => {
    if (!uid || !forceOpen || typeof window === "undefined") return;
    const completed = window.localStorage.getItem(storageKey(uid)) === "true";
    if (completed) onClose();
  }, [forceOpen, onClose, uid]);

  useEffect(() => {
    if (!forceOpen || intro || !step?.target) {
      setRect(null);
      return;
    }

    let frame = 0;
    let observer: ResizeObserver | undefined;

    const update = () => {
      const element = document.querySelector(step.target) as HTMLElement | null;
      if (!element) {
        setRect(null);
        return;
      }
      setRect(element.getBoundingClientRect());
      observer?.disconnect();
      observer = new ResizeObserver(() => setRect(element.getBoundingClientRect()));
      observer.observe(element);
    };

    frame = window.requestAnimationFrame(update);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [forceOpen, intro, step]);

  useEffect(() => {
    if (!forceOpen || intro || !step?.target) return;

    const element = document.querySelector(step.target) as HTMLElement | null;
    if (!element) return;

    element.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    const timer = window.setTimeout(() => setRect(element.getBoundingClientRect()), 220);
    return () => window.clearTimeout(timer);
  }, [forceOpen, intro, stepIndex, step]);

  useEffect(() => {
    if (!forceOpen || intro || !step?.interactive || !step.target) return;

    const element = document.querySelector(step.target) as HTMLElement | null;
    if (!element) return;

    const onPointer = () => {
      window.setTimeout(() => {
        setActionDone(true);
        setStepIndex((value) => Math.min(value + 1, STEPS.length - 1));
      }, 260);
    };

    element.addEventListener("click", onPointer, { once: true });
    return () => element.removeEventListener("click", onPointer);
  }, [forceOpen, intro, stepIndex, step]);

  if (!forceOpen || !step) return null;

  const next = () => {
    if (stepIndex === STEPS.length - 1) {
      close();
      return;
    }
    setActionDone(false);
    setStepIndex((value) => value + 1);
  };

  const previous = () => {
    setActionDone(false);
    setStepIndex((value) => Math.max(0, value - 1));
  };

  const start = () => {
    setIntro(false);
    setStepIndex(1);
    setActionDone(false);
  };

  const tooltipStyle = rect
    ? {
        left: Math.min(Math.max(rect.left, 18), Math.max(18, window.innerWidth - 410)),
        top:
          rect.bottom + 22 + 235 < window.innerHeight
            ? rect.bottom + 22
            : Math.max(18, rect.top - 250),
      }
    : {
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
      };

  return (
    <div className="fixed inset-0 z-[100] pointer-events-none">
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-[3px]" />

      {!intro && rect && (
        <>
          <div
            className="pointer-events-none absolute left-0 right-0 top-0 bg-slate-950/80"
            style={{ height: Math.max(0, rect.top - 10) }}
          />
          <div
            className="pointer-events-none absolute bottom-0 left-0 right-0 bg-slate-950/80"
            style={{ top: rect.bottom + 10 }}
          />
          <div
            className="pointer-events-none absolute left-0 bg-slate-950/80"
            style={{ top: rect.top - 10, width: Math.max(0, rect.left - 10), bottom: window.innerHeight - rect.bottom - 10 }}
          />
          <div
            className="pointer-events-none absolute right-0 bg-slate-950/80"
            style={{ top: rect.top - 10, left: rect.right + 10, bottom: window.innerHeight - rect.bottom - 10 }}
          />

          <div
            className="pointer-events-none absolute rounded-2xl border-2 border-primary shadow-[0_0_0_1px_rgba(255,255,255,0.16),0_0_35px_rgba(99,102,241,0.75)] transition-all duration-500"
            style={{
              left: rect.left - 10,
              top: rect.top - 10,
              width: rect.width + 20,
              height: rect.height + 20,
            }}
          >
            <div className="absolute -inset-1 rounded-2xl border border-primary/60 animate-pulse" />
            <div className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
              <MousePointer2 className="size-3" />
            </div>
          </div>
        </>
      )}

      {intro ? (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center p-5 sm:p-8">
          <div className="relative w-full max-w-3xl overflow-hidden rounded-[2rem] border border-white/15 bg-card/95 shadow-[0_30px_100px_rgba(0,0,0,0.5)] backdrop-blur-xl">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-primary/50 to-transparent" />
            <div className="absolute -right-24 -top-24 size-72 rounded-full bg-primary/15 blur-3xl" />
            <div className="absolute -bottom-28 -left-20 size-72 rounded-full bg-primary/10 blur-3xl" />

            <div className="relative grid gap-8 p-7 sm:p-10 md:grid-cols-[1.15fr_.85fr] md:items-center">
              <div>
                <div className="mb-6 flex items-center gap-2 text-primary">
                  <div className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-primary/20">
                    <Sparkles className="size-5" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-[0.22em]">ArchiPoint · Experience</span>
                </div>

                <h1 className="max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">
                  Bienvenue dans votre nouveau
                  <span className="text-primary"> cockpit.</span>
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
                  Un guide interactif pensé comme une visite privée : vous cliquez, vous découvrez, et ArchiPoint vous accompagne.
                </p>

                <div className="mt-7 grid grid-cols-3 gap-2 sm:gap-3">
                  {[
                    ["10", "étapes"],
                    ["2 min", "environ"],
                    ["100%", "interactif"],
                  ].map(([value, label]) => (
                    <div key={label} className="rounded-2xl border border-border bg-background/60 p-3">
                      <p className="text-lg font-bold">{value}</p>
                      <p className="text-[0.65rem] uppercase tracking-wider text-muted-foreground">{label}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Button size="lg" onClick={start} className="rounded-xl px-6 shadow-lg shadow-primary/20">
                    Commencer la visite
                    <ArrowRight className="ml-2 size-4" />
                  </Button>
                  <Button variant="ghost" onClick={close}>
                    Plus tard
                  </Button>
                </div>
              </div>

              <div className="relative hidden md:block">
                <div className="rounded-3xl border border-border bg-background/70 p-4 shadow-xl">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground">Votre espace</p>
                      <p className="mt-1 text-sm font-semibold">Tout au même endroit</p>
                    </div>
                    <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Zap className="size-4" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    {["Pilotage", "Ressources humaines", "Terrain", "Production"].map((item, index) => (
                      <div key={item} className="flex items-center gap-3 rounded-xl border border-border/70 bg-card p-3">
                        <div className="size-2 rounded-full bg-primary" style={{ opacity: 1 - index * 0.16 }} />
                        <span className="text-xs font-medium">{item}</span>
                        <span className="ml-auto text-[0.65rem] text-muted-foreground">
                          {index === 0 ? "Vue globale" : index === 1 ? "Présences" : index === 2 ? "Chantiers" : "Projets"}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 rounded-xl bg-primary/5 p-3 text-xs text-primary">
                    <span className="font-semibold">Astuce :</span> le guide restera accessible depuis « Guide & aide ».
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div
            className="pointer-events-auto absolute w-[min(390px,calc(100vw-36px))] rounded-[1.35rem] border border-white/15 bg-card/95 p-5 text-card-foreground shadow-[0_25px_80px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-all duration-500"
            style={tooltipStyle}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
                  <step.icon className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-primary">{step.eyebrow}</p>
                  <p className="mt-1 text-[0.65rem] text-muted-foreground">ArchiPoint · {stepIndex}/{STEPS.length - 1}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="Fermer le guide"
              >
                <X className="size-4" />
              </button>
            </div>

            <h2 className="text-lg font-bold tracking-tight">{step.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.description}</p>

            {step.action && (
              <div className={cn(
                "mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs transition-all",
                actionDone ? "border-primary/30 bg-primary/10 text-primary" : "border-primary/15 bg-primary/5 text-foreground",
              )}>
                {actionDone ? <Check className="mt-0.5 size-4 shrink-0" /> : <MousePointer2 className="mt-0.5 size-4 shrink-0 text-primary" />}
                <div>
                  <p className="font-semibold">{actionDone ? "Action détectée" : step.action}</p>
                  {!actionDone && step.interactive && <p className="mt-0.5 text-muted-foreground">Cliquez directement sur l'élément entouré.</p>}
                </div>
              </div>
            )}

            {step.hint && (
              <div className="mt-3 flex gap-2 rounded-xl bg-secondary/60 px-3 py-2.5 text-[0.7rem] leading-5 text-muted-foreground">
                <Keyboard className="mt-0.5 size-3.5 shrink-0" />
                <span>{step.hint}</span>
              </div>
            )}

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between text-[0.62rem] text-muted-foreground">
                <span>Progression</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={close}>Passer</Button>
              <div className="flex items-center gap-2">
                {stepIndex > 1 && (
                  <Button variant="outline" size="sm" onClick={previous}>
                    <ArrowLeft className="mr-1.5 size-4" />
                    Retour
                  </Button>
                )}
                {!step.interactive && (
                  <Button size="sm" onClick={next}>
                    {stepIndex === STEPS.length - 1 ? "Terminer" : "Continuer"}
                    <ArrowRight className="ml-1.5 size-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="pointer-events-auto absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-card/90 px-3 py-2 text-[0.65rem] text-muted-foreground shadow-xl backdrop-blur-xl sm:flex">
            <HelpCircle className="size-3.5 text-primary" />
            <span>Besoin d'aide plus tard ?</span>
            <span className="font-medium text-foreground">Guide & aide</span>
          </div>
        </>
      )}
    </div>
  );
}

export function GuideButton({ collapsed, onClick }: { collapsed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-guide="guide"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-all duration-200 hover:bg-primary/10 hover:text-primary",
        collapsed && "justify-center px-0",
      )}
      aria-label="Ouvrir le guide ArchiPoint"
    >
      <HelpCircle className="size-4 shrink-0" />
      {!collapsed && "Guide & aide"}
    </button>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, HelpCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type GuideStep = {
  target: string;
  title: string;
  description: string;
  action?: string;
};

const STEPS: GuideStep[] = [
  {
    target: "[data-guide='sidebar-dashboard']",
    title: "Bienvenue sur ArchiPoint 👋",
    description: "Votre tableau de bord centralise les informations importantes de votre activité.",
  },
  {
    target: "[data-guide='sidebar-presences']",
    title: "Gérez votre présence",
    description: "Le pointage permet d'enregistrer votre arrivée et votre départ selon votre lieu de travail.",
    action: "Pointage",
  },
  {
    target: "[data-guide='sidebar-chantiers']",
    title: "Retrouvez vos chantiers",
    description: "Accédez aux chantiers, à leur avancement et aux informations terrain.",
  },
  {
    target: "[data-guide='sidebar-projets']",
    title: "Suivez les projets",
    description: "Consultez et gérez les projets et leurs informations de pilotage.",
  },
  {
    target: "[data-guide='sidebar-taches']",
    title: "Organisez les tâches",
    description: "Créez, attribuez et suivez les tâches liées à votre activité.",
  },
  {
    target: "[data-guide='sidebar-documents']",
    title: "Centralisez les documents",
    description: "Retrouvez les documents importants au même endroit.",
  },
  {
    target: "[data-guide='search']",
    title: "Trouvez rapidement",
    description: "Utilisez la recherche pour retrouver rapidement un employé, un chantier ou une information.",
  },
  {
    target: "[data-guide='notifications']",
    title: "Restez informé",
    description: "Les notifications vous permettent de suivre les informations qui nécessitent votre attention.",
  },
  {
    target: "[data-guide='profile']",
    title: "Votre espace personnel",
    description: "Depuis votre profil, vous pouvez accéder à vos informations personnelles et aux paramètres.",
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

  const step = STEPS[stepIndex];
  const progress = useMemo(() => ((stepIndex + 1) / STEPS.length) * 100, [stepIndex]);

  const close = useCallback(
    (completed = false) => {
      if (completed && typeof window !== "undefined") {
        window.localStorage.setItem(storageKey(uid), "true");
      }
      onClose();
    },
    [onClose, uid],
  );

  useEffect(() => {
    if (forceOpen) {
      setStepIndex(0);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(storageKey(uid));
      }
    }
  }, [forceOpen, uid]);

  useEffect(() => {
    if (!uid || !forceOpen || typeof window === "undefined") return;
    const completed = window.localStorage.getItem(storageKey(uid)) === "true";
    if (completed) onClose();
  }, [forceOpen, onClose, uid]);

  useEffect(() => {
    if (!forceOpen || !step) return;

    let frame = 0;
    const update = () => {
      const element = document.querySelector(step.target) as HTMLElement | null;
      if (!element) {
        setRect(null);
        return;
      }
      element.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      setRect(element.getBoundingClientRect());
    };

    frame = window.requestAnimationFrame(update);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [forceOpen, step]);

  useEffect(() => {
    if (!forceOpen || !step) return;
    const timer = window.setTimeout(() => {
      const element = document.querySelector(step.target) as HTMLElement | null;
      if (element) setRect(element.getBoundingClientRect());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [forceOpen, stepIndex, step]);

  if (!forceOpen || !step) return null;

  const next = () => {
    if (stepIndex === STEPS.length - 1) close(true);
    else setStepIndex((value) => value + 1);
  };

  const previous = () => setStepIndex((value) => Math.max(0, value - 1));

  const tooltipStyle = rect
    ? {
        left: Math.min(Math.max(rect.left, 16), Math.max(16, window.innerWidth - 380)),
        top:
          rect.bottom + 18 + 190 < window.innerHeight
            ? rect.bottom + 18
            : Math.max(16, rect.top - 208),
      }
    : { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };

  return (
    <div className="fixed inset-0 z-[100] pointer-events-none">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-[1px]" />
      {rect && (
        <div
          className="absolute rounded-xl border-2 border-primary bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.62),0_0_28px_rgba(255,255,255,0.32)] transition-all duration-300"
          style={{
            left: rect.left - 6,
            top: rect.top - 6,
            width: rect.width + 12,
            height: rect.height + 12,
          }}
        >
          <div className="absolute -inset-2 animate-pulse rounded-2xl border border-primary/60" />
        </div>
      )}

      <div
        className="pointer-events-auto absolute w-[min(360px,calc(100vw-32px))] rounded-2xl border border-white/15 bg-card p-5 text-card-foreground shadow-2xl transition-all duration-300"
        style={tooltipStyle}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.22em] text-primary">
              Guide ArchiPoint · {stepIndex + 1}/{STEPS.length}
            </p>
            <h2 className="mt-1.5 text-lg font-semibold">{step.title}</h2>
          </div>
          <button
            type="button"
            onClick={() => close(false)}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            aria-label="Fermer le guide"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="text-sm leading-6 text-muted-foreground">{step.description}</p>
        {step.action && (
          <div className="mt-3 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2 text-xs text-primary">
            À découvrir : {step.action}
          </div>
        )}

        <div className="mt-5 h-1 overflow-hidden rounded-full bg-secondary">
          <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => close(false)}>
            Passer
          </Button>
          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <Button variant="outline" size="sm" onClick={previous}>
                <ArrowLeft className="mr-1.5 size-4" />
                Retour
              </Button>
            )}
            <Button size="sm" onClick={next}>
              {stepIndex === STEPS.length - 1 ? "Terminer" : "Suivant"}
              {stepIndex !== STEPS.length - 1 && <ArrowRight className="ml-1.5 size-4" />}
            </Button>
          </div>
        </div>
      </div>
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

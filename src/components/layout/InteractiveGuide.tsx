"use client";

import * as React from "react";
import { BookOpen, PlayCircle } from "lucide-react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Tour, type TourStep } from "@/components/ui/product-tour";
import { useAuth } from "@/lib/auth";
import type { ModuleKey } from "@/lib/access";
import { cn } from "@/lib/utils";

type GuideStep = TourStep & { module?: ModuleKey };

// Ordinateur : menu latéral. Mobile : barre du bas, sinon bouton « Plus ».
const MORE = "button[aria-label='Ouvrir les autres modules']";
const nav = (id: string, href?: string) =>
  `[data-guide='sidebar-${id}'], ${href ? `nav[aria-label='Navigation principale'] a[href='${href}']` : MORE}`;

const START = "Démarrer";
const PUNCH = "Pointage";
const WORK = "Travail";
const TOOLS = "Outils";

const STEPS: GuideStep[] = [
  { chapter: START, title: "Bienvenue dans ArchiPoint", content: "Cette visite vous montre où aller et quoi faire. Choisissez un chapitre ci-dessus ou suivez l’ordre. Au clavier : flèches pour naviguer, Échap pour fermer.", placement: "center" },
  { chapter: START, module: "dashboard", target: nav("dashboard"), path: "/", title: "Votre cockpit", content: "Le Dashboard réunit les indicateurs, les alertes et les raccourcis vers les actions importantes.", placement: "right" },
  { chapter: PUNCH, module: "presences", target: nav("presences", "/presences"), path: "/presences", title: "Présences", content: "C’est ici que vous enregistrez vos arrivées et vos sorties.", placement: "right" },
  { chapter: PUNCH, module: "presences", target: "[data-guide='presence-mode']", path: "/presences", title: "1. Choisir le mode", content: "Chantier fixe, Mobile, Sans géolocalisation ou Télétravail, selon les options autorisées pour votre compte.", placement: "bottom" },
  { chapter: PUNCH, module: "presences", target: "[data-guide='presence-location']", path: "/presences", title: "2. Choisir le lieu", content: "Sélectionnez le chantier ou le Bureau Archimed. En mode mobile, choisissez le chantier du jour.", placement: "bottom" },
  { chapter: PUNCH, module: "presences", target: "[data-guide='presence-map']", path: "/presences", title: "3. Vérifier votre position", content: "La carte affiche le chantier et votre position GPS. Pour un pointage sur site, vous devez être dans la zone autorisée.", placement: "top" },
  { chapter: PUNCH, module: "presences", target: "[data-guide='presence-punch']", path: "/presences", title: "4. Pointer l’arrivée", content: "Cliquez sur « Pointer l’arrivée » une fois la visite fermée. L’heure et la localisation disponible sont enregistrées.", placement: "top" },
  { chapter: WORK, module: "chantiers", target: nav("chantiers"), path: "/chantiers", title: "Chantiers", content: "Localisation, équipes et avancement de chaque site.", placement: "right" },
  { chapter: WORK, module: "projets", target: nav("projets", "/projets"), path: "/projets", title: "Projets", content: "Structurez les missions et suivez leur avancement.", placement: "right" },
  { chapter: WORK, module: "taches", target: nav("taches", "/taches"), path: "/taches", title: "Tâches", content: "Créez des actions, attribuez-les et suivez leur progression.", placement: "right" },
  { chapter: TOOLS, target: "button[aria-label='Ouvrir Archi IA']", title: "Archi IA", content: "Posez une question (« Quelles tâches restent à terminer ? ») ou demandez d’ouvrir un module. Raccourci : Ctrl ou ⌘ + Maj + Espace.", placement: "bottom" },
  { chapter: TOOLS, target: "[data-guide='search']", title: "Recherche express", content: "Accédez à un module depuis la recherche, ou avec ⌘K / Ctrl+K.", placement: "bottom" },
  { chapter: TOOLS, module: "notifications", target: "[data-guide='notifications']", title: "Notifications", content: "Ce qui demande votre attention se trouve ici.", placement: "bottom" },
  { chapter: TOOLS, target: "[data-guide='profile']", title: "Votre espace", content: "Accédez à votre profil et à vos paramètres.", placement: "bottom" },
  { chapter: TOOLS, title: "Vous êtes prêt", content: "Relancez la visite à tout moment avec le bouton « Guide ».", placement: "center" },
];

const DONE_PREFIX = "archipoint:guide-completed:";
const STEP_PREFIX = "archipoint:guide-step:";

export function InteractiveGuide({
  uid,
  forceOpen,
  onClose,
}: {
  uid?: string | null | undefined;
  forceOpen: boolean;
  onClose: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [index, setIndex] = React.useState(0);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { canSee } = useAuth();
  const steps = STEPS.filter((step) => !step.module || canSee(step.module));
  const stepKey = `${STEP_PREFIX}${uid ?? ""}`;

  const changeStep = (nextIndex: number) => {
    const step = steps[nextIndex];
    if (!step) return;
    setIndex(nextIndex);
    if (step.path && step.path !== pathname) void navigate({ to: step.path });
  };

  // Reprend là où la visite a été interrompue.
  const start = () => {
    const saved = window.localStorage.getItem(stepKey);
    changeStep(Math.max(0, steps.findIndex((step) => step.title === saved)));
    setOpen(true);
  };
  const startRef = React.useRef(start);
  startRef.current = start;

  React.useEffect(() => {
    if (forceOpen) startRef.current();
  }, [forceOpen, uid]);

  React.useEffect(() => {
    const openGuide = () => startRef.current();
    window.addEventListener("archipoint:open-guide", openGuide);
    return () => window.removeEventListener("archipoint:open-guide", openGuide);
  }, []);

  const markDone = () => window.localStorage.setItem(`${DONE_PREFIX}${uid ?? ""}`, "true");

  return (
    <Tour
      steps={steps}
      open={open}
      index={index}
      onIndexChange={changeStep}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) onClose();
      }}
      onFinish={() => {
        markDone();
        window.localStorage.removeItem(stepKey);
      }}
      onSkip={() => {
        markDone();
        const current = steps[index];
        if (current) window.localStorage.setItem(stepKey, current.title);
      }}
    />
  );
}

export function GuideButton({
  collapsed,
  onGuideClick,
  onHelpClick,
}: {
  collapsed: boolean;
  onGuideClick: () => void;
  onHelpClick: () => void;
}) {
  const button = cn(
    "flex min-h-9 items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary",
    collapsed ? "w-10 justify-center px-0" : "min-w-0 flex-1",
  );
  return (
    <div className={cn("flex gap-1.5", collapsed ? "flex-col items-center" : "w-full")}>
      <button type="button" data-guide="guide" onClick={onGuideClick} className={button} aria-label="Lancer la visite guidée ArchiPoint" title={collapsed ? "Guide interactif" : undefined}>
        <PlayCircle className="size-4 shrink-0" />
        {!collapsed && "Guide"}
      </button>
      <button type="button" onClick={onHelpClick} className={button} aria-label="Ouvrir le centre d'aide ArchiPoint" title={collapsed ? "Aide" : undefined}>
        <BookOpen className="size-4 shrink-0" />
        {!collapsed && "Aide"}
      </button>
    </div>
  );
}

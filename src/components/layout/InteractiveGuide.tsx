"use client";

import * as React from "react";
import { BookOpen, PlayCircle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Tour, type TourStep } from "@/components/ui/product-tour";

const STEPS: TourStep[] = [
  {
    title: "Bienvenue dans ArchiPoint.",
    content: React.createElement("div", null,
      React.createElement("p", null, "On va parcourir ArchiPoint comme si vous l'utilisiez pour la première fois : où aller, quoi choisir et quelle action effectuer."),
      React.createElement("p", { className: "mt-2 text-primary" }, "Le bouton « Next » peut vous emmener automatiquement dans la bonne page.")
    ),
    placement: "center",
    padding: 16,
  },
  { target: "[data-guide='sidebar-dashboard']", path: "/", title: "Votre cockpit", content: "Le Dashboard est votre point de départ : vous y retrouvez les indicateurs, les alertes et les raccourcis vers les actions importantes.", placement: "right" },
  { target: "[data-guide='sidebar-presences']", path: "/presences", title: "Présences", content: "Cliquez sur « Next » : ArchiPoint ouvre directement la page Présences et vous positionne sur la zone de pointage.", placement: "right" },
  { target: "[data-guide='presence-page']", path: "/presences", title: "La page Présences", content: "Ici, vous retrouvez la carte, les statistiques du jour et surtout le bloc « Pointage du jour ». C’est depuis cette zone que vous allez enregistrer votre arrivée ou votre sortie.", placement: "bottom" },
  { target: "[data-guide='presence-mode']", path: "/presences", title: "1. Choisir le mode", content: "Commencez par choisir le mode de présence : « Chantier fixe », « Mobile », « Sans géolocalisation » ou « Télétravail », selon les options autorisées pour votre compte.", placement: "bottom" },
  { target: "[data-guide='presence-location']", path: "/presences", title: "2. Choisir le lieu", content: "Pour un pointage sur site, sélectionnez ici le chantier ou le « Bureau Archimed ». Pour le mode mobile, choisissez le chantier du jour.", placement: "bottom" },
  { target: "[data-guide='presence-map']", path: "/presences", title: "3. Vérifier votre position", content: "La carte vous permet de visualiser le chantier et votre position GPS. ArchiPoint vérifie ensuite que vous êtes dans la zone autorisée avant d'accepter le pointage.", placement: "top" },
  { target: "[data-guide='presence-punch']", path: "/presences", title: "4. Pointer l’arrivée", content: "Une fois le mode, le lieu et la position prêts, cliquez sur « Pointer l’arrivée ». Votre présence est enregistrée avec l’heure et les informations de localisation disponibles.", placement: "top" },
  { target: "[data-guide='sidebar-chantiers']", path: "/chantiers", title: "Chantiers", content: "Les chantiers centralisent les informations du terrain : localisation, équipes, avancement et contexte opérationnel.", placement: "right" },
  { target: "[data-guide='sidebar-projets']", path: "/projets", title: "Projets", content: "Les projets servent à structurer les missions, suivre leur avancement et garder une vision claire des travaux en cours.", placement: "right" },
  { target: "[data-guide='sidebar-taches']", path: "/taches", title: "Tâches", content: "Les tâches transforment les objectifs en actions concrètes : créez-les, attribuez-les et suivez leur progression.", placement: "right" },
  { target: "[data-guide='sidebar-documents']", path: "/documents", title: "Documents", content: "Centralisez ici les documents utiles aux équipes pour retrouver rapidement les informations liées aux projets et aux opérations.", placement: "right" },
  { target: "[data-guide='search']", title: "Recherche express", content: "Retrouvez rapidement une information depuis la barre de recherche. Sur ordinateur, ⌘K ou Ctrl+K l’ouvre directement.", placement: "bottom" },
  { target: "[data-guide='notifications']", path: "/notifications", title: "Notifications", content: "Les notifications regroupent les informations qui demandent votre attention. Utilisez-les pour ne pas manquer une action importante.", placement: "bottom" },
  { target: "[data-guide='profile']", title: "Votre espace", content: "Votre profil vous permet d'accéder à vos informations personnelles, tandis que les paramètres regroupent les réglages de votre espace.", placement: "bottom" },
  {
    title: "Vous êtes prêt.",
    content: React.createElement("div", null,
      React.createElement("div", { className: "flex items-center gap-2 text-primary" },
        React.createElement(Sparkles, { className: "size-4" }),
        React.createElement("span", { className: "font-semibold" }, "ArchiPoint maîtrisé.")
      ),
      React.createElement("p", { className: "mt-2" }, "Vous pourrez relancer cette visite à tout moment depuis « Guide & aide »."),
    ),
    placement: "center",
    padding: 16,
  },
];

const STORAGE_PREFIX = "archipoint:guide-completed:";

const PRESENCE_TOUR_INDICES = new Set([2, 3, 4, 5, 6, 7]);

function storageKey(uid: string | null | undefined) {
  return uid ? `${STORAGE_PREFIX}${uid}` : STORAGE_PREFIX;
}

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

  React.useEffect(() => {
    if (!forceOpen || typeof window === "undefined") return;
    setIndex(0);
    setOpen(true);
  }, [forceOpen, uid]);

  React.useEffect(() => {
    const openGuide = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener("archipoint:open-guide", openGuide);
    return () => window.removeEventListener("archipoint:open-guide", openGuide);
  }, []);

  React.useEffect(() => {
    if (!open || !PRESENCE_TOUR_INDICES.has(index)) return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(STEPS[index]?.target ?? "");
      if (el instanceof HTMLElement) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [index, open]);

  const finish = React.useCallback(() => {
    if (typeof window !== "undefined") window.localStorage.setItem(storageKey(uid), "true");
    setOpen(false);
    onClose();
  }, [onClose, uid]);

  const skip = React.useCallback(() => {
    if (typeof window !== "undefined") window.localStorage.setItem(storageKey(uid), "true");
    setOpen(false);
    onClose();
  }, [onClose, uid]);

  const changeStep = React.useCallback((nextIndex: number) => {
    const nextStep = STEPS[nextIndex] as TourStep & { path?: string };
    setIndex(nextIndex);
    if (nextStep.path && nextStep.path !== pathname) void navigate({ to: nextStep.path });
  }, [navigate, pathname]);

  return (
    <Tour
      steps={STEPS}
      open={open}
      index={index}
      onIndexChange={changeStep}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) onClose();
      }}
      onFinish={finish}
      onSkip={skip}
      showProgress
      clickToNext={false}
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
  return (
    <div className={cn("flex gap-1.5", collapsed ? "flex-col items-center" : "w-full")}>
      <button
        type="button"
        data-guide="guide"
        onClick={onGuideClick}
        className={cn(
          "flex min-h-9 items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary",
          !collapsed && "min-w-0 flex-1",
          collapsed && "w-10 justify-center px-0",
        )}
        aria-label="Lancer la visite guidée ArchiPoint"
        title={collapsed ? "Guide interactif" : undefined}
      >
        <PlayCircle className="size-4 shrink-0" />
        {!collapsed && "Guide"}
      </button>
      <button
        type="button"
        onClick={onHelpClick}
        className={cn(
          "flex min-h-9 items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary",
          !collapsed && "min-w-0 flex-1",
          collapsed && "w-10 justify-center px-0",
        )}
        aria-label="Ouvrir le centre d'aide ArchiPoint"
        title={collapsed ? "Aide" : undefined}
      >
        <BookOpen className="size-4 shrink-0" />
        {!collapsed && "Aide"}
      </button>
    </div>
  );
}

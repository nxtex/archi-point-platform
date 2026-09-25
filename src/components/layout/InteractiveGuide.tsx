"use client";

import * as React from "react";
import { HelpCircle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tour, type TourStep } from "@/components/ui/product-tour";

const STEPS: TourStep[] = [
  {
    title: "Bienvenue dans ArchiPoint.",
    content: React.createElement("div", null,
      React.createElement("p", null, "Bienvenue dans votre cockpit de gestion. Cette visite vous montre les zones essentielles d'ArchiPoint en quelques étapes."),
      React.createElement("p", { className: "mt-2 text-primary" }, "Astuce : utilisez les flèches ← → ou Entrée pour naviguer.")
    ),
    placement: "center",
    padding: 16,
  },
  { target: "[data-guide='sidebar-dashboard']", title: "Votre cockpit", content: "Le Dashboard rassemble les indicateurs et informations importantes pour piloter votre activité.", placement: "right" },
  { target: "[data-guide='sidebar-presences']", title: "Présences", content: "Gérez le pointage, les arrivées, les départs et le suivi des journées de travail.", placement: "right" },
  { target: "[data-guide='sidebar-chantiers']", title: "Chantiers", content: "Retrouvez les informations opérationnelles du terrain et gardez le contexte de chaque chantier.", placement: "right" },
  { target: "[data-guide='sidebar-projets']", title: "Projets", content: "Structurez les missions, suivez leur avancement et coordonnez les équipes.", placement: "right" },
  { target: "[data-guide='sidebar-taches']", title: "Tâches", content: "Transformez les objectifs en actions concrètes et suivez ce qui doit être fait.", placement: "right" },
  { target: "[data-guide='sidebar-documents']", title: "Documents", content: "Centralisez les documents importants pour éviter de chercher l'information partout.", placement: "right" },
  { target: "[data-guide='search']", title: "Recherche express", content: "Retrouvez rapidement une information. Sur ordinateur, ⌘K ou Ctrl+K ouvre directement la recherche.", placement: "bottom" },
  { target: "[data-guide='notifications']", title: "Notifications", content: "Les informations qui demandent votre attention sont regroupées ici.", placement: "bottom" },
  { target: "[data-guide='profile']", title: "Votre espace", content: "Accédez à votre profil et aux paramètres depuis ce menu.", placement: "bottom" },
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
  const [open, setOpen] = React.useState(false);
  const [index, setIndex] = React.useState(0);

  React.useEffect(() => {
    if (!forceOpen) return;
    setIndex(0);
    setOpen(true);
  }, [forceOpen, uid]);

  React.useEffect(() => {
    if (!uid || !forceOpen || typeof window === "undefined") return;
    if (window.localStorage.getItem(storageKey(uid)) === "true") {
      setOpen(false);
      onClose();
    }
  }, [forceOpen, onClose, uid]);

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

  return (
    <Tour
      steps={STEPS}
      open={open}
      index={index}
      onIndexChange={setIndex}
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

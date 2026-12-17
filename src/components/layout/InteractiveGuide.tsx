"use client";

import * as React from "react";
import { BookOpen, PlayCircle } from "lucide-react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Tour, type TourStep } from "@/components/ui/product-tour";
import { useAuth, type Role } from "@/lib/auth";
import { canInvite, dataScope, type ModuleKey } from "@/lib/access";
import { cn } from "@/lib/utils";

type GuideStep = TourStep & { module?: ModuleKey; permission?: string; roles?: Role[] };

const INTRO: Record<Role, string> = {
  Direction: "La visite est centrée sur le pilotage, le suivi de l’équipe et le contrôle.",
  RH: "Votre visite couvre les employés, les présences, les imports, les congés et les rapports.",
  "Chef de projet": "Votre visite suit vos missions : projets, tâches, chantiers, équipe et rapports.",
  "Conducteur de travaux": "Votre visite est centrée sur le terrain : pointage, chantiers et tâches du jour.",
  Employé: "Votre visite montre l’essentiel : pointer, consulter vos tâches et gérer vos congés.",
  Consultation: "Votre visite montre comment suivre les chantiers, les projets et les rapports.",
};

// Menu latéral sur ordinateur ; barre du bas ou bouton « Plus » sur mobile.
const MOBILE_BAR = ["/presences", "/projets", "/taches"];
const nav = (href: string) =>
  `aside a[href='${href}'], ${MOBILE_BAR.includes(href) ? `nav[aria-label='Navigation principale'] a[href='${href}']` : "button[aria-label='Ouvrir les autres modules']"}`;

const page = (chapter: string, module: ModuleKey, title: string, content: string, extra: Partial<GuideStep> = {}): GuideStep => {
  const path = module === "dashboard" ? "/" : `/${module}`;
  return { chapter, module, title, content, path, target: nav(path), placement: "right", ...extra };
};
const punch = (id: string, title: string, content: string): GuideStep => ({
  chapter: "Pointage", module: "presences", path: "/presences", target: `[data-guide='presence-${id}']`, title, content, placement: "bottom",
});

function buildSteps(role: Role): GuideStep[] {
  const everyone = dataScope(role) === "all";
  // La Direction ne pointe pas : elle suit seulement les présences de l'équipe.
  const punches = role !== "Direction";
  return [
    { chapter: "Démarrer", title: `Bienvenue, profil ${role}`, content: INTRO[role], placement: "center" },
    page("Démarrer", "dashboard", "Votre cockpit", everyone ? "Les indicateurs et alertes de toute l’entreprise sont réunis ici." : "Vos indicateurs, alertes et raccourcis sont réunis ici."),
    punches
      ? page("Pointage", "presences", "Présences", everyone ? "Suivez les présences du personnel et pointez les vôtres." : "Enregistrez ici vos arrivées et vos sorties.")
      : page("Équipe", "presences", "Suivi des présences", "Consultez les présences de votre personnel."),
    ...(punches ? [
      punch("mode", "1. Choisir le mode", "Chantier fixe, Mobile, Sans géolocalisation ou Télétravail, selon ce que votre compte autorise."),
      punch("location", "2. Choisir le lieu", "Sélectionnez le chantier ou le Bureau Archimed."),
      punch("map", "3. Vérifier votre position", "Pour un pointage sur site, vous devez être dans la zone autorisée."),
      punch("punch", "4. Pointer l’arrivée", "Une fois la visite fermée, cliquez sur « Pointer l’arrivée »."),
    ] : []),
    page("Équipe", "employes", "Employés", canInvite(role) ? "Gérez les fiches, invitez des collaborateurs et administrez les comptes." : "Consultez l’annuaire de l’équipe."),
    page("Équipe", "imports", "Import des pointages", "Importez en lot les pointages de l’équipe.", { permission: "write" }),
    page("Équipe", "conges", "Congés", everyone ? "Suivez les demandes et absences du personnel." : "Consultez vos congés et préparez vos demandes."),
    page("Travail", "chantiers", "Chantiers", "Localisation, équipes et avancement de chaque site."),
    page("Travail", "projets", "Projets", role === "Consultation" ? "Suivez l’avancement des missions." : "Structurez les missions et suivez leur avancement."),
    page("Travail", "taches", "Tâches", role === "Employé" ? "Retrouvez ce que vous avez à faire et suivez votre progression." : "Suivez les actions et leur progression."),
    { chapter: "Travail", module: "projets", roles: ["Direction", "Chef de projet"], path: "/gestion-projet", target: nav("/gestion-projet"), title: "Pilotage des missions", content: "Gardez une vue d’ensemble sur la conduite des missions.", placement: "right" },
    page("Travail", "calendrier", "Calendrier", "Visualisez les dates importantes et organisez votre semaine."),
    page("Pilotage", "rapports", "Rapports", "Analysez l’activité à partir des données de la plateforme."),
    page("Pilotage", "exports", "Exports PDF", "Produisez des documents PDF à partager."),
    page("Pilotage", "audit", "Journal d’audit", "Vérifiez qui a fait quoi et à quel moment.", { permission: "export" }),
    { chapter: "Outils", target: "button[aria-label='Ouvrir Archi IA']", title: "Archi IA", content: "Posez une question ou demandez d’ouvrir un module. Raccourci : Ctrl ou ⌘ + Maj + Espace.", placement: "bottom" },
    { chapter: "Outils", target: "[data-guide='search']", title: "Recherche express", content: "Ouvrez un module depuis la recherche, ou avec ⌘K / Ctrl+K.", placement: "bottom" },
    { chapter: "Outils", module: "notifications", target: "[data-guide='notifications']", title: "Notifications", content: "Ce qui demande votre attention se trouve ici.", placement: "bottom" },
    { chapter: "Outils", target: "[data-guide='profile']", title: "Votre espace", content: "Accédez à votre profil et à vos paramètres, dont l’apparence de l’Orb.", placement: "bottom" },
    { chapter: "Outils", title: "Vous êtes prêt", content: "Relancez la visite à tout moment avec le bouton « Guide ». Sur mobile, il se trouve dans « Plus ».", placement: "center" },
  ];
}

const DONE_PREFIX = "archipoint:guide-completed:";
const STEP_PREFIX = "archipoint:guide-step:";

export function InteractiveGuide({ uid, forceOpen, onClose }: { uid?: string | null | undefined; forceOpen: boolean; onClose: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [index, setIndex] = React.useState(0);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { user, can, canSee } = useAuth();
  const role: Role = user?.role ?? "Consultation";
  const steps = buildSteps(role).filter((s) =>
    (!s.module || canSee(s.module)) && (!s.permission || can(s.permission as Parameters<typeof can>[0])) && (!s.roles || s.roles.includes(role)));
  const stepKey = `${STEP_PREFIX}${uid ?? ""}:${role}`;
  const stable = React.useMemo(() => steps, [role, steps.length]);

  const changeStep = (nextIndex: number) => {
    const step = stable[nextIndex];
    if (!step) return;
    setIndex(nextIndex);
    if (step.path && step.path !== pathname) void navigate({ to: step.path as never });
  };
  const start = () => {
    const saved = window.localStorage.getItem(stepKey);
    changeStep(Math.max(0, stable.findIndex((s) => s.title === saved)));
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
      steps={stable}
      open={open}
      index={index}
      onIndexChange={changeStep}
      onOpenChange={(value) => { setOpen(value); if (!value) onClose(); }}
      onFinish={() => { markDone(); window.localStorage.removeItem(stepKey); }}
      onSkip={() => {
        markDone();
        const current = stable[index];
        if (current) window.localStorage.setItem(stepKey, current.title);
      }}
    />
  );
}

export function GuideButton({ collapsed, onGuideClick, onHelpClick }: { collapsed: boolean; onGuideClick: () => void; onHelpClick: () => void }) {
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

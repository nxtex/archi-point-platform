import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  BrainCircuit,
  Focus,
  PanelsTopLeft,
  Plus,
  Minus,
  CalendarDays,
  Construction,
  CalendarOff,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Coins,
  FileBarChart2,
  FolderOpen,
  FolderKanban,
  Gauge,
  HardHat,
  History,
  KanbanSquare,
  LogOut,
  Menu,
  Moon,
  FileDown,
  Search,
  Settings,
  Sun,
  Upload,
  UserCog,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import ArchiAI from "@/components/ai/ArchiAI";
import { Logo } from "@/components/brand/Logo";
import { GuideButton, InteractiveGuide } from "@/components/layout/InteractiveGuide";
import { GlobalJsonImport } from "@/components/import/GlobalJsonImport";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useTheme } from "@/lib/theme";
import { useSettings } from "@/lib/settings";
import { useAuth } from "@/lib/auth";
import { useAlerts } from "@/data/hooks";
import type { ModuleKey } from "@/lib/access";
import { cn } from "@/lib/utils";
import { prepareArchiAI, executeArchiAI } from "@/lib/archiAiActions";
import ArchiAIResults from "@/components/ai/ArchiAIResults";

type NavItem = { to: string; label: string; icon: typeof Gauge; module: ModuleKey; permission?: string; construction?: boolean };

const NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "Pilotage",
    items: [
      { to: "/", label: "Dashboard", icon: Gauge, module: "dashboard" },
      { to: "/rapports", label: "Rapports", icon: FileBarChart2, module: "rapports" },
      { to: "/exports", label: "Exports PDF", icon: FileDown, module: "exports" },
      { to: "/calendrier", label: "Calendrier", icon: CalendarDays, module: "calendrier" },
    ],
  },
  {
    group: "Ressources humaines",
    items: [
      { to: "/employes", label: "Employés", icon: Users, module: "employes" },
      { to: "/presences", label: "Présences", icon: ClipboardList, module: "presences" },
      { to: "/imports", label: "Import pointages", icon: Upload, module: "imports", permission: "write" },
      { to: "/conges", label: "Congés", icon: CalendarOff, module: "conges" },
      { to: "/paie", label: "Paie", icon: Coins, module: "paie", permission: "read", construction: true },
    ],
  },
  {
    group: "Terrain",
    items: [
      { to: "/chantiers", label: "Chantiers", icon: HardHat, module: "chantiers" },
    ],
  },
  {
    group: "Production",
    items: [
      { to: "/projets", label: "Projets", icon: FolderKanban, module: "projets" },
      { to: "/taches", label: "Tâches", icon: KanbanSquare, module: "taches" },
      { to: "/documents", label: "Documents", icon: FolderOpen, module: "documents", construction: true },
    ],
  },
  {
    group: "Gestion de projet",
    items: [
      { to: "/gestion-projet", label: "Pilotage des missions", icon: Workflow, module: "projets" },
    ],
  },
  {
    group: "Système",
    items: [
      { to: "/notifications", label: "Notifications", icon: Bell, module: "notifications" },
      { to: "/parametres", label: "Paramètres", icon: Settings, module: "parametres" },
      { to: "/audit", label: "Audit", icon: History, module: "audit", permission: "export" },
    ],
  },
];

const ALL_ITEMS = NAV.flatMap((g) => g.items);

function NavLinks({
  collapsed,
  onNavigate,
  onConstruction,
  can,
  canSee,
  collapsible = false,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
  onConstruction?: (label: string) => void;
  can: (permission: string) => boolean;
  canSee: (module: ModuleKey) => boolean;
  collapsible?: boolean;
}) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({ Pilotage: true });
  const groups = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => canSee(item.module) && (!item.permission || can(item.permission))),
  })).filter((group) => group.items.length > 0);

  return (
    <nav className="space-y-6">
      {groups.map((group) => (
        <div key={group.group}>
          {!collapsed && (collapsible ? (
            <button type="button" onClick={() => setExpandedGroups((current) => ({ ...current, [group.group]: !current[group.group] }))} aria-expanded={!!expandedGroups[group.group]} className="mb-1 flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground">
              <span>{group.group}</span>
              {expandedGroups[group.group] ? <Minus className="size-3.5" /> : <Plus className="size-3.5" />}
            </button>
          ) : <p className="px-3 pb-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{group.group}</p>)}
          {(!collapsible || collapsed || expandedGroups[group.group]) && <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <Link
                  data-guide={item.to === "/" ? "sidebar-dashboard" : item.to === "/presences" ? "sidebar-presences" : item.to === "/chantiers" ? "sidebar-chantiers" : item.to === "/projets" ? "sidebar-projets" : item.to === "/taches" ? "sidebar-taches" : item.to === "/documents" ? "sidebar-documents" : undefined}
                  to={item.to}
                  onClick={() => {
                    if (item.construction) onConstruction?.(item.label);
                    onNavigate?.();
                  }}
                  activeOptions={{ exact: item.to === "/" }}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors duration-200 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    collapsed && "justify-center px-0",
                  )}
                  activeProps={{
                    className:
                      "bg-primary-soft text-primary font-medium ring-1 ring-primary/15 hover:bg-primary-soft hover:text-primary",
                  }}
                >
                  <item.icon className="size-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              </li>
            ))}
          </ul>}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [dumbMode, setDumbMode] = useState(false);
  useEffect(() => { setDumbMode(window.localStorage.getItem("archipoint:display-mode") === "dumb"); }, []);
  const toggleDisplayMode = () => { const next = !dumbMode; setDumbMode(next); window.localStorage.setItem("archipoint:display-mode", next ? "dumb" : "full"); window.dispatchEvent(new CustomEvent("archipoint:display-mode", { detail: next ? "dumb" : "full" })); if (next) void navigate({ to: "/" }); };
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [archiAiOpen, setArchiAiOpen] = useState(false);
  const [constructionModule, setConstructionModule] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const pendingArchiPlan = useRef<Awaited<ReturnType<typeof prepareArchiAI>>["plan"]>(null);
  const { theme, toggle } = useTheme();
  const { settings, update: updateSettings } = useSettings();
  const { user, signOut, can, canSee } = useAuth();
  const { data: alerts } = useAlerts();
  const unreadAlerts = (alerts ?? []).filter((alert) => !alert.read).length;
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const current = ALL_ITEMS.find((i) => (i.to === "/" ? pathname === "/" : pathname.startsWith(i.to)));

  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    const key = `archipoint:guide-completed:${user.uid}`;
    if (window.localStorage.getItem(key) !== "true") {
      const timer = window.setTimeout(() => setGuideOpen(true), 700);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [user?.uid]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const modifier = e.metaKey || e.ctrlKey;
      const aiShortcut = (e.code === "Space" || e.key === " ") && e.shiftKey && modifier && !e.altKey;
      if (aiShortcut) {
        e.preventDefault();
        e.stopPropagation();
        setPaletteOpen(false);
        setArchiAiOpen((open) => !open);
        return;
      }
      if (modifier && !e.shiftKey && key === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (key === "escape") setArchiAiOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <div className="flex min-h-screen w-full bg-background">
      {!dumbMode && <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-300 lg:flex",
          collapsed ? "w-[76px]" : "w-[264px]",
        )}
      >
        <div className={cn("flex h-16 items-center border-b border-sidebar-border px-4", collapsed && "justify-center px-0")}>
          <Link to="/" className="min-w-0">
            <Logo compact={collapsed} />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-6">
          <NavLinks collapsed={collapsed} onConstruction={setConstructionModule} can={can} canSee={canSee} />
        </div>
        <div className="mt-auto border-t border-sidebar-border p-3 space-y-2">
          <GuideButton collapsed={collapsed} onGuideClick={() => setGuideOpen(true)} onHelpClick={() => { void navigate({ to: "/aide" as never }); }} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button data-guide="profile" className={cn("flex min-h-12 w-full items-center gap-3 rounded-xl border border-sidebar-border/80 px-2.5 py-2 text-left transition-colors hover:bg-sidebar-accent", collapsed && "justify-center px-1")} aria-label="Ouvrir le menu du compte">
                <Avatar className="size-9 shrink-0"><AvatarImage src={user?.photo} alt="" /><AvatarFallback>{(user?.name ?? "AR").slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                {!collapsed && <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-sidebar-foreground">{user?.name ?? "Utilisateur"}</span><span className="block truncate text-xs text-muted-foreground">{user?.role ?? "Compte"}</span></span>}
                {!collapsed && <ChevronsRight className="size-4 shrink-0 text-muted-foreground" />}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="mb-2 w-60">
              <DropdownMenuLabel className="pb-0 text-sm font-medium">{user?.name}</DropdownMenuLabel>
              <DropdownMenuLabel className="pt-0 text-xs font-normal text-muted-foreground">{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate({ to: "/profil" })}><UserCog className="size-4" /> Mon profil</DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ to: "/parametres" })}><Settings className="size-4" /> Paramètres</DropdownMenuItem>
              <DropdownMenuItem onClick={() => { signOut(); navigate({ to: "/login", replace: true }); }}><LogOut className="size-4" /> Se déconnecter</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button onClick={() => setCollapsed((v) => !v)} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground">
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}{!collapsed && "Réduire"}
          </button>
        </div>
      </aside>}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="flex min-h-16 w-full items-center justify-between gap-3 px-3 pb-2 sm:gap-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" className="mt-1 size-11 shrink-0 lg:hidden" aria-label="Ouvrir le menu">
                    <Menu className="size-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  className="m-2 flex w-[min(300px,calc(100vw-1rem))] flex-col rounded-2xl border border-sidebar-border bg-sidebar p-0 text-sidebar-foreground shadow-2xl [&>button]:hidden"
                >
                  <SheetTitle className="sr-only">Navigation</SheetTitle>
                  <div className="flex min-h-[calc(4.5rem+env(safe-area-inset-top))] shrink-0 items-center justify-between border-b border-sidebar-border px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
                    <Logo />
                    <SheetClose asChild>
                      <Button variant="ghost" size="icon" className="size-8" aria-label="Fermer le menu">
                        <X className="size-5" />
                      </Button>
                    </SheetClose>
                  </div>
                  <div className="flex-1 overflow-y-auto px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6">
                    <NavLinks
                      collapsed={false}
                      collapsible
                      onNavigate={() => setMobileOpen(false)}
                      onConstruction={setConstructionModule}
                      can={can}
                      canSee={canSee}
                    />
                    <div className="mt-auto border-t border-sidebar-border pt-3">
                      <GuideButton collapsed={false} onGuideClick={() => setGuideOpen(true)} onHelpClick={() => { setMobileOpen(false); void navigate({ to: "/aide" as never }); }} />
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button data-guide="profile" className="mt-2 flex min-h-14 w-full items-center gap-3 rounded-xl border border-sidebar-border/80 px-3 py-2 text-left">
                            <Avatar className="size-10 shrink-0"><AvatarImage src={user?.photo} alt="" /><AvatarFallback>{(user?.name ?? "AR").slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{user?.name ?? "Utilisateur"}</span><span className="block truncate text-xs text-muted-foreground">{user?.role ?? "Compte"}</span></span>
                            <ChevronsRight className="size-4 text-muted-foreground" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" side="top" className="w-60">
                          <DropdownMenuLabel className="pb-0 text-sm font-medium">{user?.name}</DropdownMenuLabel>
                          <DropdownMenuLabel className="pt-0 text-xs font-normal text-muted-foreground">{user?.email}</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => { setMobileOpen(false); navigate({ to: "/profil" }); }}><UserCog className="size-4" /> Mon profil</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => { setMobileOpen(false); navigate({ to: "/parametres" }); }}><Settings className="size-4" /> Paramètres</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => { setMobileOpen(false); signOut(); navigate({ to: "/login", replace: true }); }}><LogOut className="size-4" /> Se déconnecter</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </SheetContent>
              </Sheet>

              <div className="min-w-0">
                <p className="font-mono text-[0.62rem] uppercase tracking-[0.12em] text-muted-foreground">Architectural Intelligence</p>
                <p className="truncate text-sm font-semibold">{current?.label ?? "ArchiPoint"}</p>
              </div>

              <button
                data-guide="search"
                onClick={() => setPaletteOpen(true)}
                className="ml-1 hidden h-10 w-full max-w-sm items-center gap-2 rounded-lg border border-border bg-card px-3 text-left text-sm text-muted-foreground transition-colors hover:border-primary/30 lg:flex"
              >
                <Search className="size-4 shrink-0" />
                <span className="truncate">Rechercher un employé, un chantier…</span>
                <kbd className="ml-auto shrink-0 rounded border border-border px-1.5 py-0.5 text-[0.65rem]">⌘K</kbd>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3 [&>button]:min-h-10 [&>button]:min-w-10 [&>a]:min-h-10 [&>a]:min-w-10">
              <Button type="button" variant="outline" size="sm" onClick={toggleDisplayMode} className="h-9 gap-1.5 px-2.5" aria-label={dumbMode ? "Activer Full Mode" : "Activer Dumb Mode"} title={dumbMode ? "Revenir à Full Mode" : "Passer en Dumb Mode"}>{dumbMode ? <PanelsTopLeft className="size-4"/> : <Focus className="size-4"/>}<span className="hidden text-xs sm:inline">{dumbMode ? "Full Mode" : "Dumb Mode"}</span></Button>
              <Button
                data-guide="search"
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label="Recherche"
                onClick={() => setPaletteOpen(true)}
              >
                <Search className="size-5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => { setPaletteOpen(false); setArchiAiOpen(true); }}
                className="h-9 gap-1.5 border-primary/20 bg-primary/[0.04] px-2.5 text-primary hover:bg-primary/10 hover:text-primary"
                aria-label="Ouvrir Archi IA"
                title="Archi IA — Ctrl + Shift + Espace"
              >
                <BrainCircuit className="size-4" />
                <span className="text-xs font-medium">Orb</span>
              </Button>
              <Button type="button" variant="outline" size="sm" data-theme-toggle onClick={(event) => toggle(event.currentTarget)} aria-label={theme === "dark" ? "Activer le thème clair" : "Activer le thème sombre"} title={theme === "dark" ? "Passer en mode clair" : "Passer en mode sombre"} className="h-9 gap-2 rounded-full border-border/80 bg-card/70 px-3 shadow-sm transition-all hover:border-primary/40 hover:bg-primary/5">
                {theme === "dark" ? <Sun className="size-4 text-amber-500" /> : <Moon className="size-4 text-indigo-500" />}
                <span className="hidden text-xs font-medium sm:inline">{theme === "dark" ? "Clair" : "Sombre"}</span>
              </Button>
              <Link
                data-guide="notifications"
                to="/notifications"
                className="relative inline-flex size-9 items-center justify-center rounded-md text-foreground transition-colors hover:bg-secondary"
                aria-label={unreadAlerts > 0 ? `Notifications (${unreadAlerts} non lues)` : "Notifications"}
              >
                <Bell className="size-5" />
                {unreadAlerts > 0 && <span className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.6rem] font-semibold leading-4 text-destructive-foreground">{unreadAlerts > 9 ? "9+" : unreadAlerts}</span>}
              </Link>


            </div>
          </div>
        </header>

        <main className={cn("mx-auto w-full flex-1 px-4 pt-6 sm:px-6 sm:pt-8", dumbMode ? "max-w-4xl pb-10" : "max-w-[1440px] pb-24 lg:pb-8")}>{children}</main>

        <footer className={cn("border-t border-border px-4 py-6 text-center text-xs text-muted-foreground sm:px-6", dumbMode && "hidden")}>
          <div>ArchiPoint — plateforme centrale des projets, des équipes et des opérations · by Archimed</div>
          <nav className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1" aria-label="Informations légales">
            <Link to="/mentions-legales" className="underline-offset-4 hover:text-foreground hover:underline">Mentions légales</Link>
            <Link to="/confidentialite" className="underline-offset-4 hover:text-foreground hover:underline">Données personnelles</Link>
            <Link to="/cgu" className="underline-offset-4 hover:text-foreground hover:underline">CGU</Link>
            <Link to="/cookies" className="underline-offset-4 hover:text-foreground hover:underline">Cookies</Link>
            
          </nav>
        </footer>
      </div>

      {!dumbMode && <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-background/95 px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden" aria-label="Navigation principale">
        {[
          { to: "/projets", label: "Projets", icon: FolderKanban, module: "projets" as ModuleKey },
          { to: "/presences", label: "Présence", icon: ClipboardList, module: "presences" as ModuleKey },
          { to: "/taches", label: "Tâches", icon: KanbanSquare, module: "taches" as ModuleKey },
        ].filter((item) => canSee(item.module)).map((item) => {
          const active = pathname.startsWith(item.to);
          return (
            <Link key={item.to} to={item.to} className={cn("flex min-h-11 flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium transition-colors", active ? "text-primary" : "text-muted-foreground hover:text-foreground")} aria-current={active ? "page" : undefined}>
              <item.icon className="size-5" strokeWidth={active ? 2.2 : 1.75} />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button type="button" onClick={() => setMobileOpen(true)} className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground" aria-label="Ouvrir les autres modules">
          <Menu className="size-5" strokeWidth={1.75} />
          <span>Plus</span>
        </button>
      </nav>}

      <InteractiveGuide uid={user?.uid} forceOpen={guideOpen} onClose={() => setGuideOpen(false)} />
      <GlobalJsonImport />

      {archiAiOpen && (
        <ArchiAI
          minThinkMs={2200}
          renderAnswer={(answer, _question, onStructuredSubmit, helpers) => answer ? (
            <ArchiAIResults
              text={answer}
              onSubmit={onStructuredSubmit}
              onAsk={helpers.ask}
              live={helpers.live}
              onNavigate={(to) => { setArchiAiOpen(false); void navigate({ to: to as never }); }}
            />
          ) : null}
          onClose={() => setArchiAiOpen(false)}
          onSubmit={async (prompt) => {
            const command = prompt.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
            const openSettings = /\b(parametres|reglages|configuration)\b/.test(command);
            const orbSettings = /\b(orb|couleur de l orb|couleur orb|forme de l orb|anneau orbital)\b/.test(command);
            const themeRequest = /\b(mode sombre|theme sombre|en sombre|dark mode)\b/.test(command)
              ? "dark" : /\b(mode clair|theme clair|en clair|light mode)\b/.test(command) ? "light" : null;
            const isThemeAction = /\b(active|active le|passe|passer|mets|met|change|basculer|activer)\b/.test(command) && themeRequest;
            // Une question sur les données (« affiche les tâches restantes ») est traitée par Archi, pas par la navigation.
            const isDataQuestion = /\b(restantes?|restants?|retards?|etat|avancement|budget|combien|quels?|quelles?|liste|resume|statut|qui|equipe)\b/.test(command);
            const mentionsModule = /\b(chantiers?|projets?|taches?|presences?|employes?|calendrier|rapports?|notifications?)\b/.test(command);
            const paletteMatch = command.match(/\b(archi red|rouge|nebuleuse|nebula|bleu cosmique|cosmic blue|or solaire|solar gold|emeraude|emerald|blanc polaire|polar white)\b/);
            if (isThemeAction && themeRequest) {
              if (theme !== themeRequest) toggle();
              pendingArchiPlan.current = null;
              return "Le thème " + (themeRequest === "dark" ? "sombre" : "clair") + " est maintenant activé.";
            }
            if (paletteMatch && /\b(orb|couleur|palette)\b/.test(command)) {
              const palettes: Record<string, "archi-red" | "nebula" | "cosmic-blue" | "solar-gold" | "emerald" | "polar-white"> = {
                "archi red":"archi-red", "rouge":"archi-red", "nebuleuse":"nebula", "nebula":"nebula",
                "bleu cosmique":"cosmic-blue", "cosmic blue":"cosmic-blue", "or solaire":"solar-gold",
                "solar gold":"solar-gold", "emeraude":"emerald", "emerald":"emerald",
                "blanc polaire":"polar-white", "polar white":"polar-white"
              };
              const chosenPalette = palettes[paletteMatch[0]];
              if (chosenPalette) updateSettings({ orbPalette: chosenPalette });
              pendingArchiPlan.current = null;
              return "La palette de l’Orb a été changée. Tu peux aussi retrouver toutes ses options dans Paramètres, section Orb.";
            }
            if (openSettings || orbSettings || (!mentionsModule && /\b(ou se trouve|ou trouver|comment acceder|ouvrir)\b/.test(command))) {
              pendingArchiPlan.current = null;
              setArchiAiOpen(false);
              await navigate({ to: "/parametres", ...(orbSettings ? { hash: "orb-settings" } : {}) });
              return "Je t’ouvre les paramètres" + (orbSettings ? ", directement sur la section Orb." : ".");
            }
            if (/\b(dashboard|tableau de bord)\b/.test(command) && /\b(ouvrir|emmene|aller|affiche|montre)\b/.test(command)) {
              pendingArchiPlan.current = null;
              setArchiAiOpen(false);
              await navigate({ to: "/" });
              return "Je t’ouvre le tableau de bord.";
            }
            if (!isDataQuestion && /\b(chantiers|projets|taches|presences|employes|calendrier|rapports|notifications)\b/.test(command) && /\b(ouvrir|emmene|aller|affiche|montre|acceder)\b/.test(command)) {
              const routes: Array<[RegExp, string]> = [
                [/\b(chantiers)\b/, "/chantiers"], [/\b(projets)\b/, "/projets"], [/\b(taches)\b/, "/taches"],
                [/\b(presences)\b/, "/presences"], [/\b(employes)\b/, "/employes"], [/\b(calendrier)\b/, "/calendrier"],
                [/\b(rapports)\b/, "/rapports"], [/\b(notifications)\b/, "/notifications"]
              ];
              const destination = routes.find(([pattern]) => pattern.test(command))?.[1];
              if (destination) {
                pendingArchiPlan.current = null;
                setArchiAiOpen(false);
                await navigate({ to: destination as never });
                return "Je t’ouvre le module demandé.";
              }
            }
            if (/^\s*confirmer\s*$/i.test(prompt) && pendingArchiPlan.current) {
              const plan = pendingArchiPlan.current;
              pendingArchiPlan.current = null;
              return executeArchiAI(plan);
            }
            pendingArchiPlan.current = null;
            const prepared = await prepareArchiAI(prompt);
            pendingArchiPlan.current = prepared.plan;
            return prepared.text;
          }}
          demoQuestions={[
            "Quels sont les chantiers et projets actifs ?",
            "Quelles tâches restent à terminer ?",
            "Où en est mon budget ?",
            "Crée une tâche pour un projet existant.",
          ]}
        />
      )}

      <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <CommandInput placeholder="Naviguer vers…" />
        <CommandList>
          <CommandEmpty>Aucun résultat.</CommandEmpty>
          {NAV.map((group) => (
            <CommandGroup key={group.group} heading={group.group}>
              {group.items
                .filter((item) => canSee(item.module) && (!item.permission || can(item.permission)))
                .map((item) => (
                <CommandItem
                  key={item.to}
                  value={`${group.group} ${item.label}`}
                  onSelect={() => {
                    setPaletteOpen(false);
                    if (item.construction) {
                      setConstructionModule(item.label);
                    } else {
                      navigate({ to: item.to });
                    }
                  }}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>

      <CommandDialog open={Boolean(constructionModule)} onOpenChange={(open) => !open && setConstructionModule(null)}>
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Construction className="size-7" />
          </div>
          <p className="text-[0.65rem] uppercase tracking-[0.22em] text-muted-foreground">
            {constructionModule}
          </p>
          <h2 className="mt-2 text-xl font-semibold">Module en construction</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
            On est encore en train de couler les fondations. 🏗️
            <br />
            Le module sera ouvert dès que les plans seront validés, les murs montés et les finitions terminées.
          </p>
        </div>
      </CommandDialog>
    </div>
  );
}
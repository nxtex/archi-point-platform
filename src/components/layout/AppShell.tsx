import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Construction,
  CalendarOff,
  ChartNoAxesCombined,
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
  BrainCircuit,
  Settings,
  Sun,
  Upload,
  UserCog,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useEmployees, useProjects, useTasks } from "@/data/hooks";
import { useManagedSites } from "@/data/siteActions";
import { matches } from "@/lib/search";

import ArchiAI from "@/components/ai/ArchiAI";
import { ArchiSiteResults } from "@/components/ai/ArchiSiteResults";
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
import { useAuth } from "@/lib/auth";
import type { ModuleKey } from "@/lib/access";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; icon: typeof Gauge; module: ModuleKey; permission?: string; construction?: boolean };

const NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "Pilotage",
    items: [
      { to: "/", label: "Dashboard", icon: Gauge, module: "dashboard" },
      { to: "/rapports", label: "Rapports", icon: FileBarChart2, module: "rapports" },
      { to: "/contributions", label: "Contributions", icon: ChartNoAxesCombined, module: "contributions" },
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
}: {
  collapsed: boolean;
  onNavigate?: () => void;
  onConstruction?: (label: string) => void;
  can: (permission: string) => boolean;
  canSee: (module: ModuleKey) => boolean;
}) {
  const groups = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => canSee(item.module) && (!item.permission || can(item.permission))),
  })).filter((group) => group.items.length > 0);

  return (
    <nav className="space-y-6">
      {groups.map((group) => (
        <div key={group.group}>
          {!collapsed && (
            <p className="px-3 pb-2 text-[0.62rem] uppercase tracking-[0.22em] text-muted-foreground">
              {group.group}
            </p>
          )}
          <ul className="space-y-0.5">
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
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [archiAiOpen, setArchiAiOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [constructionModule, setConstructionModule] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const { user, setRole, signOut, can, canSee } = useAuth();
  const { data: searchEmployees = [] } = useEmployees();
  const { data: searchSites = [] } = useManagedSites();
  const { data: searchProjects = [] } = useProjects();
  const { data: searchTasks = [] } = useTasks();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const current = ALL_ITEMS.find((i) => (i.to === "/" ? pathname === "/" : pathname.startsWith(i.to)));
  const query = searchQuery.trim();
  const visibleNavItems = ALL_ITEMS.filter((item) => canSee(item.module) && (!item.permission || can(item.permission)));
  const quickItems = visibleNavItems.filter((item) => ["/chantiers", "/projets", "/taches", "/employes", "/calendrier", "/presences"].includes(item.to)).slice(0, 6);
  const navResults = query
    ? NAV.map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          canSee(item.module) && (!item.permission || can(item.permission)) && matches(query, group.group, item.label, item.to),
        ),
      })).filter((group) => group.items.length > 0)
    : [];
  const employeeResults = query && canSee("employes")
    ? searchEmployees.filter((employee) => matches(query, employee.firstName, employee.lastName, employee.role, employee.email, employee.site, employee.employeeNumber)).slice(0, 5)
    : [];
  const siteResults = query && canSee("chantiers")
    ? searchSites.filter((site) => matches(query, site.name, site.city, site.country, site.manager, site.status, site.priority, site.team?.join(" ") ?? "")).slice(0, 5)
    : [];
  const projectResults = query && canSee("projets")
    ? searchProjects.filter((project) => matches(query, project.name, project.location, project.client, project.owner, project.manager, project.code, project.status, project.priority)).slice(0, 5)
    : [];
  const projectNameById = new Map(searchProjects.map((project) => [project.id, project.name]));
  const taskResults = query && canSee("taches")
    ? searchTasks.filter((task) => matches(query, task.title, task.assignee, task.project, projectNameById.get(task.projectId ?? ""), task.column, task.priority, task.tags?.join(" ") ?? "")).slice(0, 5)
    : [];
  const closeSearch = () => {
    setPaletteOpen(false);
    setSearchQuery("");
  };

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
      // Ignore held-key repeats and IME composition.
      if (e.repeat || e.isComposing) return;
      const modifier = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const isSpace = e.code === "Space" || e.key === " " || e.key === "Spacebar";

      // Support both Ctrl and Command on Mac/Windows/Linux, and listen in capture
      // phase so focused inputs/components cannot swallow the global shortcut.
      const archiAiShortcut =
        isSpace && e.shiftKey && (e.ctrlKey || e.metaKey) && !e.altKey;
      if (archiAiShortcut) {
        e.preventDefault();
        e.stopPropagation();
        setPaletteOpen(false);
        setArchiAiOpen((open) => !open);
        return;
      }

      // Keep the existing Cmd/Ctrl + K global search shortcut unchanged.
      if (modifier && !e.shiftKey && key === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }

      if (key === "escape") {
        setArchiAiOpen(false);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <div className="flex min-h-screen w-full bg-background">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-300 lg:flex",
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
        <div className="border-t border-sidebar-border p-3 space-y-1">
          <GuideButton
            collapsed={collapsed}
            onGuideClick={() => setGuideOpen(true)}
            onHelpClick={() => { void navigate({ to: "/aide" as never }); }}
          />
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            {!collapsed && "Réduire"}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 pb-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" className="mt-1 lg:hidden" aria-label="Ouvrir le menu">
                    <Menu className="size-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  className="m-2 flex w-[min(300px,calc(100vw-1rem))] flex-col rounded-2xl border border-sidebar-border bg-sidebar p-0 shadow-2xl [&>button]:hidden"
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
                      onNavigate={() => setMobileOpen(false)}
                      onConstruction={setConstructionModule}
                      can={can}
                      canSee={canSee}
                    />
                    <div className="border-t border-sidebar-border pt-3">
                      <GuideButton
                        collapsed={false}
                        onGuideClick={() => setGuideOpen(true)}
                        onHelpClick={() => {
                          setMobileOpen(false);
                          void navigate({ to: "/aide" as never });
                        }}
                      />
                    </div>
                    <div className="h-6" />
                  </div>
                </SheetContent>
              </Sheet>

              <div className="min-w-0">
                <p className="text-[0.62rem] uppercase tracking-[0.22em] text-muted-foreground">Archimed</p>
                <p className="truncate text-sm font-medium">{current?.label ?? "ArchiPoint."}</p>
              </div>

              <button
                data-guide="search"
                onClick={() => setPaletteOpen(true)}
                className="ml-4 hidden h-9 w-full max-w-sm items-center gap-2 rounded-lg border border-border bg-card px-3 text-left text-sm text-muted-foreground transition-colors hover:border-primary/30 md:flex"
              >
                <BrainCircuit className="size-4 shrink-0" />
                <span className="truncate">Rechercher un employé, un chantier…</span>
                <kbd className="ml-auto shrink-0 rounded border border-border px-1.5 py-0.5 text-[0.65rem]">⌘K</kbd>
              </button>
              <Button
                type="button"
                variant="outline"
                onClick={() => { setPaletteOpen(false); setArchiAiOpen(true); }}
                className="ml-1 hidden h-9 gap-2 border-primary/20 bg-primary/[0.04] px-3 text-sm text-primary shadow-none transition-colors hover:border-primary/35 hover:bg-primary/10 hover:text-primary md:inline-flex"
                aria-label="Ouvrir Archi IA"
                title="Ouvrir Archi IA (Ctrl + Shift + Espace)"
              >
                <BrainCircuit className="size-4" />
                <span>IA</span>
              </Button>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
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
                variant="outline"
                className="h-9 gap-1.5 border-primary/20 bg-primary/[0.04] px-2.5 text-primary hover:bg-primary/10 hover:text-primary md:hidden"
                aria-label="Ouvrir Archi IA"
                title="Archi IA — Ctrl + Shift + Espace"
                onClick={() => { setPaletteOpen(false); setArchiAiOpen(true); }}
              >
                <BrainCircuit className="size-4" />
                <span className="text-xs font-medium">IA</span>
              </Button>
              <Button variant="ghost" size="icon" onClick={toggle} aria-label="Basculer le thème">
                {theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
              </Button>
              <Link
                data-guide="notifications"
                to="/notifications"
                className="relative inline-flex size-9 items-center justify-center rounded-md text-foreground transition-colors hover:bg-secondary"
                aria-label="Notifications"
              >
                <Bell className="size-5" />
                <span className="absolute right-2 top-2 size-1.5 rounded-full bg-destructive" />
              </Link>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button data-guide="profile" className="ml-1 flex items-center gap-2 rounded-full border border-border py-1 pl-1 pr-3 transition-colors hover:border-primary/30">
                    <Avatar className="size-7">
                      <AvatarImage src={user?.photo} alt="" />
                      <AvatarFallback>{(user?.name ?? "AR").slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span className="hidden text-xs sm:block">{user?.role ?? "Invité"}</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="pb-0 text-sm font-medium">{user?.name}</DropdownMenuLabel>
                  <DropdownMenuLabel className="pt-0 text-xs font-normal text-muted-foreground">
                    {user?.email}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    Rôle : {user?.role}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate({ to: "/profil" })}>
                    <UserCog className="size-4" /> Mon profil
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate({ to: "/parametres" })}>
                    <Settings className="size-4" /> Paramètres
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      signOut();
                      navigate({ to: "/login", replace: true });
                    }}
                  >
                    <LogOut className="size-4" /> Se déconnecter
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-8 sm:px-6 lg:px-10">{children}</main>

        <footer className="border-t border-border px-4 py-6 text-center text-xs text-muted-foreground sm:px-6">
          <div>ArchiPoint. — plateforme de gestion des présences et des projets · by Archimed</div>
          <nav className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1" aria-label="Informations légales">
            <Link to="/mentions-legales" className="underline-offset-4 hover:text-foreground hover:underline">Mentions légales</Link>
            <Link to="/confidentialite" className="underline-offset-4 hover:text-foreground hover:underline">Données personnelles</Link>
            <Link to="/cgu" className="underline-offset-4 hover:text-foreground hover:underline">CGU</Link>
            <Link to="/cookies" className="underline-offset-4 hover:text-foreground hover:underline">Cookies</Link>
            
          </nav>
        </footer>
      </div>

      <InteractiveGuide uid={user?.uid} forceOpen={guideOpen} onClose={() => setGuideOpen(false)} />
      <GlobalJsonImport />

      {archiAiOpen && (
        <ArchiAI
          minThinkMs={2200}
          onClose={() => setArchiAiOpen(false)}
          onSubmit={(question) => "Recherche ArchiPoint : " + question.trim() + ". Résultats préparés à partir des données disponibles."}
          renderAnswer={(question) => <ArchiSiteResults question={question} />}
          demoQuestions={[
            "DEMO: Qui est présent au chantier d’Oran ?",
            "DEMO: Quelles tâches restent à terminer à Oran ?",
            "DEMO: Quelles tâches sont en retard à Oran ?",
            "DEMO: Quelles tâches sont prioritaires à Oran ?",
            "DEMO: Fais un bilan complet du chantier d’Oran.",
            "DEMO: Qui est présent au chantier d’Alger ?",
            "DEMO: Quelles tâches restent à terminer à Alger ?",
            "DEMO: Quelles tâches sont en retard à Alger ?",
            "DEMO: Quelles tâches sont critiques à Alger ?",
            "DEMO: Compare la présence et les tâches ouvertes à Alger.",
          ]}
        />
      )}

      <CommandDialog
        open={paletteOpen}
        onOpenChange={(open) => {
          setPaletteOpen(open);
          if (!open) setSearchQuery("");
        }}
        shouldFilter={false}
        contentClassName="sm:max-w-2xl border-border/70 bg-popover/95 shadow-2xl backdrop-blur-xl"
      >
        <div className="border-b border-border/70 bg-gradient-to-r from-primary/[0.08] via-transparent to-transparent px-4 pb-3 pt-4 sm:px-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="relative flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <span className="absolute inset-0 animate-pulse rounded-xl bg-primary/10" />
              <BrainCircuit className="relative size-4" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight">Recherche globale</p>
              <p className="text-xs text-muted-foreground">Une recherche pour retrouver toute l'information utile.</p>
            </div>
            <kbd className="ml-auto hidden rounded-md border border-border bg-background/80 px-2 py-1 text-[10px] text-muted-foreground sm:inline-flex">ESC</kbd>
          </div>
          <CommandInput
            value={searchQuery}
            onValueChange={setSearchQuery}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              const value = searchQuery.trim();
              if (!value.startsWith("{")) return;
              let parsed: unknown;
              try { parsed = JSON.parse(value); } catch { return; }
              if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
              const type = (parsed as { type?: unknown }).type;
              if (type !== "archipoint_import" && type !== "pilotage_emission_import" && !(typeof type === "string" && ["chantier", "projet", "tache", "employe", "presence", "conge", "evenement", "pilotage_emission"].includes(type))) return;
              event.preventDefault();
              window.dispatchEvent(new CustomEvent("archipoint:import-json", { detail: value }));
              closeSearch();
            }}
            placeholder="Recherche… ou colle un JSON puis Entrée"
            aria-label="Rechercher ou importer un JSON dans ArchiPoint"
            className="h-12 text-sm sm:text-base"
          />
        </div>
        <CommandList className="max-h-[min(62vh,520px)] px-2 py-2">
          <CommandEmpty>
            <div className="mx-auto flex max-w-xs flex-col items-center gap-2 px-4 py-5">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-secondary text-muted-foreground"><Search className="size-5" /></span>
              <span className="font-medium">{query ? "Aucun résultat trouvé" : "Commence ta recherche"}</span>
              <span className="text-xs leading-5 text-muted-foreground">{query ? "Essaie un nom, une ville, un responsable ou un autre mot-clé." : "Les personnes, chantiers, projets, tâches et pages apparaîtront ici."}</span>
            </div>
          </CommandEmpty>

          {!query && (
            <CommandGroup heading="Accès rapides">
              {quickItems.map((item) => (
                <CommandItem
                  key={item.to}
                  value={`quick ${item.label} ${item.to}`}
                  onSelect={() => {
                    closeSearch();
                    if (item.construction) setConstructionModule(item.label);
                    else navigate({ to: item.to });
                  }}
                  className="min-h-11 rounded-xl px-3"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-secondary/80"><item.icon className="size-4" /></span>
                  <span className="flex-1">{item.label}</span>
                  <ArrowRight className="size-3.5 text-muted-foreground" />
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {navResults.map((group) => (
            <CommandGroup key={group.group} heading={group.group}>
              {group.items.map((item) => (
                <CommandItem
                  key={item.to}
                  value={`page ${group.group} ${item.label} ${item.to}`}
                  onSelect={() => {
                    closeSearch();
                    if (item.construction) setConstructionModule(item.label);
                    else navigate({ to: item.to });
                  }}
                  className="min-h-11 rounded-xl px-3"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-secondary/80"><item.icon className="size-4" /></span>
                  <span className="flex-1">{item.label}</span>
                  <ArrowRight className="size-3.5 text-muted-foreground" />
                </CommandItem>
              ))}
            </CommandGroup>
          ))}

          {employeeResults.length > 0 && (
            <CommandGroup heading={`Employés · ${employeeResults.length}`}>
              {employeeResults.map((employee) => (
                <CommandItem key={employee.id} value={`employee ${employee.firstName} ${employee.lastName} ${employee.role} ${employee.email} ${employee.site}`} onSelect={() => { closeSearch(); navigate({ to: "/employes" }); }} className="min-h-12 rounded-xl px-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{`${employee.firstName[0] ?? ""}${employee.lastName[0] ?? ""}`}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{employee.firstName} {employee.lastName}</span>
                    <span className="block truncate text-xs text-muted-foreground">{employee.role}{employee.site ? ` · ${employee.site}` : ""}</span>
                  </span>
                  <ArrowRight className="size-3.5 text-muted-foreground" />
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {siteResults.length > 0 && (
            <CommandGroup heading={`Chantiers · ${siteResults.length}`}>
              {siteResults.map((site) => (
                <CommandItem key={site.id} value={`site ${site.name} ${site.city} ${site.country} ${site.manager} ${site.status} ${site.priority}`} onSelect={() => { closeSearch(); navigate({ to: "/chantiers" }); }} className="min-h-12 rounded-xl px-3">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><HardHat className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{site.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[site.city, site.country, site.manager].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="hidden rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground sm:inline-flex">{site.status === "active" ? "Actif" : site.status === "study" ? "Étude" : site.status === "paused" ? "En pause" : "Livré"}</span>
                  <ArrowRight className="size-3.5 text-muted-foreground" />
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {projectResults.length > 0 && (
            <CommandGroup heading={`Projets · ${projectResults.length}`}>
              {projectResults.map((project) => (
                <CommandItem key={project.id} value={`project ${project.name} ${project.location} ${project.client} ${project.manager} ${project.status} ${project.code}`} onSelect={() => { closeSearch(); navigate({ to: "/projets" }); }} className="min-h-12 rounded-xl px-3">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600"><FolderKanban className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{project.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[project.location, project.client, project.manager].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="hidden rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground sm:inline-flex">{project.status}</span>
                  <ArrowRight className="size-3.5 text-muted-foreground" />
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {taskResults.length > 0 && (
            <CommandGroup heading={`Tâches · ${taskResults.length}`}>
              {taskResults.map((task) => (
                <CommandItem key={task.id} value={`task ${task.title} ${task.assignee} ${task.column} ${task.priority} ${task.tags?.join(" ") ?? ""}`} onSelect={() => { closeSearch(); navigate({ to: "/taches" }); }} className="min-h-12 rounded-xl px-3">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600"><KanbanSquare className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{task.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[task.assignee, projectNameById.get(task.projectId ?? "") ?? task.project, task.dueAt].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="hidden rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground sm:inline-flex">{task.column === "todo" ? "À faire" : task.column === "doing" ? "En cours" : task.column === "review" ? "À vérifier" : "Terminée"}</span>
                  <ArrowRight className="size-3.5 text-muted-foreground" />
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/70 bg-secondary/20 px-4 py-2.5 text-[10px] text-muted-foreground sm:px-5">
          <span className="inline-flex items-center gap-1.5"><kbd className="rounded border border-border bg-background px-1.5 py-0.5">↑</kbd><kbd className="rounded border border-border bg-background px-1.5 py-0.5">↓</kbd> Naviguer</span>
          <span className="inline-flex items-center gap-1.5"><kbd className="rounded border border-border bg-background px-1.5 py-0.5">↵</kbd> Ouvrir</span>
          <span className="ml-auto hidden sm:inline-flex">⌘K / Ctrl K</span>
        </div>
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
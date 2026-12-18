import { createFileRoute, Link } from "@tanstack/react-router";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import DumbDashboard from "@/components/dashboard/DumbDashboard";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Gauge,
  Timer,
  UserMinus,
  Users,
  Building2,
  FolderKanban,
  ListChecks,
  CalendarDays,
  MapPin,
  Activity,
  ClipboardList,
} from "lucide-react";

import { EmptyState, KpiCard, Panel, PriorityTag, Progress, QuickLink, StatusBadge, TableSkeleton } from "@/components/kit";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ARCHI_IMAGES, initials, todayKey as getTodayKey } from "@/data/demo";
import { useAlerts, useAttendance, useDashboard, useEmployees, useProjects, useSites, useTasks, useLeaves } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { greetingFor } from "@/lib/greeting";

const PointsMap = lazy(() => import("@/components/map/PointsMap"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — ArchiPoint by Archimed" },
      {
        name: "description",
        content:
          "Pilotage des présences, heures, alertes RH et performance des équipes du bureau d'études Archimed.",
      },
      { property: "og:title", content: "Dashboard — ArchiPoint" },
      { property: "og:description", content: "KPIs de présence, heures mensuelles et alertes RH en un coup d'œil." },
      { property: "og:url", content: "/" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: Dashboard,
});

const CHART_COLORS = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)", "var(--color-chart-5)"];

function ChartTooltip() {
  return (
    <Tooltip
      contentStyle={{
        background: "var(--color-popover)",
        border: "1px solid var(--color-border)",
        borderRadius: "0.6rem",
        fontSize: "0.75rem",
        color: "var(--color-popover-foreground)",
      }}
    />
  );
}

function Dashboard() {
  const { data: metrics, isLoading } = useDashboard();
  const { data: employees } = useEmployees();
  const { data: attendance } = useAttendance();
  const { data: alerts } = useAlerts();
  const { data: projects } = useProjects();
  const { data: tasks } = useTasks();
  const { data: sites } = useSites();
  const { data: leaves } = useLeaves();
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => setMapReady(true), []);
  const { user, scope, canSee } = useAuth();
  const [dumbMode, setDumbMode] = useState(false);
  useEffect(() => { const sync = () => setDumbMode(window.localStorage.getItem("archipoint:display-mode") === "dumb"); sync(); window.addEventListener("archipoint:display-mode", sync); return () => window.removeEventListener("archipoint:display-mode", sync); }, []);
  const personal = scope === "self";
  const firstName = (user?.name ?? "").split(" ")[0] || "";
  const greeting = useMemo(() => greetingFor(), []);

  const latest = (attendance ?? []).slice(0, 6);
  const todayKey = getTodayKey();
  const gpsToday = (attendance ?? []).filter((row) => row.date === todayKey && typeof row.latitude === "number" && typeof row.longitude === "number");
  const projectStatus = [
    { name: "Cadrage", value: (projects ?? []).filter((p) => p.status === "cadrage").length },
    { name: "Conception", value: (projects ?? []).filter((p) => p.status === "conception").length },
    { name: "Exécution", value: (projects ?? []).filter((p) => p.status === "exécution").length },
    { name: "Livré", value: (projects ?? []).filter((p) => p.status === "livré").length },
  ].filter((item) => item.value > 0);
  const projectProgress = (projects ?? []).slice(0, 8).map((p) => ({ name: p.name, avancement: p.progress }));
  const globalProjectProgress = projects?.length ? Math.round((projects as ReadonlyArray<{ progress: number }>).reduce<number>((sum, p) => sum + p.progress, 0) / projects.length) : 0;
  const openTasks = (tasks ?? []).filter((task) => task.column !== "done");
  const overdueTasks = openTasks.filter((task) => task.dueAt && task.dueAt < todayKey);
  const pendingLeaves = (leaves ?? []).filter((leave) => leave.status === "en attente");
  const mapPoints = gpsToday.length
    ? gpsToday.map((row) => {
        const employee = employees?.find((item) => item.id === row.employeeId);
        return { id: row.id, label: employee ? employee.firstName + " " + employee.lastName : "Pointage", sublabel: row.site + " · " + (row.checkIn ?? "Pointage GPS"), lat: row.latitude!, lng: row.longitude!, accent: true };
      })
    : (sites ?? []).filter((site) => Number.isFinite(site.lat) && Number.isFinite(site.lng) && (site.lat !== 0 || site.lng !== 0)).map((site) => ({ id: site.id, label: site.name, sublabel: site.city + ", " + site.country + " · localisation du chantier", lat: site.lat, lng: site.lng, radius: site.radius, accent: true }));
  // Ne pas afficher les taux préremplis des fiches employés : le classement
  // repose uniquement sur les pointages réellement observés sur la période.
  const top = (metrics?.employeeRates ?? [])
    .filter((entry) => entry.rate !== null)
    .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0))
    .slice(0, 5)
    .flatMap((entry) => {
      const employee = (employees ?? []).find((item) => item.id === entry.employeeId);
      return employee ? [{ ...employee, attendanceRate: entry.rate ?? 0, presentDays: entry.presentDays, observedDays: entry.observedDays }] : [];
    });

  if (dumbMode) return <DumbDashboard />;

  return (
    <DashboardLayout>
      <section className="surface-panel relative overflow-hidden">
        <img
          src={ARCHI_IMAGES.plans}
          alt="Plans d'architecte et maquette posés sur une table de travail"
          className="absolute inset-0 size-full object-cover opacity-[0.14]"
          width={1200}
          height={600}
          loading="lazy"
        />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:p-10">
          <div className="min-w-0">
            <p className="text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground sm:text-[0.66rem] sm:tracking-[0.26em]">
              Pilotage · {new Date().toLocaleDateString("fr-FR", { dateStyle: "long" })}
            </p>
            <h1 className="text-display mt-2 text-[2rem] leading-[1.1] sm:mt-3 sm:text-5xl">
              {greeting.hello}{firstName ? ` ${firstName}` : ""}.
            </h1>
            <p className="mt-2 max-w-xl text-[0.85rem] leading-relaxed text-muted-foreground sm:mt-3 sm:text-sm">
              {greeting.note}{" "}
              {personal
                ? "Votre espace personnel réunit vos pointages, vos heures et votre taux de présence."
                : "Vue consolidée des équipes, des chantiers, des projets et des alertes opérationnelles Archimed."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-wrap">
            {canSee("imports") && (
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/imports">Importer</Link>
              </Button>
            )}
            {personal ? (
              <Button asChild className="min-h-11"><Link to="/presences">Pointer maintenant</Link></Button>
            ) : canSee("rapports") ? (
              <Button asChild className="min-h-11"><Link to="/rapports"><Download className="size-4" /> Rapport du mois</Link></Button>
            ) : null}
          </div>
        </div>
      </section>

      {!personal && <section className="grid grid-cols-2 gap-4 sm:gap-5 xl:grid-cols-4">
        <KpiCard label="Présents aujourd'hui" value={metrics?.present ?? 0} icon={Users} loading={isLoading} accent />
        <KpiCard label="Absents aujourd'hui" value={metrics?.absent ?? 0} icon={UserMinus} loading={isLoading} />
        <KpiCard label="Retards aujourd'hui" value={metrics?.late ?? 0} icon={Clock} loading={isLoading} />
        <KpiCard label="Présents justifiés" value={metrics?.justified ?? 0} icon={CheckCircle2} loading={isLoading} />
      </section>}
      {personal && <section className="grid grid-cols-2 gap-4 sm:gap-5 xl:grid-cols-4">
        <KpiCard label="Ma présence du jour" value={metrics?.present ?? 0} icon={Users} loading={isLoading} accent />
        <KpiCard label="Mes absences" value={metrics?.absent ?? 0} icon={UserMinus} loading={isLoading} />
        <KpiCard label="Mes retards" value={metrics?.late ?? 0} icon={Clock} loading={isLoading} />
        <KpiCard label="Mes absences justifiées" value={metrics?.justified ?? 0} icon={CheckCircle2} loading={isLoading} />
      </section>}

      {!personal && <section className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
        <KpiCard label="Employés actifs" value={metrics?.activeEmployees ?? 0} icon={Users} loading={isLoading} />
        <KpiCard label="Chantiers actifs" value={metrics?.activeSites ?? 0} icon={Building2} loading={isLoading} />
        <KpiCard label="Projets en cours" value={metrics?.activeProjects ?? 0} icon={FolderKanban} loading={isLoading} />
        <KpiCard label="Tâches ouvertes" value={metrics?.openTasks ?? 0} icon={ListChecks} loading={isLoading} />
      </section>}

      {personal && <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
        <KpiCard label="Mes heures du mois" value={metrics?.monthHours ?? 0} unit="h" icon={Timer} loading={isLoading} />
        <KpiCard label="Moyenne quotidienne" value={metrics?.dailyAverage ?? 0} unit="h / jour" icon={CalendarClock} loading={isLoading} />
        <KpiCard label="Mon taux de présence" value={`${metrics?.attendanceRate ?? 0} %`} icon={Gauge} loading={isLoading} />
      </section>}


      {!personal && (
        <div className="space-y-10 xl:space-y-12">
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:max-w-2xl">
            <KpiCard label="Chantiers en cours" value={(sites ?? []).filter((site) => site.status === "active").length} icon={MapPin} loading={!sites} />
            <KpiCard label="Avancement global" value={globalProjectProgress + "%"} icon={Activity} loading={!projects} />
          </section>
          <section className="grid gap-5 lg:grid-cols-[1.4fr_1fr_1fr]">
            <Panel title="Avancement des projets" description="Progression enregistrée sur les projets" actions={<Button asChild variant="ghost" size="sm"><Link to="/projets">Tous les projets ↗</Link></Button>} bodyClassName="p-3 pt-5">
              {!projects ? <Skeleton className="h-[240px] w-full" /> : projectProgress.length === 0 ? <EmptyState icon={FolderKanban} title="Aucun projet" description="Les projets apparaîtront ici après leur création." /> : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={projectProgress}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--color-muted-foreground)" fontSize={10} tickLine={false} axisLine={false} interval={0} angle={-12} textAnchor="end" height={55} />
                    <YAxis domain={[0, 100]} stroke="var(--color-muted-foreground)" fontSize={10} tickLine={false} axisLine={false} />
                    {ChartTooltip()}
                    <Bar dataKey="avancement" name="Avancement" fill="var(--color-chart-1)" radius={[5, 5, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Panel>
            <Panel title="Répartition des projets" description="Selon le statut actuel" bodyClassName="p-3 pt-5">
              {!projects ? <Skeleton className="h-[240px] w-full" /> : projectStatus.length === 0 ? <EmptyState icon={FolderKanban} title="Aucun projet" description="Aucune répartition disponible." /> : (
                <>
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart>
                      <Pie data={projectStatus} dataKey="value" nameKey="name" innerRadius={55} outerRadius={82} paddingAngle={3} stroke="var(--color-card)">
                        {projectStatus.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                      </Pie>
                      {ChartTooltip()}
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="grid grid-cols-2 gap-2 px-2">
                    {projectStatus.map((item, i) => <div key={item.name} className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{item.name}</span><strong className="text-foreground">{item.value}</strong></div>)}
                  </div>
                </>
              )}
            </Panel>
            <Panel title="Présences & activité" description="Synthèse des pointages du jour">
              <div className="space-y-4">
                <div><p className="text-3xl font-semibold tabular-nums">{metrics?.attendanceRate ?? 0}%</p><p className="text-xs text-muted-foreground">Taux de présence aujourd'hui</p></div>
                <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--color-chart-1)]" style={{ width: Math.min(metrics?.attendanceRate ?? 0, 100) + "%" }} /></div>
                {[
                  { label: "Présents", value: metrics?.present ?? 0, color: "bg-[var(--color-success)]" },
                  { label: "Absents", value: metrics?.absent ?? 0, color: "bg-[var(--color-destructive)]" },
                  { label: "Retards", value: metrics?.late ?? 0, color: "bg-[var(--color-warning)]" },
                  { label: "Justifiés", value: metrics?.justified ?? 0, color: "bg-muted-foreground" },
                ].map((item) => <div key={item.label} className="flex items-center justify-between border-b border-border pb-2 text-sm"><span className="flex items-center gap-2 text-muted-foreground"><span className={"size-2 rounded-full " + item.color} />{item.label}</span><strong className="tabular-nums">{item.value}</strong></div>)}
              </div>
            </Panel>
          </section>
          <section className="grid gap-5 lg:grid-cols-[1.1fr_1.1fr_0.8fr]">
            <Panel title="Sites suivis" description="Avancement et localisation" actions={<Button asChild variant="ghost" size="sm"><Link to="/chantiers">Voir les sites ↗</Link></Button>}>
              {!sites ? <TableSkeleton rows={3} cols={2} /> : sites.length === 0 ? <EmptyState icon={Building2} title="Aucun site suivi" description="Les chantiers apparaîtront ici." /> : <ul className="space-y-4">{sites.slice(0, 5).map((site) => <li key={site.id} className="flex items-center gap-3"><div className="size-11 shrink-0 overflow-hidden rounded-lg bg-muted"><img src={site.image} alt="" className="size-full object-cover" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{site.name}</p><p className="truncate text-xs text-muted-foreground">{site.city}, {site.country}</p><Progress value={site.progress} className="mt-2" /></div><span className="text-xs tabular-nums">{site.progress}%</span></li>)}</ul>}
            </Panel>
            <Panel title="Dernières présences" description="Historique des pointages" actions={<Button asChild variant="ghost" size="sm"><Link to="/presences">Tout voir ↗</Link></Button>}>
              {!attendance ? <TableSkeleton rows={3} cols={2} /> : latest.length === 0 ? <EmptyState icon={Clock} title="Aucun pointage récent" description="Les pointages enregistrés apparaîtront ici." /> : <ul className="divide-y divide-border">{latest.slice(0, 5).map((row) => { const employee = employees?.find((e) => e.id === row.employeeId); return <li key={row.id} className="flex items-center justify-between gap-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-medium">{employee ? employee.firstName + " " + employee.lastName : row.employeeId}</p><p className="truncate text-xs text-muted-foreground">{row.site} · {row.checkIn ?? "—"}</p></div><StatusBadge status={row.status} /></li>; })}</ul>}
            </Panel>
            <Panel title="À suivre" description="Tâches et alertes opérationnelles">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-3 text-sm"><span className="flex items-center gap-2 text-muted-foreground"><ClipboardList className="size-4" />Tâches ouvertes</span><strong>{openTasks.length}</strong></div>
                <div className="flex items-center justify-between border-b border-border pb-3 text-sm"><span className="flex items-center gap-2 text-muted-foreground"><CalendarDays className="size-4" />Congés en attente</span><strong>{pendingLeaves.length}</strong></div>
                <div className="flex items-center justify-between border-b border-border pb-3 text-sm"><span className="flex items-center gap-2 text-muted-foreground"><Clock className="size-4" />Tâches en retard</span><strong>{overdueTasks.length}</strong></div>
                <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-2 text-muted-foreground"><AlertTriangle className="size-4" />Alertes non lues</span><strong>{(alerts ?? []).filter((alert) => !alert.read).length}</strong></div>
                <Button asChild variant="ghost" size="sm" className="px-0"><Link to="/taches">Ouvrir les tâches ↗</Link></Button>
              </div>
            </Panel>
          </section>
          <Panel title="Carte des présences" description={gpsToday.length ? "Positions GPS enregistrées lors des pointages d'aujourd'hui." : "Aucun pointage GPS aujourd'hui : affichage des localisations de chantiers à titre de repère."} actions={<Button asChild variant="ghost" size="sm"><Link to="/presences">Gérer les présences ↗</Link></Button>} bodyClassName="p-0 overflow-hidden rounded-b-xl">
            {!mapReady || (!attendance && !sites) ? <Skeleton className="h-[360px] w-full" /> : mapPoints.length === 0 ? <div className="p-8"><EmptyState icon={MapPin} title="Aucune position disponible" description="Les positions GPS apparaîtront après les premiers pointages géolocalisés." /></div> : <Suspense fallback={<Skeleton className="h-[360px] w-full" />}><PointsMap points={mapPoints} height={360} /></Suspense>}
          </Panel>
        </div>
      )}

      <section className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Heures et présences" description="8 dernières semaines" bodyClassName="p-3 pt-5">
          {isLoading ? (
            <Skeleton className="h-[280px] w-full" />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={metrics?.weekly ?? []}>
                <defs>
                  <linearGradient id="hoursGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="label" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                {ChartTooltip()}
                <Area
                  type="monotone"
                  dataKey="heures"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2}
                  fill="url(#hoursGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Panel>

        <Panel title="Répartition des statuts" description="30 derniers jours" bodyClassName="p-3 pt-5">
          {isLoading ? (
            <Skeleton className="h-[280px] w-full" />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={metrics?.statusSplit ?? []}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={62}
                  outerRadius={98}
                  paddingAngle={2}
                  stroke="var(--color-card)"
                >
                  {(metrics?.statusSplit ?? []).map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                {ChartTooltip()}
              </PieChart>
            </ResponsiveContainer>
          )}
          <div className="mt-2 grid grid-cols-2 gap-2 px-2">
            {(metrics?.statusSplit ?? []).map((s, i) => (
              <div key={s.name} className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="size-2 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                {s.name}
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="À traiter" description="Tâches ouvertes et échéances" actions={<Button asChild variant="ghost" size="sm"><Link to="/taches">Tout voir</Link></Button>}>
          {!tasks ? (
            <TableSkeleton rows={5} cols={2} />
          ) : tasks.filter((t) => t.column !== "done").length === 0 ? (
            <EmptyState icon={CheckCircle2} title="Aucune tâche ouverte" description="Le tableau de tâches est à jour." />
          ) : (
            <ul className="space-y-3">
              {tasks.filter((t) => t.column !== "done").slice(0, 5).map((task) => (
                <li key={task.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                  <ListChecks className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{task.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">Échéance · {task.dueAt || "Non définie"}</p>
                  </div>
                  <PriorityTag priority={task.priority} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Synthèse opérationnelle" description="Points d'attention">
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div className="flex items-center gap-3"><CalendarDays className="size-4 text-muted-foreground" /><span className="text-sm">Congés en attente</span></div>
              <span className="text-sm font-semibold tabular-nums">{metrics?.pendingLeaves ?? 0}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div className="flex items-center gap-3"><Clock className="size-4 text-muted-foreground" /><span className="text-sm">Tâches en retard</span></div>
              <span className="text-sm font-semibold tabular-nums">{metrics?.overdueTasks ?? 0}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div className="flex items-center gap-3"><Gauge className="size-4 text-muted-foreground" /><span className="text-sm">Taux de présence</span></div>
              <span className="text-sm font-semibold tabular-nums">{metrics?.attendanceRate ?? 0} %</span>
            </div>
          </div>
        </Panel>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Panel title={personal ? "Mes derniers pointages" : "Dernières présences"} description={personal ? "Historique personnel" : "Flux consolidé"} actions={<Button asChild variant="ghost" size="sm"><Link to="/presences">Tout voir</Link></Button>}>
          {!attendance ? (
            <TableSkeleton rows={6} cols={4} />
          ) : (
            <ul className="divide-y divide-border">
              {latest.map((row) => {
                const emp = employees?.find((e) => e.id === row.employeeId);
                return (
                  <li key={row.id} className="flex items-center gap-3 py-3">
                    <Avatar className="size-9 shrink-0">
                      <AvatarImage src={emp?.photo} alt="" />
                      <AvatarFallback>{emp ? initials(emp.firstName, emp.lastName) : "—"}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {emp ? `${emp.firstName} ${emp.lastName}` : row.employeeId}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {row.site} · {row.checkIn ?? "—"} → {row.checkOut ?? "—"}
                      </p>
                    </div>
                    <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:block">
                      {row.hours.toFixed(1)} h
                    </span>
                    <StatusBadge status={row.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {!personal && <Panel title="Alertes RH" description="À traiter" actions={<Button asChild variant="ghost" size="sm"><Link to="/notifications">Centre</Link></Button>}>
          {!alerts ? (
            <TableSkeleton rows={4} cols={1} />
          ) : alerts.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="Aucune alerte" description="Toutes les anomalies ont été traitées." />
          ) : (
            <ul className="space-y-3">
              {alerts.slice(0, 4).map((a) => (
                <li key={a.id} className="flex gap-3 rounded-lg border border-border p-3">
                  <AlertTriangle
                    className={
                      a.severity === "critical"
                        ? "mt-0.5 size-4 shrink-0 text-destructive"
                        : a.severity === "success"
                          ? "mt-0.5 size-4 shrink-0 text-success"
                          : "mt-0.5 size-4 shrink-0 text-warning"
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{a.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{a.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>}
      </section>

      {!personal && <section className="grid gap-5 lg:grid-cols-[1fr_1fr_1fr]">
        <Panel title="Top employés" description="Taux de présence">
          {!employees || isLoading ? (
            <TableSkeleton rows={5} cols={2} />
          ) : top.length === 0 ? (
            <EmptyState icon={Users} title="Pas encore de données" description="Le classement apparaîtra après les premiers pointages réels." />
          ) : (
            <ol className="space-y-4">
              {top.map((e, i) => (
                <li key={e.id} className="flex items-center gap-3">
                  <span className="w-4 shrink-0 text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                  <Avatar className="size-8 shrink-0">
                    <AvatarImage src={e.photo} alt="" />
                    <AvatarFallback>{initials(e.firstName, e.lastName)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <Link
                      to="/employes/$id"
                      params={{ id: e.id }}
                      className="block truncate text-sm font-medium hover:text-primary"
                    >
                      {e.firstName} {e.lastName}
                    </Link>
                    <Progress value={e.attendanceRate} className="mt-1.5" />
                    <p className="mt-0.5 text-[0.68rem] text-muted-foreground">{e.presentDays}/{e.observedDays} jours pointés</p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums">{e.attendanceRate} %</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Taux par pôle" bodyClassName="p-3 pt-5">
          {isLoading ? (
            <Skeleton className="h-[220px] w-full" />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={metrics?.byDepartment ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--color-muted-foreground)" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis domain={[80, 100]} stroke="var(--color-muted-foreground)" fontSize={10} tickLine={false} axisLine={false} />
                {ChartTooltip()}
                <Bar dataKey="taux" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Panel>

        <Panel title="Projets en cours" actions={<Button asChild variant="ghost" size="sm"><Link to="/projets">Voir</Link></Button>}>
          {!projects ? (
            <TableSkeleton rows={4} cols={2} />
          ) : (
            <ul className="space-y-4">
              {projects.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <PriorityTag priority={p.priority} />
                  </div>
                  <Progress value={p.progress} className="mt-2" />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.progress} % · {p.client}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </section>}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {canSee("employes") && (
          <QuickLink to="/employes" label={personal ? "Mon dossier" : "Employés"} hint="Fiches et performance" />
        )}
        {canSee("chantiers") && <QuickLink to="/chantiers" label="Chantiers" hint="Avancement et équipes" />}
        {canSee("audit") ? (
          <QuickLink to="/audit" label="Audit" hint="Traçabilité des actions" />
        ) : (
          <QuickLink to="/presences" label="Mes présences" hint="Pointages et heures" />
        )}
      </section>
    </DashboardLayout>
  );
}
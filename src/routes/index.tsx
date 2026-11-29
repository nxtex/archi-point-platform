import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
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
} from "lucide-react";

import { EmptyState, KpiCard, Panel, PriorityTag, Progress, QuickLink, StatusBadge, TableSkeleton } from "@/components/kit";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ARCHI_IMAGES, initials, todayKey } from "@/data/demo";
import { useAlerts, useAttendance, useDashboard, useEmployees, useLeaves, useProjects, useTasks } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { greetingFor } from "@/lib/greeting";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — ArchiPoint. by Archimed" },
      {
        name: "description",
        content:
          "Pilotage des présences, heures, alertes RH et performance des équipes du bureau d'études Archimed.",
      },
      { property: "og:title", content: "Dashboard — ArchiPoint." },
      { property: "og:description", content: "KPIs de présence, heures mensuelles et alertes RH en un coup d'œil." },
      { property: "og:url", content: "/" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: Dashboard,
});

const CHART_COLORS = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)"];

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
  const { data: leaves } = useLeaves();
  const { data: alerts } = useAlerts();
  const { data: projects } = useProjects();
  const { data: tasks } = useTasks();
  const { user, scope, canSee } = useAuth();
  const personal = scope === "self";
  const firstName = (user?.name ?? "").split(" ")[0] || "";
  const greeting = useMemo(() => greetingFor(), []);

  const today = todayKey();
  const weekday = new Date(`${today}T12:00:00`).getDay();
  const workingDay = weekday !== 5 && weekday !== 6;
  const todayAttendance = (attendance ?? []).filter((row) => row.date === today);
  const checkedEmployeeIds = new Set(todayAttendance.map((row) => row.employeeId));
  const approvedLeaveIds = new Set((leaves ?? [])
    .filter((leave) => leave.status === "approuvé" && leave.startDate <= today && today <= leave.endDate)
    .map((leave) => leave.employeeId));
  const inferredAbsences = !personal && workingDay
    ? (employees ?? [])
        .filter((employee) => employee.status === "active" && !checkedEmployeeIds.has(employee.id) && !approvedLeaveIds.has(employee.id))
        .map((employee) => ({
          id: `inferred-absence-${employee.id}-${today}`,
          employeeId: employee.id,
          date: today,
          checkIn: null,
          checkOut: null,
          hours: 0,
          status: "absent" as const,
          site: "Aucun pointage enregistré",
        }))
    : [];
  const latest = [...inferredAbsences, ...(attendance ?? [])]
    .sort((a, b) => b.date.localeCompare(a.date) || (a.status === "absent" ? -1 : 1))
    .slice(0, 6);
  const top = [...(employees ?? [])].sort((a, b) => b.attendanceRate - a.attendanceRate).slice(0, 5);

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
                : "Vue consolidée des présences, des heures et des alertes RH sur l'ensemble des chantiers Archimed."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-wrap">
            {canSee("imports") && (
              <Button asChild variant="outline" className="min-h-11">
                <Link to="/imports">Importer</Link>
              </Button>
            )}
            <Button asChild className="min-h-11">
              {canSee("rapports") ? (
                <Link to="/rapports">
                  <Download className="size-4" /> Rapport du mois
                </Link>
              ) : (
                <Link to="/pointeuse">Pointer maintenant</Link>
              )}
            </Button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label={personal ? "Ma présence du jour" : "Présents aujourd'hui"} value={metrics?.present ?? 0} icon={Users} loading={isLoading} accent />
        <KpiCard label={personal ? "Mes absences" : "Absents aujourd'hui"} value={metrics?.absent ?? 0} icon={UserMinus} loading={isLoading} />
        <KpiCard label={personal ? "Mes retards" : "Retards aujourd'hui"} value={metrics?.late ?? 0} icon={Clock} loading={isLoading} />
        <KpiCard label={personal ? "Mes absences justifiées" : "Présences justifiées"} value={metrics?.justified ?? 0} icon={CheckCircle2} loading={isLoading} />
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <KpiCard label="Employés actifs" value={metrics?.activeEmployees ?? 0} icon={Users} loading={isLoading} />
        <KpiCard label="Chantiers actifs" value={metrics?.activeSites ?? 0} icon={Building2} loading={isLoading} />
        <KpiCard label="Projets en cours" value={metrics?.activeProjects ?? 0} icon={FolderKanban} loading={isLoading} />
        <KpiCard label="Tâches ouvertes" value={metrics?.openTasks ?? 0} icon={ListChecks} loading={isLoading} />
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiCard label={personal ? "Mes heures du mois" : "Heures totales du mois"} value={metrics?.monthHours ?? 0} unit="h" icon={Timer} loading={isLoading} />
        <KpiCard label="Moyenne quotidienne" value={metrics?.dailyAverage ?? 0} unit="h / jour" icon={CalendarClock} loading={isLoading} />
        <KpiCard label={personal ? "Mon taux de présence" : "Taux de présence global"} value={`${metrics?.attendanceRate ?? 0} %`} icon={Gauge} loading={isLoading} />
      </section>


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
                        {row.status === "absent" && row.id.startsWith("inferred-absence-") ? "Absent · aucun pointage enregistré" : `${row.site} · ${row.checkIn ?? "—"} → ${row.checkOut ?? "—"}`}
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
          {!employees ? (
            <TableSkeleton rows={5} cols={2} />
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
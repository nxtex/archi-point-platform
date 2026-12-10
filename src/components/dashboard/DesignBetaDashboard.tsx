import { Link } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  Activity, ArrowUpRight, Bell, Building2, CalendarDays, CheckCircle2,
  Clock3, FolderKanban, MapPin, Search, ShieldCheck, Users, UserMinus,
  HardHat, Layers3, Timer, ListChecks,
} from "lucide-react";
import { useAlerts, useAttendance, useDashboard, useEmployees, useProjects, useSites, useTasks } from "@/data/hooks";
import { useAuth } from "@/lib/auth";

const RED = "#D0392E";
const RED_LIGHT = "#E46B60";
const PALETTE = [RED, "#B02E26", "#D98277", "#E7D2C6", "#8F8A86"];
const tooltipStyle = { background: "#111A16", border: "1px solid rgba(255,255,255,.12)", borderRadius: 12, color: "#F4F6F4", fontSize: 12 };

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`db-card ${className}`}>{children}</section>;
}
function Heading({ title, note, action }: { title: string; note?: string; action?: React.ReactNode }) {
  return <div className="db-card-heading"><div><h2>{title}</h2>{note && <p>{note}</p>}</div>{action}</div>;
}
function Metric({ label, value, icon: Icon, hint }: { label: string; value: React.ReactNode; icon: typeof Layers3; hint: string }) {
  return <Card className="db-metric"><span className="db-metric-icon"><Icon size={22}/></span><div className="db-metric-copy"><span>{label}</span><strong>{value}</strong><small>{hint}</small></div></Card>;
}
function Empty({ children }: { children: React.ReactNode }) {
  return <div className="db-empty">{children}</div>;
}

export function DesignBetaDashboard() {
  const { data: metrics, isLoading } = useDashboard();
  const { data: projects = [] } = useProjects();
  const { data: sites = [] } = useSites();
  const { data: attendance = [] } = useAttendance();
  const { data: employees = [] } = useEmployees();
  const { data: tasks = [] } = useTasks();
  const { data: alerts = [] } = useAlerts();
  const { user, scope, canSee } = useAuth();
  const personal = scope === "self";
  const canProjects = canSee("projets");
  const canSites = canSee("chantiers");

  const activeProjects = projects.filter((project) => project.status !== "livré");
  const activeSites = sites.filter((site) => site.status === "active");
  const globalProgress = activeProjects.length
    ? Math.round(activeProjects.reduce((total, project) => total + (Number.isFinite(project.progress) ? project.progress : 0), 0) / activeProjects.length)
    : null;
  const projectStatuses = useMemo(() => {
    const labels: Record<string, string> = { cadrage: "Cadrage", conception: "Conception", "exécution": "Exécution", livré: "Livré" };
    return ["cadrage", "conception", "exécution", "livré"].map((status) => ({
      name: labels[status], value: projects.filter((project) => project.status === status).length,
    })).filter((entry) => entry.value > 0);
  }, [projects]);
  const recentAttendance = [...attendance].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const openTasks = tasks.filter((task) => task.column !== "done");
  const unreadAlerts = alerts.filter((alert) => !alert.read).length;
  const firstName = (user?.name ?? "").split(" ")[0] || "votre espace";
  const today = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="db-page">
      <div className="db-topline">
        <div><span className="db-eyebrow">ARCHIMED / PILOTAGE</span><h1>Tableau de bord</h1></div>
        <div className="db-top-actions">
          <span className="db-today">{today}</span>
          <Link to="/notifications" className="db-icon-button" aria-label="Notifications"><Bell size={18}/>{unreadAlerts > 0 && <i/>}</Link>
          {canSee("rapports") && <Link to="/rapports" className="db-action"><ArrowUpRight size={15}/> Rapports</Link>}
        </div>
      </div>

      <header className="db-hero">
        <div className="db-hero-content">
          <span className="db-eyebrow">SUIVI DES SITES ET DES PROJETS</span>
          <h2>Vos projets,<br/><em>en temps réel.</em></h2>
          <p>Présence terrain, avancement, performance et coordination — sur une seule plateforme.</p>
          <div className="db-hero-meta"><span><span className="db-live-dot"/> Données synchronisées</span><span>Bienvenue, {firstName}</span></div>
        </div>
        <div className="db-hero-art" aria-hidden="true">
          <div className="db-blueprint-grid"/><div className="db-blueprint-ring ring-one"/><div className="db-blueprint-ring ring-two"/>
          <div className="db-blueprint-building"><span/><span/><span/><span/><span/><span/></div>
          <div className="db-hero-stamp">ARCHIPOINT<br/><b>STUDIO / 01</b></div>
        </div>
      </header>

      <div className="db-metrics-grid">
        <Metric label="Projets actifs" value={isLoading ? "…" : canProjects ? activeProjects.length : metrics?.activeProjects ?? 0} icon={Layers3} hint="Projets non livrés"/>
        <Metric label="Sites suivis" value={isLoading ? "…" : canSites ? sites.length : metrics?.activeSites ?? 0} icon={MapPin} hint="Sites enregistrés"/>
        <Metric label={personal ? "Ma présence aujourd'hui" : "Présents aujourd'hui"} value={isLoading ? "…" : metrics?.present ?? 0} icon={Users} hint="Pointages enregistrés"/>
        <Metric label={personal ? "Mes absences" : "Absents aujourd'hui"} value={isLoading ? "…" : metrics?.absent ?? 0} icon={UserMinus} hint="Calculé depuis l'effectif actif"/>
        <Metric label="Chantiers en cours" value={isLoading ? "…" : metrics?.activeSites ?? 0} icon={HardHat} hint="Sites au statut actif"/>
        <Metric label="Avancement global" value={isLoading ? "…" : globalProgress === null ? "—" : globalProgress + "%"} icon={Activity} hint="Moyenne des projets actifs"/>
      </div>

      <div className="db-row-main">
        <Card>
          <Heading title="Avancement des projets" note="Progression réelle des projets actifs" action={canProjects ? <Link className="db-text-link" to="/projets">Tous les projets <ArrowUpRight size={14}/></Link> : undefined}/>
          {canProjects && activeProjects.length ? <div className="db-project-chart"><ResponsiveContainer width="100%" height={230}><BarChart data={activeProjects.slice(0, 8).map((project) => ({ name: project.name.length > 17 ? project.name.slice(0, 17) + "…" : project.name, avancement: project.progress }))} margin={{ top: 8, right: 8, left: -18, bottom: 8 }}><CartesianGrid stroke="rgba(255,255,255,.08)" vertical={false}/><XAxis dataKey="name" tick={{ fill: "#AEB8B3", fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis domain={[0,100]} tick={{ fill: "#87938D", fontSize: 10 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={tooltipStyle} formatter={(value) => [`${value}%`, "Avancement"]}/><Bar dataKey="avancement" fill={RED} radius={[5,5,0,0]} maxBarSize={34}/></BarChart></ResponsiveContainer></div> : <Empty>{canProjects ? "Aucun projet actif à afficher." : "Accès aux projets non autorisé pour ce profil."}</Empty>}
        </Card>
        <Card>
          <Heading title="Répartition des projets" note="Selon leur statut actuel"/>
          {canProjects && projectStatuses.length ? <><div className="db-donut-wrap"><ResponsiveContainer width="100%" height={190}><PieChart><Pie data={projectStatuses} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3} stroke="none">{projectStatuses.map((entry, index) => <Cell key={entry.name} fill={PALETTE[index % PALETTE.length]}/>)}</Pie><Tooltip contentStyle={tooltipStyle}/></PieChart></ResponsiveContainer><div className="db-donut-center"><strong>{projects.length}</strong><span>projets</span></div></div><div className="db-legend">{projectStatuses.map((entry, index) => <div key={entry.name}><i style={{ background: PALETTE[index % PALETTE.length] }}/><span>{entry.name}</span><b>{entry.value}</b></div>)}</div></> : <Empty>{canProjects ? "Aucune donnée de projet." : "Accès aux projets non autorisé."}</Empty>}
        </Card>
        <Card>
          <Heading title="Présences & activité" note="Synthèse du jour"/>
          <div className="db-presence-total"><strong>{metrics?.attendanceRate ?? 0}%</strong><span>Taux de présence</span></div>
          <div className="db-presence-track"><i style={{ width: `${Math.max(0, Math.min(100, metrics?.attendanceRate ?? 0))}%` }}/></div>
          <div className="db-stat-line"><span><i className="db-dot green"/> Présents</span><b>{isLoading ? "…" : metrics?.present ?? 0}</b></div>
          <div className="db-stat-line"><span><i className="db-dot red"/> Absents</span><b>{isLoading ? "…" : metrics?.absent ?? 0}</b></div>
          <div className="db-stat-line"><span><i className="db-dot amber"/> Retards</span><b>{isLoading ? "…" : metrics?.late ?? 0}</b></div>
          <div className="db-stat-line"><span><i className="db-dot gray"/> Justifiés</span><b>{isLoading ? "…" : metrics?.justified ?? 0}</b></div>
        </Card>
      </div>

      <div className="db-row-bottom">
        <Card>
          <Heading title="Sites suivis" note="Avancement et localisation" action={canSites ? <Link className="db-text-link" to="/chantiers">Voir les sites <ArrowUpRight size={14}/></Link> : undefined}/>
          {canSites && sites.length ? <div className="db-sites-list">{sites.slice(0, 4).map((site) => <div className="db-site" key={site.id}>{site.image ? <img src={site.image} alt="" loading="lazy"/> : <div className="db-site-placeholder"><Building2 size={20}/></div>}<div className="db-site-info"><strong>{site.name}</strong><span><MapPin size={12}/>{site.city || "Localisation non renseignée"}</span><div className="db-progress"><i style={{ width: `${Math.max(0, Math.min(100, site.progress || 0))}%` }}/></div></div><b>{site.progress || 0}%</b></div>)}</div> : <Empty>{canSites ? "Aucun site enregistré." : "Accès aux sites non autorisé."}</Empty>}
        </Card>
        <Card>
          <Heading title="Dernières présences" note="Historique des pointages" action={<Link className="db-text-link" to="/presences">Tout voir <ArrowUpRight size={14}/></Link>}/>
          {recentAttendance.length ? <div className="db-attendance-list">{recentAttendance.map((row) => { const employee = employees.find((entry) => entry.id === row.employeeId); return <div className="db-attendance" key={row.id}><div className="db-person-avatar">{employee ? (employee.firstName[0] + employee.lastName[0]).toUpperCase() : "—"}</div><div className="db-attendance-info"><strong>{employee ? employee.firstName + " " + employee.lastName : row.employeeId}</strong><span>{row.site} · {row.checkIn ?? "—"}</span></div><span className={`db-status ${row.status}`}>{row.status === "present" ? "Présent" : row.status === "late" ? "Retard" : row.status === "justified" ? "Justifié" : "Absent"}</span></div>; })}</div> : <Empty>Aucun pointage récent.</Empty>}
        </Card>
        <Card>
          <Heading title="À suivre" note="Tâches et alertes opérationnelles"/>
          <div className="db-follow-metric"><span><ListChecks size={17}/> Tâches ouvertes</span><b>{metrics?.openTasks ?? openTasks.length}</b></div>
          <div className="db-follow-metric"><span><CalendarDays size={17}/> Congés en attente</span><b>{metrics?.pendingLeaves ?? 0}</b></div>
          <div className="db-follow-metric"><span><Clock3 size={17}/> Tâches en retard</span><b>{metrics?.overdueTasks ?? 0}</b></div>
          <div className="db-follow-metric"><span><Bell size={17}/> Alertes non lues</span><b>{unreadAlerts}</b></div>
          <div className="db-follow-links"><Link to="/taches">Ouvrir les tâches <ArrowUpRight size={13}/></Link><Link to="/notifications">Centre de notifications <ArrowUpRight size={13}/></Link></div>
        </Card>
      </div>
      <footer className="db-footnote">ARCHIPOINT · ARCHIMED <span>Tableau de bord connecté aux données de l’organisation</span></footer>
    </div>
  );
}

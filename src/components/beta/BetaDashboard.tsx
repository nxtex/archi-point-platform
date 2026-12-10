import "./beta.css";

import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarCheck,
  CalendarDays,
  Coins,
  FileText,
  FolderKanban,
  FolderOpen,
  Gauge,
  HardHat,
  Layers,
  LayoutDashboard,
  MapPin,
  Search,
  Settings,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { useAlerts, useDashboard, useProjects, useSites } from "@/data/hooks";
import type { Project } from "@/data/types";
import { useAuth } from "@/lib/auth";
import type { MapPoint } from "@/components/map/PointsMap";

const PointsMap = lazy(() => import("@/components/map/PointsMap"));

type NavTo = "/beta" | "/presences" | "/employes" | "/chantiers" | "/projets" | "/conges" | "/documents" | "/rapports";
const SIDE: Array<{ to: NavTo; label: string; icon: LucideIcon; module: "dashboard" | "presences" | "employes" | "chantiers" | "projets" | "conges" | "documents" | "rapports" }> = [
  { to: "/beta", label: "Dashboard", icon: LayoutDashboard, module: "dashboard" },
  { to: "/presences", label: "Présences", icon: Users, module: "presences" },
  { to: "/employes", label: "Employés", icon: UserCheck, module: "employes" },
  { to: "/chantiers", label: "Chantiers", icon: HardHat, module: "chantiers" },
  { to: "/projets", label: "Projets", icon: FolderKanban, module: "projets" },
  { to: "/conges", label: "Congés", icon: CalendarDays, module: "conges" },
  { to: "/documents", label: "Documents", icon: FolderOpen, module: "documents" },
  { to: "/rapports", label: "Rapports", icon: FileText, module: "rapports" },
];
const TOP: NavTo[] = ["/beta", "/presences", "/chantiers", "/projets", "/rapports"];

const STATUS_LABEL: Record<Project["status"], string> = { cadrage: "Cadrage", conception: "Conception", exécution: "Exécution", livré: "Livré" };
const STATUS_COLOR: Record<Project["status"], string> = { cadrage: "#d98277", conception: "#d23a30", exécution: "#b02e26", livré: "#8f8a86" };
const SEGMENT_COLORS = ["#c93a30", "#cb4036", "#d04d42", "#d45c50", "#d86c60", "#dc8478", "#e0a196", "#8c8782", "#6b6b68", "#4a4f4d"];
const PRIORITY_RANK: Record<Project["priority"], number> = { critique: 0, haute: 1, normale: 2, basse: 3 };

function percent(value: number, total: number): string {
  return total > 0 ? `${Math.round((value / total) * 100)}%` : "—";
}

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 3L4 41h11l9-19z" fill="#8E211B" />
      <path d="M24 3l20 38H33L24 22z" fill="#E0463A" />
      <path d="M17 33h14l3 8H14z" fill="#B8302A" />
    </svg>
  );
}

function Kpi({ label, value, icon: Icon, delta }: { label: string; value: string; icon: LucideIcon; delta?: string | undefined }) {
  return (
    <article className="ap-card ap-kpi">
      <span className="ap-ico"><Icon size={26} strokeWidth={1.5} aria-hidden="true" /></span>
      <div>
        <span className="ap-kpi-label">{label}</span>
        <div className="ap-kpi-row">
          <span className="ap-kpi-num">{value}</span>
          {delta ? <span className="ap-pill">{delta}</span> : null}
        </div>
      </div>
    </article>
  );
}

export function BetaDashboard() {
  const { user, canSee } = useAuth();
  const { data: metrics } = useDashboard();
  const { data: projectsData } = useProjects();
  const { data: sitesData } = useSites();
  const { data: alerts } = useAlerts();
  const [query, setQuery] = useState("");
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const projects = useMemo(() => projectsData ?? [], [projectsData]);
  const sites = useMemo(() => sitesData ?? [], [sitesData]);
  const today = new Date().toISOString().slice(0, 10);
  const unread = (alerts ?? []).filter((a) => !a.read).length;
  const initialsText = (user?.name ?? "AP").split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase() || "AP";

  const activeProjects = projects.filter((p) => p.status !== "livré");
  const activeSites = sites.filter((s) => s.status === "active");
  const avgProgress = projects.length ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length) : 0;
  const withPrevious = projects.filter((p) => typeof p.previousGlobalRate === "number");
  const deltaPts = withPrevious.length ? Math.round((withPrevious.reduce((s, p) => s + (p.globalRate - (p.previousGlobalRate ?? 0)), 0) / withPrevious.length) * 100) : null;
  const filled = Math.round(avgProgress / 10);

  const statusData = (Object.keys(STATUS_LABEL) as Project["status"][]).map((key) => ({
    key, name: STATUS_LABEL[key], color: STATUS_COLOR[key], value: projects.filter((p) => p.status === key).length,
  }));
  const featured = [...activeProjects].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.progress - a.progress)[0];

  const q = query.trim().toLowerCase();
  const siteRows = [...sites]
    .filter((s) => !q || `${s.name} ${s.city}`.toLowerCase().includes(q))
    .sort((a, b) => Number(b.status === "active") - Number(a.status === "active") || b.progress - a.progress)
    .slice(0, 3);
  const points: MapPoint[] = sites
    .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && (s.lat !== 0 || s.lng !== 0))
    .map((s) => ({ id: s.id, label: s.name, sublabel: s.city, lat: s.lat, lng: s.lng, radius: s.radius, accent: s.status === "active" }));

  const onTime = projects.filter((p) => p.status === "livré" || p.dueAt >= today).length;
  const inBudget = projects.filter((p) => p.budget <= 0 || p.spent <= p.budget).length;

  return (
    <div className="ap-beta">
      <aside className="ap-side">
        <svg className="ap-side-waves" viewBox="0 0 264 330" preserveAspectRatio="none" aria-hidden="true">
          <g fill="none" stroke="#C93A30" strokeOpacity=".28" strokeWidth="1.1">
            <path d="M0 103 C9 104 26 109 44 107 C62 105 70 97 88 93 C106 89 114 89 132 88 C150 86 158 89 176 87 C194 84 202 78 220 76 C238 74 255 77 264 77" />
            <path d="M0 139 C9 137 26 133 44 129 C62 125 70 121 88 119 C106 116 114 120 132 118 C150 117 158 114 176 111 C194 108 202 102 220 103 C238 105 255 116 264 119" />
            <path d="M0 187 C9 185 27 181 44 179 C62 177 70 181 88 179 C106 177 114 172 132 169 C150 166 158 161 176 163 C194 166 202 175 220 183 C238 190 255 197 264 201" />
            <path d="M0 240 C9 239 26 241 44 238 C62 236 70 229 88 226 C106 224 114 220 132 224 C150 228 158 239 176 246 C194 254 202 260 220 261 C238 261 255 251 264 248" />
            <path d="M0 297 C9 295 26 286 44 284 C62 282 70 281 88 286 C106 291 114 303 132 310 C150 317 158 321 176 320 C194 319 202 310 220 306 C238 301 255 298 264 296" />
          </g>
        </svg>
        <Link to="/" className="ap-logo" aria-label="ArchiPoint, tableau de bord actuel">
          <Mark size={48} />
          <span>ArchiPoint</span>
        </Link>
        <nav className="ap-nav" aria-label="Navigation principale">
          {SIDE.filter((item) => canSee(item.module)).map((item) => (
            <Link key={item.to} to={item.to} aria-current={item.to === "/beta" ? "page" : undefined}>
              <item.icon size={24} strokeWidth={1.6} aria-hidden="true" />
              {item.label}
            </Link>
          ))}
          <hr />
          {canSee("parametres") ? (
            <Link to="/parametres"><Settings size={24} strokeWidth={1.6} aria-hidden="true" />Paramètres</Link>
          ) : null}
        </nav>
      </aside>

      <div className="ap-main">
        <div className="ap-hero-img" aria-hidden="true">
          <img src="/beta/hero.jpg" alt="" width={1600} height={800} fetchPriority="high" />
        </div>

        <header className="ap-top">
          <nav className="ap-topnav ap-glass" aria-label="Sections">
            {SIDE.filter((i) => TOP.includes(i.to) && canSee(i.module)).map((item) => (
              <Link key={item.to} to={item.to} aria-current={item.to === "/beta" ? "page" : undefined}>{item.label}</Link>
            ))}
          </nav>
          <span className="ap-spacer" />
          <label className="ap-search ap-glass">
            <Search size={20} aria-hidden="true" />
            <span className="sr-only">Rechercher un chantier</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un site, projet…" />
          </label>
          <Link to="/notifications" className="ap-circle ap-glass" aria-label={unread ? `Notifications, ${unread} non lues` : "Notifications"}>
            <Bell size={21} strokeWidth={1.7} aria-hidden="true" />
            {unread > 0 ? <span className="ap-dot" aria-hidden="true" /> : null}
          </Link>
          <Link to="/profil" className="ap-circle ap-glass" aria-label="Mon profil" style={{ fontWeight: 600, fontSize: 15 }}>{initialsText}</Link>
          <Link to="/" className="ap-glass" style={{ borderRadius: 999, padding: "13px 16px", fontSize: 13, whiteSpace: "nowrap" }}>
            Version classique <span className="ap-beta-tag">bêta</span>
          </Link>
        </header>

        <section className="ap-intro">
          <span className="ap-eyebrow">Suivi des sites et des projets</span>
          <h1>Vos projets,<br />en temps réel.</h1>
          <p>Présence terrain, avancement, performance<br />et coordination — sur une seule plateforme.</p>
        </section>

        <section className="ap-kpis" aria-label="Indicateurs clés">
          <Kpi label="Projets actifs" value={String(activeProjects.length).padStart(2, "0")} icon={Layers} />
          <Kpi label="Sites suivis" value={String(sites.length).padStart(2, "0")} icon={MapPin} />
          <Kpi label="Présences terrain" value={String(metrics?.present ?? 0).padStart(2, "0")} icon={Users} />
          <Kpi label="Chantiers en cours" value={String(activeSites.length).padStart(2, "0")} icon={HardHat} />
          <article className="ap-card ap-kpi">
            <span className="ap-ico"><Gauge size={26} strokeWidth={1.5} aria-hidden="true" /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span className="ap-kpi-label">Avancement global</span>
              <div className="ap-kpi-row">
                <span className="ap-kpi-num">{avgProgress}%</span>
                {deltaPts !== null && deltaPts !== 0 ? <span className="ap-pill">{deltaPts > 0 ? "↑" : "↓"} {deltaPts > 0 ? "+" : ""}{deltaPts} pts</span> : null}
              </div>
              <div className="ap-seg" role="img" aria-label={`Avancement global : ${avgProgress} %`}>
                {SEGMENT_COLORS.map((color, i) => <span key={color} style={{ background: i < filled ? color : "#3a403e" }} />)}
              </div>
            </div>
          </article>
        </section>

        <section className="ap-r2">
          <article className="ap-card">
            <div className="ap-chart-head">
              <h2>Heures pointées</h2>
              <span style={{ fontSize: 13, color: "var(--b-muted)" }}>8 dernières semaines</span>
            </div>
            <div className="ap-chart" role="img" aria-label="Heures pointées par semaine">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics?.weekly ?? []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="apBetaArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#d24236" stopOpacity={0.6} />
                        <stop offset="1" stopColor="#d24236" stopOpacity={0.1} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,.08)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#e4e9e6", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#e4e9e6", fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
                    <Tooltip contentStyle={{ background: "#0e1412", border: "1px solid rgba(255,255,255,.14)", borderRadius: 10, color: "#fff", fontSize: 12 }} formatter={(v) => [`${String(v)} h`, "Heures"]} />
                    <Area type="monotone" dataKey="heures" stroke="#ee5a4c" strokeWidth={2.4} fill="url(#apBetaArea)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </article>

          <article className="ap-card">
            <h2>Répartition des projets</h2>
            <div className="ap-donut">
              <div className="ap-donut-box">
                {mounted ? (
                  <PieChart width={164} height={164}>
                    <Pie data={statusData.filter((d) => d.value > 0)} dataKey="value" innerRadius={47} outerRadius={80} startAngle={90} endAngle={-270} stroke="#0f1614" strokeWidth={3}>
                      {statusData.filter((d) => d.value > 0).map((d) => <Cell key={d.key} fill={d.color} />)}
                    </Pie>
                  </PieChart>
                ) : null}
                <div className="ap-donut-center">
                  <span style={{ fontSize: 32, fontWeight: 600, lineHeight: 1 }}>{String(projects.length).padStart(2, "0")}</span>
                  <span style={{ fontSize: 14, color: "var(--b-muted)" }}>Projets</span>
                </div>
              </div>
              <ul className="ap-legend">
                {statusData.map((d) => (
                  <li key={d.key}>
                    <i style={{ background: d.color }} aria-hidden="true" />
                    <b>{d.name}</b>
                    <span style={{ color: "var(--b-muted)" }}>{percent(d.value, projects.length)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </article>

          <article className="ap-card ap-featured">
            <img src={featured?.image || "/beta/featured-fallback.jpg"} alt="" loading="lazy" />
            <div className="ap-featured-body">
              <div>
                <span style={{ fontSize: 12.5, color: "var(--b-muted)" }}>Projet en vedette</span>
                <span className="ap-featured-title">{featured?.name ?? "Aucun projet actif"}</span>
                {featured ? (
                  <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--b-muted)" }}>
                    <MapPin size={15} aria-hidden="true" />{featured.location} <span>·</span> Phase : {STATUS_LABEL[featured.status]}
                  </span>
                ) : null}
              </div>
              <Link to="/projets" className="ap-round" aria-label="Ouvrir les projets"><ArrowRight size={20} aria-hidden="true" /></Link>
            </div>
          </article>
        </section>

        <section className="ap-r3">
          <article className="ap-card">
            <div className="ap-chart-head" style={{ marginBottom: 0 }}>
              <h2>Suivi des chantiers</h2>
              <Link to="/chantiers" className="ap-link">Voir tout <ArrowUpRight size={14} aria-hidden="true" style={{ verticalAlign: "-2px" }} /></Link>
            </div>
            {siteRows.length === 0 ? (
              <p className="ap-empty">{q ? "Aucun chantier ne correspond à la recherche." : "Aucun chantier pour le moment."}</p>
            ) : (
              <ul className="ap-sites">
                {siteRows.map((s) => (
                  <li key={s.id}>
                    <img src={s.image} alt="" loading="lazy" />
                    <span className="name"><b>{s.name}</b><span><MapPin size={12} aria-hidden="true" />{s.city}</span></span>
                    <span className="ap-bar"><i style={{ width: `${Math.max(0, Math.min(100, s.progress))}%`, background: s.progress >= 50 ? "#9be08a" : "#d9c2b5" }} /></span>
                    <span style={{ flex: "0 0 40px", textAlign: "right", fontSize: 15, fontWeight: 500 }}>{Math.round(s.progress)}%</span>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="ap-card ap-map-card" style={{ minHeight: 236 }}>
            <h2>Carte des sites</h2>
            {mounted && points.length > 0 ? (
              <Suspense fallback={<div style={{ height: 236 }} />}>
                <PointsMap points={points} height={236} />
              </Suspense>
            ) : (
              <div style={{ height: 236, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--b-muted)" }}>
                {points.length === 0 ? "Aucun site géolocalisé" : null}
              </div>
            )}
          </article>

          <article className="ap-card">
            <h2>Indicateurs opérationnels</h2>
            <div className="ap-indics">
              <div className="ap-indic">
                <CalendarCheck size={30} strokeWidth={1.3} aria-hidden="true" />
                <span className="l">Respect des délais</span>
                <span className="v">{percent(onTime, projects.length)}</span>
              </div>
              <div className="ap-indic">
                <Coins size={30} strokeWidth={1.3} aria-hidden="true" />
                <span className="l">Maîtrise des coûts</span>
                <span className="v">{percent(inBudget, projects.length)}</span>
              </div>
              <div className="ap-indic">
                <UserCheck size={30} strokeWidth={1.3} aria-hidden="true" />
                <span className="l">Taux de présence</span>
                <span className="v">{metrics ? `${Math.round(metrics.attendanceRate)}%` : "—"}</span>
              </div>
            </div>
          </article>
        </section>
      </div>
    </div>
  );
}

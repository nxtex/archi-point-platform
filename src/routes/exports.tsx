import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarDays,
  Check,
  CheckCheck,
  ClipboardList,
  Coins,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  FolderOpen,
  Gauge,
  HardHat,
  History,
  KanbanSquare,
  Layers,
  Loader2,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { KpiCard, PageHeader, Panel, STATUS_LABELS } from "@/components/kit";
import { ChangeTimeline } from "@/components/kit/history";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  useAttendance,
  useChangelog,
  useDashboard,
  useDocuments,
  useEmployees,
  useEvents,
  usePayroll,
  useProjects,
  useSites,
  useTasks,
} from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { buildReportPdf, type PdfSection } from "@/lib/pdf";
import { useSettings } from "@/lib/settings";

export const Route = createFileRoute("/exports")({
  head: () => ({
    meta: [
      { title: "Exports PDF & Excel — ArchiPoint." },
      {
        name: "description",
        content:
          "Générez un rapport unique en choisissant les sections à inclure : synthèse, présences, paie, projets, chantiers, tâches, documents et historique.",
      },
      { property: "og:title", content: "Exports PDF & Excel — ArchiPoint." },
      {
        property: "og:description",
        content: "Un rapport premium sur mesure : cochez les onglets à inclure, exportez en PDF ou Excel.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "/exports" }],
  }),
  component: Page,
});

type SectionKey =
  | "synthese"
  | "employes"
  | "presences"
  | "paie"
  | "projets"
  | "chantiers"
  | "taches"
  | "documents"
  | "evenements"
  | "historique";

const CATALOG: Array<{
  key: SectionKey;
  label: string;
  hint: string;
  icon: typeof Gauge;
  group: string;
}> = [
  { key: "synthese", label: "Synthèse générale", hint: "KPI de présence, heures, taux", icon: Gauge, group: "Pilotage" },
  { key: "presences", label: "Présences", hint: "Registre des pointages du mois", icon: ClipboardList, group: "RH" },
  { key: "paie", label: "Paie simplifiée", hint: "Heures, retenues, net à payer", icon: Coins, group: "RH" },
  { key: "employes", label: "Employés", hint: "Annuaire, taux, retards, absences", icon: Users, group: "RH" },
  { key: "chantiers", label: "Chantiers", hint: "Avancement, équipes, livraisons", icon: HardHat, group: "Terrain" },
  { key: "projets", label: "Projets", hint: "Missions, avancement, budgets", icon: FolderKanban, group: "Production" },
  { key: "taches", label: "Tâches", hint: "Kanban, priorités, responsables", icon: KanbanSquare, group: "Production" },
  { key: "documents", label: "Documents", hint: "Bibliothèque et pièces jointes", icon: FolderOpen, group: "Production" },
  { key: "evenements", label: "Calendrier", hint: "Réunions, congés, échéances", icon: CalendarDays, group: "Pilotage" },
  { key: "historique", label: "Historique des modifications", hint: "Journal des changements", icon: History, group: "Système" },
];

const GROUPS = [...new Set(CATALOG.map((c) => c.group))];

/** Libellés lisibles pour le journal des modifications exporté. */
const SCOPE_LABELS: Record<string, string> = {
  projet: "Projets",
  chantier: "Chantiers",
  tache: "Tâches",
  employe: "Employés",
  rh: "RH",
  evenement: "Calendrier",
  document: "Documents",
  parametre: "Paramètres",
};

const ACTION_LABELS: Record<string, string> = {
  creation: "Création",
  "création": "Création",
  modification: "Modification",
  suppression: "Suppression",
};

function monthOptions() {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return {
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
    };
  });
}

function Page() {
  const months = useMemo(monthOptions, []);
  const [month, setMonth] = useState(months[0]!.value);
  const [department, setDepartment] = useState("all");
  const [limit, setLimit] = useState("80");
  const [cover, setCover] = useState(true);
  const [landscape, setLandscape] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<SectionKey[]>([
    "synthese",
    "presences",
    "paie",
    "employes",
    "projets",
    "chantiers",
  ]);

  const { settings } = useSettings();
  const { user } = useAuth();
  const { data: metrics } = useDashboard();
  const { data: employees } = useEmployees();
  const { data: attendance } = useAttendance();
  const { data: payroll } = usePayroll(month);
  const { data: projects } = useProjects();
  const { data: sites } = useSites();
  const { data: tasks } = useTasks();
  const { data: documents } = useDocuments();
  const { data: events } = useEvents();
  const { data: changelog } = useChangelog();

  const departments = useMemo(() => [...new Set((employees ?? []).map((e) => e.department))], [employees]);
  const monthLabel = months.find((m) => m.value === month)?.label ?? month;
  const cap = Number(limit);
  /** Formatage sans espace insécable (illisible dans les polices PDF). */
  const money = (v: number) =>
    `${Math.round(v).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ")} ${settings.currency}`;
  const inDept = (value: string) => department === "all" || value === department;

  const toggle = (key: SectionKey) =>
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  /* ------------------------------------------------------------ datasets */
  const emps = useMemo(() => (employees ?? []).filter((e) => inDept(e.department)), [employees, department]);

  const attendanceRows = useMemo(() => {
    const byId = new Map((employees ?? []).map((e) => [e.id, e]));
    return (attendance ?? [])
      .filter((r) => r.date.startsWith(month))
      .filter((r) => {
        const emp = byId.get(r.employeeId);
        return emp ? inDept(emp.department) : department === "all";
      })
      .map((r) => {
        const emp = byId.get(r.employeeId);
        return {
          ...r,
          name: emp ? `${emp.firstName} ${emp.lastName}` : r.employeeId,
          department: emp?.department ?? "—",
        };
      });
  }, [attendance, employees, month, department]);

  const payrollRows = useMemo(() => (payroll ?? []).filter((l) => inDept(l.department)), [payroll, department]);

  const counts: Record<SectionKey, number> = {
    synthese: metrics ? 1 : 0,
    employes: emps.length,
    presences: attendanceRows.length,
    paie: payrollRows.length,
    projets: (projects ?? []).length,
    chantiers: (sites ?? []).length,
    taches: (tasks ?? []).length,
    documents: (documents ?? []).length,
    evenements: (events ?? []).length,
    historique: (changelog ?? []).length,
  };

  const totalLines = selected.reduce((sum, key) => sum + Math.min(counts[key], cap), 0);
  const loading = !employees || !metrics || !payroll || !projects || !sites || !tasks;

  /* ------------------------------------------------------------ sections */
  function buildSections(): PdfSection[] {
    const take = <T,>(rows: T[]) => rows.slice(0, cap);
    const out: PdfSection[] = [];

    if (selected.includes("synthese") && metrics) {
      out.push({
        title: "Synthèse générale",
        subtitle: `Période ${monthLabel} · pôle ${department === "all" ? "tous" : department}`,
        kpis: [
          { label: "Présents ce jour", value: String(metrics.present) },
          { label: "Retards", value: String(metrics.late) },
          { label: "Absences", value: String(metrics.absent) },
          { label: "Taux de présence", value: `${metrics.attendanceRate} %` },
          { label: "Heures du mois", value: `${metrics.monthHours} h` },
          { label: "Moyenne / jour", value: `${metrics.dailyAverage} h` },
          { label: "Collaborateurs", value: String(emps.length) },
          { label: "Masse nette", value: money(payrollRows.reduce((s, l) => s + l.netPay, 0)) },
        ],
        columns: [
          { header: "Pôle", width: 2 },
          { header: "Effectif", align: "right" },
          { header: "Taux de présence", align: "right", width: 1.4 },
        ],
        rows: metrics.byDepartment
          .filter((d) => inDept(d.name))
          .map((d) => [
            d.name,
            String((employees ?? []).filter((e) => e.department === d.name).length),
            `${d.taux} %`,
          ]),
        notes: [
          `Horaires de référence ${settings.startAt} – ${settings.endAt}, tolérance ${settings.toleranceMinutes} min, pause ${settings.pauseMinutes} min déduite.`,
          `Taux horaire ${settings.hourlyRate} ${settings.currency}, majoration heures supplémentaires ×${settings.overtimeMultiplier}.`,
        ],
      });
    }

    if (selected.includes("presences")) {
      const statusLabel: Record<string, string> = {
        present: "Présent",
        late: "Retard",
        absent: "Absent",
        justified: "Justifié",
      };
      out.push({
        title: "Registre des présences",
        subtitle: `${attendanceRows.length} pointages sur ${monthLabel}`,
        kpis: [
          { label: "Pointages", value: String(attendanceRows.length) },
          { label: "Retards", value: String(attendanceRows.filter((r) => r.status === "late").length) },
          { label: "Absences", value: String(attendanceRows.filter((r) => r.status === "absent").length) },
          { label: "Heures", value: `${Math.round(attendanceRows.reduce((s, r) => s + r.hours, 0))} h` },
        ],
        columns: [
          { header: "Date" },
          { header: "Collaborateur", width: 2 },
          { header: "Pôle", width: 1.2 },
          { header: "Arrivée" },
          { header: "Départ" },
          { header: "Heures", align: "right" },
          { header: "Statut" },
        ],
        rows: take(attendanceRows).map((r) => [
          r.date,
          r.name,
          r.department,
          r.checkIn ?? "—",
          r.checkOut ?? "—",
          String(r.hours),
          statusLabel[r.status] ?? r.status,
        ]),
        emptyLabel: "Aucun pointage sur la période sélectionnée.",
      });
    }

    if (selected.includes("paie")) {
      out.push({
        title: "Journal de paie",
        subtitle: `${payrollRows.length} collaborateurs · ${monthLabel}`,
        kpis: [
          { label: "Net total", value: money(payrollRows.reduce((s, l) => s + l.netPay, 0)) },
          { label: "Heures régulières", value: `${Math.round(payrollRows.reduce((s, l) => s + l.regularHours, 0))} h` },
          { label: "Heures supp.", value: `${Math.round(payrollRows.reduce((s, l) => s + l.overtimeHours, 0))} h` },
          { label: "Retenues", value: money(payrollRows.reduce((s, l) => s + l.deduction, 0)) },
        ],
        columns: [
          { header: "Matricule" },
          { header: "Collaborateur", width: 2 },
          { header: "Pôle", width: 1.2 },
          { header: "Heures", align: "right" },
          { header: "H. supp.", align: "right" },
          { header: "Retenues", align: "right", width: 1.3 },
          { header: "Net à payer", align: "right", width: 1.5 },
        ],
        rows: take(payrollRows).map((l) => [
          l.employeeNumber,
          l.name,
          l.department,
          String(l.regularHours),
          String(l.overtimeHours),
          money(l.deduction),
          money(l.netPay),
        ]),
        emptyLabel: "Aucune ligne de paie sur cette période.",
      });
    }

    if (selected.includes("employes")) {
      out.push({
        title: "Annuaire des collaborateurs",
        subtitle: `${emps.length} fiches · pôle ${department === "all" ? "tous" : department}`,
        columns: [
          { header: "Matricule" },
          { header: "Collaborateur", width: 2 },
          { header: "Fonction", width: 1.6 },
          { header: "Pôle", width: 1.2 },
          { header: "Chantier", width: 1.6 },
          { header: "Heures", align: "right" },
          { header: "Taux", align: "right" },
        ],
        rows: take(emps).map((e) => [
          e.employeeNumber,
          `${e.firstName} ${e.lastName}`,
          e.role,
          e.department,
          e.site,
          String(e.monthHours),
          `${e.attendanceRate} %`,
        ]),
      });
    }

    if (selected.includes("chantiers")) {
      out.push({
        title: "Chantiers",
        subtitle: `${(sites ?? []).length} sites suivis`,
        columns: [
          { header: "Chantier", width: 2 },
          { header: "Ville", width: 1.2 },
          { header: "Responsable", width: 1.6 },
          { header: "Équipe", align: "right" },
          { header: "Statut" },
          { header: "Avanc.", align: "right" },
          { header: "Livraison" },
        ],
        rows: take(sites ?? []).map((s) => [
          s.name,
          `${s.city}, ${s.country}`,
          s.manager,
          String(s.team.length),
          STATUS_LABELS[s.status] ?? s.status,
          `${s.progress} %`,
          s.deliveryAt,
        ]),
      });
    }

    if (selected.includes("projets")) {
      out.push({
        title: "Portefeuille de projets",
        subtitle: `${(projects ?? []).length} projets`,
        columns: [
          { header: "Code" },
          { header: "Projet", width: 2.4 },
          { header: "Mission" },
          { header: "Maître d'ouvrage", width: 1.8 },
          { header: "Avanc.", align: "right" },
          { header: "Budget", align: "right", width: 1.4 },
          { header: "Échéance" },
        ],
        rows: take(projects ?? []).map((p) => [
          String(p.code),
          p.name,
          p.mission,
          p.owner || p.client,
          `${Math.round((p.globalRate || 0) * 100)} %`,
          money(p.budget),
          p.dueAt,
        ]),
      });
    }

    if (selected.includes("taches")) {
      const colLabel: Record<string, string> = { todo: "À faire", doing: "En cours", review: "Revue", done: "Terminé" };
      out.push({
        title: "Tâches de production",
        subtitle: `${(tasks ?? []).length} tâches`,
        kpis: (["todo", "doing", "review", "done"] as const).map((c) => ({
          label: colLabel[c]!,
          value: String((tasks ?? []).filter((t) => t.column === c).length),
        })),
        columns: [
          { header: "Tâche", width: 2.6 },
          { header: "Projet", width: 1.6 },
          { header: "Responsable", width: 1.6 },
          { header: "Priorité" },
          { header: "Colonne" },
          { header: "Échéance" },
        ],
        rows: take(tasks ?? []).map((t) => [
          t.title,
          t.project,
          t.assignee,
          t.priority,
          colLabel[t.column] ?? t.column,
          t.dueAt,
        ]),
      });
    }

    if (selected.includes("documents")) {
      out.push({
        title: "Bibliothèque documentaire",
        subtitle: `${(documents ?? []).length} documents référencés`,
        columns: [
          { header: "Document", width: 2.4 },
          { header: "Catégorie", width: 1.2 },
          { header: "Rattaché à", width: 1.8 },
          { header: "Taille", align: "right" },
          { header: "Ajouté par", width: 1.4 },
          { header: "Le" },
        ],
        rows: take(documents ?? []).map((d) => [
          d.name,
          d.category,
          d.linkedTo,
          `${Math.max(1, Math.round(d.size / 1024))} Ko`,
          d.addedBy,
          new Date(d.addedAt).toLocaleDateString("fr-FR"),
        ]),
        emptyLabel: "Aucun document enregistré pour le moment.",
      });
    }

    if (selected.includes("evenements")) {
      out.push({
        title: "Calendrier",
        subtitle: `${(events ?? []).length} évènements`,
        columns: [
          { header: "Date" },
          { header: "Évènement", width: 2.6 },
          { header: "Type" },
          { header: "Détail", width: 2.4 },
        ],
        rows: take(events ?? []).map((e) => [e.date, e.title, e.kind, e.detail]),
        emptyLabel: "Aucun évènement planifié.",
      });
    }

    if (selected.includes("historique")) {
      out.push({
        title: "Historique des modifications",
        subtitle: `${(changelog ?? []).length} entrées tracées`,
        columns: [
          { header: "Date" },
          { header: "Module" },
          { header: "Élément", width: 2 },
          { header: "Action", width: 1.2 },
          { header: "Auteur", width: 1.4 },
          { header: "Champs modifiés", width: 2.6 },
        ],
        rows: take(changelog ?? []).map((c) => [
          new Date(c.at).toLocaleDateString("fr-FR"),
          SCOPE_LABELS[c.scope] ?? c.scope,
          c.entityLabel,
          ACTION_LABELS[c.action] ?? c.action,
          c.user,
          c.fields.map((f) => `${f.field}: ${f.before || "—"} → ${f.after || "—"}`).join(" · ") || "—",
        ]),
        emptyLabel: "Aucune modification enregistrée.",
      });
    }

    return out;
  }

  async function exportPdf() {
    if (!selected.length) {
      toast.error("Sélectionnez au moins une section");
      return;
    }
    setBusy("pdf");
    try {
      const sections = buildSections();
      await buildReportPdf({
        fileName: `archipoint-rapport-${month}.pdf`,
        title: "Rapport consolidé",
        subtitle: `Présences, ressources humaines et production — ${monthLabel}`,
        cover,
        landscape,
        meta: [
          { label: "Période", value: monthLabel },
          { label: "Pôle", value: department === "all" ? "Tous les pôles" : department },
          { label: "Sections", value: sections.map((s) => s.title).join(", ") },
          { label: "Édité par", value: `${user?.name ?? "Utilisateur"} · ${user?.role ?? "—"}` },
        ],
        sections,
      });
      toast.success(`PDF généré · ${sections.length} section(s)`);
    } catch (error) {
      console.error("ArchiPoint PDF export failed:", error);
      const message = error instanceof Error ? error.message : "Erreur inconnue";
      toast.error("Impossible de générer le PDF", { description: message.slice(0, 180) });
    } finally {
      setBusy(null);
    }
  }

  async function exportExcel() {
    if (!selected.length) {
      toast.error("Sélectionnez au moins une section");
      return;
    }
    setBusy("xlsx");
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      buildSections().forEach((section) => {
        const header = (section.columns ?? []).map((c) => c.header);
        const data = header.length ? [header, ...(section.rows ?? [])] : [[section.title]];
        const sheet = XLSX.utils.aoa_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, sheet, section.title.slice(0, 28));
      });
      XLSX.writeFile(wb, `archipoint-rapport-${month}.xlsx`);
      toast.success("Classeur Excel généré");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Exports"
        title="Rapport sur mesure"
        description="Cochez les onglets à inclure, choisissez la période et le pôle, puis générez un document PDF premium ou un classeur Excel multi-feuilles."
        actions={
          <>
            <Button variant="outline" onClick={exportExcel} disabled={loading || busy !== null}>
              {busy === "xlsx" ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}
              Excel
            </Button>
            <Button onClick={exportPdf} disabled={loading || busy !== null}>
              {busy === "pdf" ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
              Générer le PDF
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Sections incluses" value={selected.length} unit={`/ ${CATALOG.length}`} icon={Layers} accent />
        <KpiCard label="Lignes estimées" value={totalLines} icon={ClipboardList} loading={loading} />
        <KpiCard label="Période" value={monthLabel} icon={CalendarDays} />
        <KpiCard label="Pôle" value={department === "all" ? "Tous" : department} icon={Users} />
      </div>

      <Panel
        title="Contenu du rapport"
        description={`${selected.length} section(s) sélectionnée(s)`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(CATALOG.map((c) => c.key))}
              className="text-xs"
            >
              <CheckCheck className="size-3.5" /> Tout inclure
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelected([])} className="text-xs">
              Tout décocher
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          {GROUPS.map((group) => (
            <div key={group} className="space-y-3">
              <p className="text-[0.66rem] uppercase tracking-[0.2em] text-muted-foreground">{group}</p>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {CATALOG.filter((c) => c.group === group).map((item) => {
                  const active = selected.includes(item.key);
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggle(item.key)}
                      aria-pressed={active}
                      className={`group flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                        active
                          ? "border-primary/40 bg-primary-soft shadow-[0_10px_30px_-18px_var(--color-primary)]"
                          : "border-border bg-card hover:border-primary/25 hover:bg-surface"
                      }`}
                    >
                      <span
                        className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border transition-colors ${
                          active ? "border-primary/30 bg-primary text-primary-foreground" : "border-border text-muted-foreground"
                        }`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{item.label}</span>
                          <span
                            aria-hidden
                            className={`grid size-4 shrink-0 place-items-center rounded-sm border transition-colors ${
                              active ? "border-primary bg-primary text-primary-foreground" : "border-border"
                            }`}
                          >
                            {active && <Check className="size-3" />}
                          </span>
                        </span>
                        <span className="mt-1 block truncate text-xs text-muted-foreground">{item.hint}</span>
                        <span className="mt-2 block text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                          {counts[item.key]} élément(s)
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <Panel title="Portée des données" description="Filtres appliqués à toutes les sections">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Période</Label>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {months.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Pôle</Label>
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les pôles</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Lignes maximum par section</Label>
              <Select value={limit} onValueChange={setLimit}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["25", "50", "80", "150", "400"].map((v) => (
                    <SelectItem key={v} value={v}>
                      {v} lignes
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </Panel>

        <Panel title="Mise en forme du PDF" description="Identité ArchiPoint. appliquée automatiquement">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium">Page de garde</p>
                <p className="text-xs text-muted-foreground">Bandeau bordeaux, monogramme et cartouche d'informations</p>
              </div>
              <Switch checked={cover} onCheckedChange={setCover} />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium">Orientation paysage</p>
                <p className="text-xs text-muted-foreground">Recommandé pour les tableaux larges (paie, présences)</p>
              </div>
              <Switch checked={landscape} onCheckedChange={setLandscape} />
            </div>
            <div className="rounded-lg border border-border bg-surface p-4 text-xs text-muted-foreground">
              Chaque section comporte un titre filé bordeaux, des cartouches KPI, un tableau zébré à en-tête coloré et un
              pied de page numéroté avec la mention de confidentialité.
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Historique des exports et modifications" description="Traçabilité des documents générés">
        <ChangeTimeline scope="document" limit={6} emptyHint="Les documents et exports enregistrés apparaîtront ici." />
      </Panel>
    </div>
  );
}
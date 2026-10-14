import { createFileRoute } from "@tanstack/react-router";
import { Download, FileSpreadsheet, FileText, PieChart as PieIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { KpiCard, PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDashboard, useEmployees, useProjects } from "@/data/hooks";
import { useAuth } from "@/lib/auth";
import { firebaseConfigured, requireFirebase } from "@/lib/firebase";

export const Route = createFileRoute("/rapports")({
  head: () => ({
    meta: [
      { title: "Rapports — ArchiPoint." },
      { name: "description", content: "Rapports de présence exportables en Excel et PDF, par pôle et par période." },
      { property: "og:title", content: "Rapports — ArchiPoint." },
      { property: "og:description", content: "Analyses de présence et exports Excel / PDF pour la direction et les RH." },
      { property: "og:url", content: "/rapports" },
    ],
    links: [{ rel: "canonical", href: "/rapports" }],
  }),
  component: Page,
});

const PIE_COLORS = ["var(--color-success)", "var(--color-warning)", "var(--color-primary)", "var(--color-destructive)"];

function Page() {
  const { user } = useAuth();
  const { data: projects } = useProjects();
  const [contributionRows, setContributionRows] = useState<Array<{ id: string; employeeName: string; date: string; allocations: Record<string, number> }>>([]);
  const [contributionsLoading, setContributionsLoading] = useState(false);
  const { data: metrics } = useDashboard();
  const { data: employees } = useEmployees();
  const [department, setDepartment] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);

  const rows = useMemo(
    () => (employees ?? []).filter((e) => department === "all" || e.department === department),
    [employees, department],
  );

  const departments = useMemo(() => [...new Set((employees ?? []).map((e) => e.department))], [employees]);
  useEffect(() => {
    if (!user || !["Direction", "RH"].includes(user.role) || !firebaseConfigured || !user.organizationId) { setContributionRows([]); return; }
    let active = true;
    setContributionsLoading(true);
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    void getDocs(query(collection(requireFirebase().db, "projectContributions"), where("organizationId", "==", user.organizationId)))
      .then((snapshot) => { if (active) setContributionRows(snapshot.docs.map((item) => ({ id: item.id, employeeName: String(item.data().employeeName ?? "Collaborateur"), date: String(item.data().date ?? ""), allocations: (item.data().allocations ?? {}) as Record<string, number> })).filter((row) => row.date.startsWith(month))); })
      .catch((error) => { if (active) toast.error("Impossible de charger les contributions pour le rapport", { description: error instanceof Error ? error.message : "Erreur de lecture." }); })
      .finally(() => { if (active) setContributionsLoading(false); });
    return () => { active = false; };
  }, [user]);

  const contributionSummary = useMemo(() => {
    const summary = new Map<string, { projectId: string; name: string; percentTotal: number; declarations: number; employees: Set<string> }>();
    contributionRows.forEach((row) => Object.entries(row.allocations).forEach(([projectId, percent]) => {
      const name = projects?.find((project) => project.id === projectId)?.name ?? "Projet archivé";
      const item = summary.get(projectId) ?? { projectId, name, percentTotal: 0, declarations: 0, employees: new Set<string>() };
      item.percentTotal += Number(percent) || 0; item.declarations += 1; item.employees.add(row.employeeName); summary.set(projectId, item);
    }));
    return [...summary.values()].sort((a, b) => b.percentTotal - a.percentTotal);
  }, [contributionRows, projects]);


  async function exportExcel() {
    setBusy("xlsx");
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.json_to_sheet(
      rows.map((e) => ({
        Collaborateur: `${e.firstName} ${e.lastName}`,
        Fonction: e.role,
        "Pôle": e.department,
        "Heures mois": e.monthHours,
        "Heures année": e.yearHours,
        "Taux de présence (%)": e.attendanceRate,
        Retards: e.lateCount,
        Absences: e.absenceCount,
        "Justifiées": e.justifiedCount,
      })),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Presences");
    if (user && ["Direction", "RH"].includes(user.role)) {
      const contributionsSheet = XLSX.utils.json_to_sheet(contributionRows.map((row) => ({ Date: row.date, Collaborateur: row.employeeName, ...Object.fromEntries(Object.entries(row.allocations).map(([id, percent]) => [projects?.find((p) => p.id === id)?.name ?? id, percent])) })));
      XLSX.utils.book_append_sheet(wb, contributionsSheet, "Contributions");
    }
    XLSX.writeFile(wb, `archipoint-rapport-presences.xlsx`);
    setBusy(null);
    toast.success("Export Excel généré");
  }

  async function exportPdf() {
    setBusy("pdf");
    try {
      const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    doc.setFontSize(18);
    doc.text("ArchiPoint. — Rapport de présences", 40, 50);
    doc.setFontSize(10);
    doc.text(`Pôle : ${department === "all" ? "Tous" : department} · ${rows.length} collaborateurs`, 40, 70);
    let y = 100;
    doc.text("Collaborateur", 40, y);
    doc.text("Pôle", 250, y);
    doc.text("Heures", 380, y);
    doc.text("Taux", 460, y);
    y += 12;
    doc.line(40, y, 555, y);
    y += 18;
    rows.forEach((e) => {
      if (y > 780) {
        doc.addPage();
        y = 60;
      }
      doc.text(`${e.firstName} ${e.lastName}`, 40, y);
      doc.text(e.department, 250, y);
      doc.text(String(e.monthHours), 380, y);
      doc.text(`${e.attendanceRate} %`, 460, y);
      y += 16;
    });
    if (user && ["Direction", "RH"].includes(user.role)) {
      doc.addPage(); doc.setFontSize(18); doc.text("Contributions par projet", 40, 50); doc.setFontSize(10);
      let cy = 82; doc.text("Projet", 40, cy); doc.text("Somme des %", 300, cy); doc.text("Collaborateurs", 420, cy); cy += 18;
      contributionSummary.forEach((item) => { if (cy > 780) { doc.addPage(); cy = 60; } doc.text(item.name.slice(0, 45), 40, cy); doc.text(String(item.percentTotal), 300, cy); doc.text(String(item.employees.size), 420, cy); cy += 16; });
    }
      doc.save("archipoint-rapport-presences.pdf");
      toast.success("Export PDF généré");
    } catch (error) {
      console.error("[ArchiPoint] PDF export failed:", error);
      toast.error("Impossible de générer le PDF", { description: error instanceof Error ? error.message : "Une erreur inattendue est survenue." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Analyse"
        title="Rapports"
        description="Synthèses de présence par pôle et par période, exportables en Excel ou PDF pour la direction."
        actions={
          <>
            <Button variant="outline" onClick={exportExcel} disabled={!employees || busy !== null}>
              <FileSpreadsheet className="size-4" /> Excel
            </Button>
            <Button onClick={exportPdf} disabled={!employees || busy !== null}>
              <FileText className="size-4" /> PDF
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Heures cumulées" value={metrics?.monthHours ?? 0} unit="h" loading={!metrics} accent />
        <KpiCard label="Moyenne journalière" value={metrics?.dailyAverage ?? 0} unit="h" loading={!metrics} />
        <KpiCard label="Taux de présence" value={metrics?.attendanceRate ?? 0} unit="%" loading={!metrics} />
        <KpiCard label="Collaborateurs" value={rows.length} loading={!employees} icon={PieIcon} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Assiduité par pôle" description="Taux moyen de présence">
          <div className="h-72">
            {!metrics ? (
              <TableSkeleton rows={6} cols={2} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.byDepartment}>
                  <CartesianGrid stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--color-muted-foreground)" fontSize={11} />
                  <YAxis stroke="var(--color-muted-foreground)" fontSize={11} unit="%" />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="taux" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel title="Répartition des statuts" description="Sur l'ensemble de la période">
          <div className="h-72">
            {!metrics ? (
              <TableSkeleton rows={6} cols={2} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={metrics.statusSplit} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95}>
                    {metrics.statusSplit.map((entry, i) => (
                      <Cell key={entry.key} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>
      </div>

      <Panel
        title="Détail par collaborateur"
        description={`${rows.length} lignes`}
        bodyClassName="p-0"
        actions={
          <div className="flex items-center gap-2">
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Pôle" />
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
            <Download className="size-4 text-muted-foreground" />
          </div>
        }
      >
        {!employees ? (
          <div className="p-5">
            <TableSkeleton rows={8} cols={6} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3 font-normal">Collaborateur</th>
                  <th className="px-5 py-3 font-normal">Pôle</th>
                  <th className="px-5 py-3 font-normal">Heures mois</th>
                  <th className="px-5 py-3 font-normal">Retards</th>
                  <th className="px-5 py-3 font-normal">Absences</th>
                  <th className="px-5 py-3 font-normal">Taux</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((e) => (
                  <tr key={e.id} className="transition-colors hover:bg-surface">
                    <td className="px-5 py-3">
                      {e.firstName} {e.lastName}
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{e.department}</td>
                    <td className="px-5 py-3 tabular-nums">{e.monthHours}</td>
                    <td className="px-5 py-3 tabular-nums">{e.lateCount}</td>
                    <td className="px-5 py-3 tabular-nums">{e.absenceCount}</td>
                    <td className="px-5 py-3 tabular-nums">{e.attendanceRate} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {user && ["Direction", "RH"].includes(user.role) && (
        <Panel title="Contributions par projet" description="Déclarations enregistrées ce mois-ci. Les pourcentages cumulés correspondent aux contributions déclarées, pas à l'avancement du projet." bodyClassName="p-0">
          {contributionsLoading ? <div className="p-5"><TableSkeleton rows={4} cols={3} /></div> : contributionSummary.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground"><th className="px-5 py-3 font-normal">Projet</th><th className="px-5 py-3 font-normal">Contributions cumulées (%)</th><th className="px-5 py-3 font-normal">Collaborateurs</th><th className="px-5 py-3 font-normal">Déclarations</th></tr></thead>
                <tbody className="divide-y divide-border">{contributionSummary.map((item) => <tr key={item.projectId}><td className="px-5 py-3 font-medium">{item.name}</td><td className="px-5 py-3 tabular-nums">{item.percentTotal}%</td><td className="px-5 py-3 tabular-nums">{item.employees.size}</td><td className="px-5 py-3 tabular-nums">{item.declarations}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <p className="p-6 text-sm text-muted-foreground">Aucune contribution enregistrée ce mois-ci.</p>}
        </Panel>
      )}
    </div>
  );
}
import { createFileRoute } from "@tanstack/react-router";
import { Construction, Coins, FileSpreadsheet, FileText, Timer, TrendingUp, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { KpiCard, PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { ChangeTimeline } from "@/components/kit/history";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEmployees, usePayroll } from "@/data/hooks";
import { matches } from "@/lib/search";
import { useAuth } from "@/lib/auth";
import { buildReportPdf } from "@/lib/pdf";
import { useSettings } from "@/lib/settings";

export const Route = createFileRoute("/paie")({
  head: () => ({
    meta: [
      { title: "Paie simplifiée — ArchiPoint." },
      {
        name: "description",
        content:
          "Calcul de la paie mensuelle depuis les pointages : heures régulières, heures supplémentaires, retenues et net à payer.",
      },
      { property: "og:title", content: "Paie simplifiée — ArchiPoint." },
      {
        property: "og:description",
        content: "Masse salariale, heures supplémentaires et retenues calculées depuis les présences.",
      },
      { property: "og:url", content: "/paie" },
    ],
    links: [{ rel: "canonical", href: "/paie" }],
  }),
  component: PayrollPage,
});

function monthOptions() {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { value, label: d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) };
  });
}

function Page() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Construction className="size-7" />
        </div>
        <p className="text-[0.65rem] uppercase tracking-[0.22em] text-muted-foreground">Paie</p>
        <h1 className="mt-2 text-2xl font-semibold">Module en construction</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Les fondations sont posées, mais le chantier n’est pas encore livré. 🏗️
          <br />
          On termine les plans de paie avant de vous ouvrir les portes.
        </p>
      </div>
    </div>
  );
}

function PayrollPage() {
  const months = useMemo(monthOptions, []);
  const [month, setMonth] = useState(months[0]!.value);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const { data: lines } = usePayroll(month);
  const { data: employees } = useEmployees();
  const { settings } = useSettings();
  const { user, can } = useAuth();

  const departments = useMemo(() => [...new Set((employees ?? []).map((e) => e.department))], [employees]);

  const rows = useMemo(
    () =>
      (lines ?? [])
        .filter((l) => department === "all" || l.department === department)
        .filter((l) => matches(query, l.name, l.employeeNumber, l.department))
        .sort((a, b) => b.netPay - a.netPay),
    [lines, department, query],
  );

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, l) => ({
          net: acc.net + l.netPay,
          hours: acc.hours + l.regularHours,
          overtime: acc.overtime + l.overtimeHours,
          deduction: acc.deduction + l.deduction,
        }),
        { net: 0, hours: 0, overtime: 0, deduction: 0 },
      ),
    [rows],
  );

  const monthLabel = months.find((m) => m.value === month)?.label ?? month;

  const money = (value: number) =>
    `${Math.round(value).toLocaleString("fr-FR")} ${settings.currency}`;

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.json_to_sheet(
      rows.map((l) => ({
        Matricule: l.employeeNumber,
        Collaborateur: l.name,
        "Pôle": l.department,
        Contrat: l.contract,
        "Jours travaillés": l.days,
        "Heures régulières": l.regularHours,
        "Heures supp.": l.overtimeHours,
        "Retards (min)": l.lateMinutes,
        Absences: l.absenceDays,
        "Salaire de base": l.basePay,
        "Heures supp. payées": l.overtimePay,
        "Retenues": l.deduction,
        "Net à payer": l.netPay,
      })),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Paie");
    XLSX.writeFile(wb, `archipoint-paie-${month}.xlsx`);
    toast.success("Journal de paie exporté");
  }

  async function exportPdf() {
    await buildReportPdf({
      fileName: `archipoint-journal-paie-${month}.pdf`,
      title: "Journal de paie",
      subtitle: `Période ${monthLabel} · ${rows.length} collaborateurs`,
      meta: [
        { label: "Période", value: monthLabel },
        { label: "Net total", value: money(totals.net) },
        { label: "Taux horaire", value: `${settings.hourlyRate} ${settings.currency}/h` },
        { label: "Établi par", value: user?.name ?? "ArchiPoint." },
      ],
      cover: true,
      landscape: true,
      sections: [
        {
          title: "Récapitulatif mensuel",
          subtitle: "Heures, retenues et net à payer par collaborateur",
          kpis: [
            { label: "Net total", value: money(totals.net) },
            { label: "Heures régulières", value: `${Math.round(totals.hours)} h` },
            { label: "Heures supp.", value: `${Math.round(totals.overtime)} h` },
            { label: "Retenues", value: money(totals.deduction) },
          ],
          columns: [
            { header: "Collaborateur", width: 2.2 },
            { header: "Pôle", width: 1.2 },
            { header: "Jours", align: "right" },
            { header: "Heures", align: "right" },
            { header: "H. supp.", align: "right" },
            { header: "Retenues", width: 1.3, align: "right" },
            { header: "Net à payer", width: 1.4, align: "right" },
          ],
          rows: rows.map((l) => [
            l.name,
            l.department,
            String(l.days),
            String(l.regularHours),
            String(l.overtimeHours),
            money(l.deduction),
            money(l.netPay),
          ]),
          emptyLabel: "Aucune ligne de paie sur la période.",
        },
      ],
    });
    toast.success("Journal de paie généré");
  }

  /** Bulletin de paie individuel (une page par collaborateur). */
  async function payslip(line: (typeof rows)[number]) {
    await buildReportPdf({
      fileName: `archipoint-bulletin-${line.employeeNumber}-${month}.pdf`,
      title: `Bulletin de paie — ${line.name}`,
      subtitle: `${line.department} · ${line.contract} · Période ${monthLabel}`,
      meta: [
        { label: "Matricule", value: line.employeeNumber },
        { label: "Période", value: monthLabel },
        { label: "Net à payer", value: money(line.netPay) },
        { label: "Émis par", value: user?.name ?? "ArchiPoint." },
      ],
      cover: true,
      sections: [
        {
          title: "Temps de travail",
          subtitle: "Données issues des pointages validés",
          kpis: [
            { label: "Jours travaillés", value: String(line.days) },
            { label: "Heures régulières", value: `${line.regularHours} h` },
            { label: "Heures supp.", value: `${line.overtimeHours} h` },
            { label: "Retards cumulés", value: `${line.lateMinutes} min` },
          ],
          columns: [
            { header: "Rubrique", width: 2.4 },
            { header: "Base", width: 1.2, align: "right" },
            { header: "Taux", width: 1.2, align: "right" },
            { header: "Montant", width: 1.3, align: "right" },
          ],
          rows: [
            [
              "Salaire de base",
              `${line.regularHours} h`,
              `${settings.hourlyRate} ${settings.currency}`,
              money(line.basePay),
            ],
            [
              "Heures supplémentaires",
              `${line.overtimeHours} h`,
              `x${settings.overtimeMultiplier}`,
              money(line.overtimePay),
            ],
            ["Retenues (retards / absences)", `${line.absenceDays} j`, "—", `-${money(line.deduction)}`],
            ["Net à payer", "—", "—", money(line.netPay)],
          ],
          notes: [
            `Pause de ${settings.pauseMinutes} min déduite par journée travaillée.`,
            "Document généré automatiquement par ArchiPoint. — à valider par la Direction avant règlement.",
          ],
        },
      ],
    });
    toast.success("Bulletin individuel généré", { description: line.name });
  }


  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ressources humaines"
        title="Paie simplifiée"
        description={`Calcul automatique depuis les pointages : ${settings.hourlyRate} ${settings.currency}/h, majoration heures supplémentaires ×${settings.overtimeMultiplier}, pause de ${settings.pauseMinutes} min déduite.`}
        actions={
          can("export") ? (
            <>
              <Button variant="outline" onClick={exportExcel} disabled={!lines}>
                <FileSpreadsheet className="size-4" /> Excel
              </Button>
              <Button onClick={exportPdf} disabled={!lines}>
                <FileText className="size-4" /> PDF
              </Button>
            </>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Masse salariale nette" value={money(totals.net)} icon={Coins} accent loading={!lines} />
        <KpiCard label="Heures régulières" value={Math.round(totals.hours)} unit="h" icon={Timer} loading={!lines} />
        <KpiCard
          label="Heures supplémentaires"
          value={Math.round(totals.overtime)}
          unit="h"
          icon={TrendingUp}
          loading={!lines}
        />
        <KpiCard label="Collaborateurs" value={rows.length} icon={Users} loading={!lines} />
      </div>

      <Panel
        title="Journal de paie"
        description={`${rows.length} lignes · retenues ${money(totals.deduction)}`}
        bodyClassName="p-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher…"
              className="h-9 w-40"
            />
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger className="h-9 w-36">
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
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger className="h-9 w-44">
                <SelectValue placeholder="Période" />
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
        }
      >
        {!lines ? (
          <div className="p-5">
            <TableSkeleton rows={8} cols={7} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3 font-normal">Collaborateur</th>
                  <th className="px-5 py-3 font-normal">Pôle</th>
                  <th className="px-5 py-3 font-normal">Jours</th>
                  <th className="px-5 py-3 font-normal">Heures</th>
                  <th className="px-5 py-3 font-normal">H. supp.</th>
                  <th className="px-5 py-3 font-normal">Retards</th>
                  <th className="px-5 py-3 font-normal">Retenues</th>
                  <th className="px-5 py-3 font-normal">Net à payer</th>
                  <th className="px-5 py-3 text-right font-normal">Bulletin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((l) => (
                  <tr key={l.employeeId} className="transition-colors hover:bg-surface">
                    <td className="px-5 py-3">
                      <span className="block truncate">{l.name}</span>
                      <span className="block text-xs text-muted-foreground">{l.employeeNumber} · {l.contract}</span>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{l.department}</td>
                    <td className="px-5 py-3 tabular-nums">{l.days}</td>
                    <td className="px-5 py-3 tabular-nums">{l.regularHours}</td>
                    <td className="px-5 py-3 tabular-nums">{l.overtimeHours}</td>
                    <td className="px-5 py-3 tabular-nums text-muted-foreground">{l.lateMinutes} min</td>
                    <td className="px-5 py-3 tabular-nums text-destructive">-{money(l.deduction)}</td>
                    <td className="px-5 py-3 font-medium tabular-nums">{money(l.netPay)}</td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        onClick={() => void payslip(l)}
                        aria-label={`Bulletin de paie de ${l.name}`}
                      >
                        <FileText className="size-4" /> Bulletin
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Historique des modifications RH" description={`Session : ${user?.role ?? "—"}`}>
        <ChangeTimeline scope="rh" limit={8} emptyHint="Les corrections de pointage et imports apparaîtront ici." />
      </Panel>
    </div>
  );
}
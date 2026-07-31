import { createFileRoute, Link } from "@tanstack/react-router";
import { ChangeTimeline } from "@/components/kit/history";
import { ArrowLeft, CalendarDays, Clock, Mail, Phone, Timer, TrendingUp } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { KpiCard, Panel, Progress, StatusBadge } from "@/components/kit";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { initials } from "@/data/demo";
import { useAttendance, useEmployee, useEmployees } from "@/data/hooks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/employes/$id")({
  head: ({ params }) => ({
    meta: [
      { title: `Fiche collaborateur — ArchiPoint.` },
      { name: "description", content: "Fiche détaillée : heures, présences, retards, justifications et comparaison entreprise." },
      { property: "og:title", content: "Fiche collaborateur — ArchiPoint." },
      { property: "og:description", content: "Suivi individuel d'assiduité et d'heures travaillées." },
      { property: "og:url", content: `/employes/${params.id}` },
    ],
    links: [{ rel: "canonical", href: `/employes/${params.id}` }],
  }),
  component: EmployeeDetail,
});

const STATUS_DOT: Record<string, string> = {
  present: "bg-success",
  late: "bg-warning",
  justified: "bg-info",
  absent: "bg-destructive",
};

function EmployeeDetail() {
  const { id } = Route.useParams();
  const { data: employee, isLoading } = useEmployee(id);
  const { data: employees } = useEmployees();
  const { data: attendance } = useAttendance();

  const rows = (attendance ?? []).filter((a) => a.employeeId === id);
  const companyAverage = employees?.length
    ? Math.round(employees.reduce((s, e) => s + e.attendanceRate, 0) / employees.length)
    : 0;

  const trend = Array.from({ length: 6 }, (_, i) => {
    const slice = rows.slice(i * 3, i * 3 + 3);
    return {
      label: `S-${6 - i}`,
      heures: Number(slice.reduce((s, r) => s + r.hours, 0).toFixed(1)),
      moyenne: 36 + (i % 3),
    };
  }).reverse();

  if (isLoading || !employee) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-40 w-full" />
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const seniorityYears = (
    (Date.now() - new Date(employee.hiredAt).getTime()) /
    (1000 * 60 * 60 * 24 * 365)
  ).toFixed(1);

  return (
    <div className="space-y-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/employes">
          <ArrowLeft className="size-4" /> Retour à l'annuaire
        </Link>
      </Button>

      <section className="surface-panel p-6 sm:p-8">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-6 sm:flex sm:justify-between">
          <div className="flex min-w-0 items-center gap-5">
            <Avatar className="size-20 shrink-0 sm:size-24">
              <AvatarImage src={employee.photo} alt={`${employee.firstName} ${employee.lastName}`} />
              <AvatarFallback>{initials(employee.firstName, employee.lastName)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-[0.66rem] uppercase tracking-[0.22em] text-muted-foreground">{employee.department}</p>
              <h1 className="mt-1 truncate text-display text-3xl">
                {employee.firstName} {employee.lastName}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {employee.role} · {employee.contract} · {employee.site}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="size-3.5" /> {employee.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="size-3.5" /> {employee.phone}
                </span>
              </div>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <StatusBadge status={employee.status} />
            <p className="mt-3 text-xs text-muted-foreground">
              Ancienneté <span className="text-foreground">{seniorityYears} ans</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Entrée le {new Date(employee.hiredAt).toLocaleDateString("fr-FR")}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Heures du mois" value={employee.monthHours} unit="h" icon={Timer} accent />
        <KpiCard label="Heures de l'année" value={employee.yearHours} unit="h" icon={CalendarDays} />
        <KpiCard label="Retards" value={employee.lateCount} icon={Clock} />
        <KpiCard label="Justifications" value={employee.justifiedCount} icon={TrendingUp} />
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Heures travaillées" description="6 dernières semaines vs moyenne entreprise" bodyClassName="p-3 pt-5">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="label" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  background: "var(--color-popover)",
                  border: "1px solid var(--color-border)",
                  borderRadius: "0.6rem",
                  fontSize: "0.75rem",
                }}
              />
              <Line type="monotone" dataKey="heures" stroke="var(--color-chart-1)" strokeWidth={2.4} dot={false} />
              <Line
                type="monotone"
                dataKey="moyenne"
                stroke="var(--color-chart-3)"
                strokeWidth={1.6}
                strokeDasharray="5 4"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Comparaison entreprise" bodyClassName="p-3 pt-5">
          <ResponsiveContainer width="100%" height={200}>
            <RadialBarChart
              data={[{ name: "Assiduité", value: employee.attendanceRate, fill: "var(--color-chart-1)" }]}
              innerRadius="70%"
              outerRadius="100%"
              startAngle={200}
              endAngle={-20}
            >
              <RadialBar dataKey="value" cornerRadius={8} background />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="space-y-3 px-2">
            <div>
              <div className="flex justify-between text-xs">
                <span>Collaborateur</span>
                <span className="tabular-nums">{employee.attendanceRate} %</span>
              </div>
              <Progress value={employee.attendanceRate} className="mt-1.5" />
            </div>
            <div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Moyenne entreprise</span>
                <span className="tabular-nums">{companyAverage} %</span>
              </div>
              <Progress value={companyAverage} className="mt-1.5 opacity-50" />
            </div>
          </div>
        </Panel>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Panel title="Calendrier de présence" description="30 derniers jours">
          <div className="grid grid-cols-7 gap-2">
            {rows.map((r) => (
              <div
                key={r.id}
                title={`${new Date(r.date).toLocaleDateString("fr-FR")} — ${r.status}`}
                className="group flex aspect-square flex-col items-center justify-center rounded-md border border-border text-[0.6rem] text-muted-foreground transition-transform duration-200 hover:scale-105"
              >
                <span className="tabular-nums">{new Date(r.date).getDate()}</span>
                <span className={cn("mt-1 size-1.5 rounded-full", STATUS_DOT[r.status])} />
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
            {Object.entries(STATUS_DOT).map(([k, c]) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn("size-1.5 rounded-full", c)} /> {k}
              </span>
            ))}
          </div>
        </Panel>

        <Panel title="Historique de présence" bodyClassName="p-0">
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3 font-normal">Date</th>
                  <th className="px-5 py-3 font-normal">Entrée</th>
                  <th className="px-5 py-3 font-normal">Sortie</th>
                  <th className="px-5 py-3 font-normal">Heures</th>
                  <th className="px-5 py-3 font-normal">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-surface">
                    <td className="px-5 py-2.5 tabular-nums">{new Date(r.date).toLocaleDateString("fr-FR")}</td>
                    <td className="px-5 py-2.5 tabular-nums text-muted-foreground">{r.checkIn ?? "—"}</td>
                    <td className="px-5 py-2.5 tabular-nums text-muted-foreground">{r.checkOut ?? "—"}</td>
                    <td className="px-5 py-2.5 tabular-nums">{r.hours.toFixed(1)}</td>
                    <td className="px-5 py-2.5">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </section>
      <Panel
        title="Historique de la fiche"
        description="Toutes les modifications apportées à ce collaborateur."
      >
        <ChangeTimeline scope="employe" entityId={id} emptyHint="Aucune modification sur cette fiche." />
      </Panel>

    </div>
  );
}
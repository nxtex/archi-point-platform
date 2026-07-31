import { createFileRoute } from "@tanstack/react-router";
import { CalendarX2, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, PageHeader, Panel, StatusBadge, TableSkeleton } from "@/components/kit";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { initials } from "@/data/demo";
import { useAttendance, useEmployees, useSites } from "@/data/hooks";

export const Route = createFileRoute("/presences")({
  head: () => ({
    meta: [
      { title: "Présences — ArchiPoint." },
      { name: "description", content: "Tableau de présence global : statut par jour, commentaires, historique et filtres avancés." },
      { property: "og:title", content: "Présences — ArchiPoint." },
      { property: "og:description", content: "Registre consolidé des présences, retards et justifications." },
      { property: "og:url", content: "/presences" },
    ],
    links: [{ rel: "canonical", href: "/presences" }],
  }),
  component: AttendancePage,
});

function AttendancePage() {
  const { data: attendance } = useAttendance();
  const { data: employees } = useEmployees();
  const { data: sites } = useSites();
  const [status, setStatus] = useState("all");
  const [site, setSite] = useState("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(40);

  const rows = useMemo(() => {
    return (attendance ?? []).filter((r) => {
      const emp = employees?.find((e) => e.id === r.employeeId);
      const name = emp ? `${emp.firstName} ${emp.lastName}` : r.employeeId;
      return (
        (status === "all" || r.status === status) &&
        (site === "all" || r.site === site) &&
        name.toLowerCase().includes(query.toLowerCase())
      );
    });
  }, [attendance, employees, status, site, query]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ressources humaines"
        title="Présences"
        description="Registre global consolidé des pointages, avec statut journalier, commentaires et filtres avancés."
      />

      <Panel title={`${rows.length} enregistrements`} bodyClassName="p-0">
        <div className="grid gap-3 border-b border-border p-4 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un collaborateur…" className="pl-9" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="lg:w-44"><SelectValue placeholder="Statut" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              <SelectItem value="present">Présent</SelectItem>
              <SelectItem value="late">Retard</SelectItem>
              <SelectItem value="justified">Justifié</SelectItem>
              <SelectItem value="absent">Absent</SelectItem>
            </SelectContent>
          </Select>
          <Select value={site} onValueChange={setSite}>
            <SelectTrigger className="lg:w-52"><SelectValue placeholder="Chantier" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les chantiers</SelectItem>
              {(sites ?? []).map((s) => (
                <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {!attendance || !employees ? (
          <div className="p-5"><TableSkeleton rows={10} cols={6} /></div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={CalendarX2}
            title="Aucun pointage"
            description="Aucun enregistrement ne correspond à ces filtres. Ajustez la période ou le chantier sélectionné."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="px-5 py-3 font-normal">Collaborateur</th>
                    <th className="px-5 py-3 font-normal">Date</th>
                    <th className="px-5 py-3 font-normal">Entrée</th>
                    <th className="px-5 py-3 font-normal">Sortie</th>
                    <th className="px-5 py-3 font-normal">Heures</th>
                    <th className="px-5 py-3 font-normal">Chantier</th>
                    <th className="px-5 py-3 font-normal">Statut</th>
                    <th className="px-5 py-3 font-normal">Commentaire</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.slice(0, limit).map((r) => {
                    const emp = employees.find((e) => e.id === r.employeeId);
                    return (
                      <tr key={r.id} className="hover:bg-surface">
                        <td className="px-5 py-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar className="size-7 shrink-0">
                              <AvatarImage src={emp?.photo} alt="" />
                              <AvatarFallback>{emp ? initials(emp.firstName, emp.lastName) : "—"}</AvatarFallback>
                            </Avatar>
                            <span className="truncate">{emp ? `${emp.firstName} ${emp.lastName}` : r.employeeId}</span>
                          </div>
                        </td>
                        <td className="px-5 py-2.5 tabular-nums">{new Date(r.date).toLocaleDateString("fr-FR")}</td>
                        <td className="px-5 py-2.5 tabular-nums text-muted-foreground">{r.checkIn ?? "—"}</td>
                        <td className="px-5 py-2.5 tabular-nums text-muted-foreground">{r.checkOut ?? "—"}</td>
                        <td className="px-5 py-2.5 tabular-nums">{r.hours.toFixed(1)}</td>
                        <td className="px-5 py-2.5 text-muted-foreground">{r.site}</td>
                        <td className="px-5 py-2.5"><StatusBadge status={r.status} /></td>
                        <td className="max-w-[220px] px-5 py-2.5 text-xs text-muted-foreground">
                          <span className="line-clamp-1">{r.comment ?? "—"}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {limit < rows.length && (
              <div className="border-t border-border p-4 text-center">
                <Button variant="outline" onClick={() => setLimit((l) => l + 40)}>
                  Charger 40 enregistrements de plus
                </Button>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}

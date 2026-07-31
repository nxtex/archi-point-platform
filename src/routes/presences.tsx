import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CalendarX2, PencilLine, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EmptyState, KpiCard, PageHeader, Panel, StatusBadge, TableSkeleton } from "@/components/kit";
import { ChangeTimeline } from "@/components/kit/history";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { initials } from "@/data/demo";
import { useAnomalies, useAttendance, useEmployees, useSaveAttendance, useSites } from "@/data/hooks";
import { computeDay } from "@/data/rules";
import type { AttendanceRecord } from "@/data/types";
import { useAuth } from "@/lib/auth";
import { matches } from "@/lib/search";
import { useSettings } from "@/lib/settings";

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
  const { data: anomalies } = useAnomalies();
  const { settings } = useSettings();
  const { user, can } = useAuth();
  const saveAttendance = useSaveAttendance();
  const [status, setStatus] = useState("all");
  const [site, setSite] = useState("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(40);
  const [draft, setDraft] = useState<AttendanceRecord | null>(null);

  const nameOf = (id: string) => {
    const emp = employees?.find((e) => e.id === id);
    return emp ? `${emp.firstName} ${emp.lastName}` : id;
  };

  const rows = useMemo(() => {
    return (attendance ?? []).filter((r) => {
      const emp = employees?.find((e) => e.id === r.employeeId);
      const name = emp ? `${emp.firstName} ${emp.lastName}` : r.employeeId;
      return (
        (status === "all" || r.status === status) &&
        (site === "all" || r.site === site) &&
        matches(query, name, r.site, r.date, r.comment)
      );
    });
  }, [attendance, employees, status, site, query]);

  const preview = draft ? computeDay(draft, settings) : null;

  function submit() {
    if (!draft) return;
    saveAttendance.mutate(
      {
        next: draft,
        previous: (attendance ?? []).find((r) => r.id === draft.id) ?? null,
        user: user?.name,
        label: nameOf(draft.employeeId),
      },
      {
        onSuccess: () => {
          toast.success("Pointage mis à jour", {
            description: `${nameOf(draft.employeeId)} · ${new Date(draft.date).toLocaleDateString("fr-FR")}`,
          });
          setDraft(null);
        },
      },
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ressources humaines"
        title="Présences"
        description={`Registre consolidé des pointages. Règles appliquées : ${settings.startAt}–${settings.endAt}, tolérance ${settings.toleranceMinutes} min, pause ${settings.pauseMinutes} min déduite.`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Enregistrements filtrés" value={rows.length} accent loading={!attendance} />
        <KpiCard label="Retards" value={rows.filter((r) => r.status === "late").length} loading={!attendance} />
        <KpiCard label="Absences" value={rows.filter((r) => r.status === "absent").length} loading={!attendance} />
        <KpiCard
          label="Anomalies détectées"
          value={anomalies?.length ?? 0}
          icon={AlertTriangle}
          loading={!anomalies}
        />
      </div>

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
                    <th className="px-5 py-3 font-normal text-right">Action</th>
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
                        <td className="px-5 py-2.5 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={!can("write")}
                            onClick={() => setDraft({ ...r })}
                          >
                            <PencilLine className="size-3.5" /> Corriger
                          </Button>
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

      {anomalies && anomalies.length > 0 && (
        <Panel title="Anomalies à traiter" description="Détectées par les règles horaires" bodyClassName="p-0">
          <ul className="divide-y divide-border">
            {anomalies.slice(0, 8).map(({ row, computed }) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <AlertTriangle className="size-4 shrink-0 text-warning" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{nameOf(row.employeeId)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {new Date(row.date).toLocaleDateString("fr-FR")} · {computed.anomaly}
                  </span>
                </span>
                <Button variant="outline" size="sm" disabled={!can("write")} onClick={() => setDraft({ ...row })}>
                  Corriger
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Historique des corrections RH">
        <ChangeTimeline scope="rh" limit={8} emptyHint="Les corrections de pointage apparaîtront ici." />
      </Panel>

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Corriger un pointage</DialogTitle>
            <DialogDescription>
              {draft
                ? `${nameOf(draft.employeeId)} · ${new Date(draft.date).toLocaleDateString("fr-FR")}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="in">Entrée</Label>
                  <Input
                    id="in"
                    type="time"
                    value={draft.checkIn ?? ""}
                    onChange={(e) => setDraft({ ...draft, checkIn: e.target.value || null })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="out">Sortie</Label>
                  <Input
                    id="out"
                    type="time"
                    value={draft.checkOut ?? ""}
                    onChange={(e) => setDraft({ ...draft, checkOut: e.target.value || null })}
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Statut</Label>
                  <Select
                    value={draft.status}
                    onValueChange={(v) => setDraft({ ...draft, status: v as AttendanceRecord["status"] })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="present">Présent</SelectItem>
                      <SelectItem value="late">Retard</SelectItem>
                      <SelectItem value="justified">Justifié</SelectItem>
                      <SelectItem value="absent">Absent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Chantier</Label>
                  <Select value={draft.site} onValueChange={(v) => setDraft({ ...draft, site: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(sites ?? []).map((s) => (
                        <SelectItem key={s.id} value={s.name}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="justif">Justification / commentaire</Label>
                <Textarea
                  id="justif"
                  value={draft.comment ?? ""}
                  onChange={(e) => setDraft({ ...draft, comment: e.target.value })}
                  placeholder="Certificat médical, mission extérieure, autorisation de la direction…"
                />
              </div>
              {preview && (
                <p className="rounded-lg border border-border bg-surface p-3 text-xs text-muted-foreground">
                  Recalcul : {preview.hours.toFixed(2)} h · retard {preview.lateMinutes} min · heures sup.{" "}
                  {(preview.overtimeMinutes / 60).toFixed(2)} h
                  {preview.anomaly ? ` · ${preview.anomaly}` : ""}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>
              Annuler
            </Button>
            <Button onClick={submit} disabled={!can("write") || saveAttendance.isPending}>
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

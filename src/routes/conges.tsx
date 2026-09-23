import { createFileRoute } from "@tanstack/react-router";
import { CalendarOff, Check, Hourglass, Pencil, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { LeaveDialog } from "@/components/forms/LeaveDialog";
import { EmptyState, KpiCard, PageHeader, Panel, Progress, TableSkeleton } from "@/components/kit";
import { FilterBar } from "@/components/kit/filters";
import { ChangeTimeline } from "@/components/kit/history";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDecideLeave, useDeleteLeave, useLeaveBalances, useLeaves } from "@/data/hooks";
import { LEAVE_TYPES, type LeaveRequest } from "@/data/types";
import { useAuth } from "@/lib/auth";
import { matches } from "@/lib/search";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/conges")({
  head: () => ({
    meta: [
      { title: "Congés et absences — ArchiPoint." },
      {
        name: "description",
        content: "Demandes de congés, validation par la Direction et soldes annuels par collaborateur.",
      },
      { property: "og:title", content: "Congés et absences — ArchiPoint." },
      {
        property: "og:description",
        content: "Workflow de congés : dépôt, validation, décompte des jours ouvrables et soldes annuels.",
      },
      { property: "og:url", content: "/conges" },
    ],
    links: [{ rel: "canonical", href: "/conges" }],
  }),
  component: Page,
});

const STATUS_STYLE: Record<LeaveRequest["status"], string> = {
  "en attente": "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  approuvé: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  refusé: "bg-destructive/12 text-destructive",
  annulé: "bg-muted text-muted-foreground",
};

function Page() {
  const year = String(new Date().getFullYear());
  const { data: leaves } = useLeaves();
  const { data: balances } = useLeaveBalances(year);
  const decide = useDecideLeave();
  const remove = useDeleteLeave();
  const { user, scope } = useAuth();
  const manager = scope === "all";

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<LeaveRequest | null>(null);

  const filtered = useMemo(() => {
    return (leaves ?? []).filter((l) => {
      if (status !== "all" && l.status !== status) return false;
      if (type !== "all" && l.type !== type) return false;
      return matches(query, l.employeeName, l.type, l.department, l.reason, l.status);
    });
  }, [leaves, query, status, type]);

  const pending = (leaves ?? []).filter((l) => l.status === "en attente");
  const approvedDays = (leaves ?? [])
    .filter((l) => l.status === "approuvé" && l.startDate.startsWith(year))
    .reduce((s, l) => s + l.days, 0);
  const myBalance = balances?.find((b) => b.employeeId === user?.employeeId) ?? null;

  function open(leave: LeaveRequest | null) {
    setEditing(leave);
    setDialogOpen(true);
  }

  function act(leave: LeaveRequest, next: LeaveRequest["status"]) {
    decide.mutate(
      { leave, status: next, user: user?.name },
      { onSuccess: () => toast.success(`Demande ${next}`, { description: leave.employeeName }) },
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ressources humaines"
        title="Congés et absences"
        description="Dépôt des demandes, validation hiérarchique, décompte en jours ouvrables et suivi des soldes annuels."
        actions={
          <Button className="min-h-11" onClick={() => open(null)}>
            <Plus className="size-4" /> Nouvelle demande
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Demandes en attente" value={pending.length} icon={Hourglass} accent={pending.length > 0} />
        <KpiCard label={`Jours approuvés ${year}`} value={approvedDays} unit="j" icon={CalendarOff} />
        <KpiCard
          label="Solde personnel restant"
          value={myBalance ? myBalance.remaining : "—"}
          {...(myBalance ? { unit: "j" } : {})}
        />

        <KpiCard label="Demandes suivies" value={(leaves ?? []).length} loading={!leaves} />
      </div>

      <Tabs defaultValue="demandes">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="demandes">Demandes</TabsTrigger>
          <TabsTrigger value="soldes">Soldes {year}</TabsTrigger>
          <TabsTrigger value="historique">Historique</TabsTrigger>
        </TabsList>

        <TabsContent value="demandes" className="mt-4">
          <Panel bodyClassName="p-0">
            <FilterBar
              query={query}
              onQuery={setQuery}
              placeholder="Rechercher un collaborateur, un motif, un type…"
              chips={[
                ...(status !== "all" ? [{ label: `Statut : ${status}`, onClear: () => setStatus("all") }] : []),
                ...(type !== "all" ? [{ label: type, onClear: () => setType("all") }] : []),
              ]}
              onReset={() => {
                setQuery("");
                setStatus("all");
                setType("all");
              }}
            >
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-[170px]">
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  {["en attente", "approuvé", "refusé", "annulé"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger className="w-[190px]">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les types</SelectItem>
                  {LEAVE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterBar>

            {!leaves ? (
              <div className="p-5">
                <TableSkeleton rows={5} cols={5} />
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={CalendarOff}
                  title="Aucune demande"
                  description="Déposez une première demande de congé ou ajustez vos filtres."
                />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {filtered.map((l) => (
                  <li key={l.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">{l.employeeName}</p>
                        <Badge variant="secondary" className={cn("font-normal", STATUS_STYLE[l.status])}>
                          {l.status}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {l.type} · {l.startDate} → {l.endDate} · {l.days} j ouvrables · {l.department}
                      </p>
                      {l.reason && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{l.reason}</p>}
                      {l.decidedBy && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Décision par {l.decidedBy}
                          {l.decidedAt ? ` le ${new Date(l.decidedAt).toLocaleDateString("fr-FR")}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {manager && l.status === "en attente" && (
                        <>
                          <Button size="sm" className="min-h-11" onClick={() => act(l, "approuvé")}>
                            <Check className="size-4" /> Approuver
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-11"
                            onClick={() => act(l, "refusé")}
                          >
                            <X className="size-4" /> Refuser
                          </Button>
                        </>
                      )}
                      {manager && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Modifier la demande de ${l.employeeName}`}
                          className="min-h-11 min-w-11"
                          onClick={() => open(l)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      )}
                      {!manager && l.employeeId === user?.employeeId && ["en attente", "approuvé"].includes(l.status) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-11"
                          onClick={() => act(l, "annulé")}
                        >
                          <X className="size-4" /> Annuler
                        </Button>
                      )}
                      {manager && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Supprimer la demande de ${l.employeeName}`}
                          className="min-h-11 min-w-11 text-destructive"
                          onClick={() =>
                            remove.mutate(
                              { leave: l, user: user?.name },
                              { onSuccess: () => toast.success("Demande supprimée") },
                            )
                          }
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="soldes" className="mt-4">
          <Panel
            title={`Soldes de congés annuels ${year}`}
            description="Quota, jours pris, demandes en attente et solde restant."
            bodyClassName="p-0"
          >
            {!balances ? (
              <div className="p-5">
                <TableSkeleton rows={6} cols={4} />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {balances.map((b) => (
                  <li key={b.employeeId} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_200px] sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{b.employeeName}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {b.department} · quota {b.quota} j · pris {b.taken} j · en attente {b.pending} j
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Solde</span>
                        <span className="font-medium text-foreground">{b.remaining} j</span>
                      </div>
                      <Progress className="mt-1.5" value={b.quota ? (b.taken / b.quota) * 100 : 0} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="historique" className="mt-4">
          <Panel title="Historique des congés" description="Dépôts, validations et refus tracés.">
            <ChangeTimeline scope="conge" limit={20} emptyHint="Aucun mouvement de congé enregistré." />
          </Panel>
        </TabsContent>
      </Tabs>

      <LeaveDialog leave={editing} open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}

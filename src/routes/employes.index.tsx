import { createFileRoute, Link } from "@tanstack/react-router";
import { Copy, MailPlus, Pencil, Plus, Trash2, UserRoundX } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EmployeeDialog } from "@/components/forms/EmployeeDialog";
import { EmptyState, PageHeader, Panel, Progress, StatusBadge, TableSkeleton } from "@/components/kit";
import { FilterBar } from "@/components/kit/filters";
import { ChangeTimeline } from "@/components/kit/history";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { initials } from "@/data/demo";
import { invitationStatus } from "@/data/accounts";
import { useEmployees, useInvitations, useRevokeInvitation, useSites } from "@/data/hooks";
import { invitationLink } from "@/lib/firebase-invitations";
import { DEPARTMENTS, type Employee } from "@/data/types";
import { useAuth } from "@/lib/auth";
import { matches } from "@/lib/search";

export const Route = createFileRoute("/employes/")({
  head: () => ({
    meta: [
      { title: "Employés — ArchiPoint." },
      { name: "description", content: "Annuaire des collaborateurs Archimed : fonction, pôle, chantier et performance." },
      { property: "og:title", content: "Employés — ArchiPoint." },
      { property: "og:description", content: "Annuaire premium des collaborateurs, de leur chantier et de leur assiduité." },
      { property: "og:url", content: "/employes" },
    ],
    links: [{ rel: "canonical", href: "/employes" }],
  }),
  component: EmployeesPage,
});

function EmployeesPage() {
  const { data: employees } = useEmployees();
  const { data: sites } = useSites();
  const { user, canManageAccounts, scope } = useAuth();
  const { data: invitations } = useInvitations();
  const revoke = useRevokeInvitation();
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [status, setStatus] = useState("all");
  const [site, setSite] = useState("all");
  const [editing, setEditing] = useState<Employee | null>(null);
  const [dialog, setDialog] = useState(false);

  const filtered = useMemo(
    () =>
      (employees ?? []).filter(
        (e) =>
          matches(query, e.firstName, e.lastName, e.role, e.site, e.email, e.employeeNumber, e.department, e.contract) &&
          (department === "all" || e.department === department) &&
          (status === "all" || e.status === status) &&
          (site === "all" || e.site === site),
      ),
    [employees, query, department, status, site],
  );

  function reset() {
    setQuery("");
    setDepartment("all");
    setStatus("all");
    setSite("all");
  }

  function openNew() {
    setEditing(null);
    setDialog(true);
  }

  function openEdit(employee: Employee) {
    setEditing(employee);
    setDialog(true);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ressources humaines"
        title={scope === "self" ? "Mon dossier" : "Employés"}
        description={
          scope === "self"
            ? "Votre fiche collaborateur : rattachement, contrat et assiduité. Les dossiers des autres collaborateurs ne sont pas accessibles avec votre rôle."
            : "Annuaire complet des collaborateurs, rattachement aux chantiers, suivi d'assiduité et fiches détaillées."
        }
        actions={
          canManageAccounts ? (
            <Button onClick={openNew}>
              <Plus className="size-4" /> Nouvel employé
            </Button>
          ) : null
        }
      />

      {canManageAccounts && (
        <Panel
          title="Invitations en cours"
          description="Chaque nouveau collaborateur reçoit un lien pour définir son mot de passe, sa photo et ses informations."
          bodyClassName="p-0"
        >
          {!invitations || invitations.length === 0 ? (
            <EmptyState
              icon={MailPlus}
              title="Aucune invitation"
              description="Créez un collaborateur avec l'option d'invitation activée pour générer son lien d'inscription."
            />
          ) : (
            <ul className="divide-y divide-border">
              {invitations.map((invitation) => {
                const status = invitationStatus(invitation);
                return (
                  <li key={invitation.token} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{invitation.employeeName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {invitation.email} · rôle {invitation.role} · {status}
                      </p>
                    </div>
                    {status === "en attente" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard
                            .writeText(invitationLink(invitation))
                            .then(() => toast.success("Lien d'inscription copié"))
                            .catch(() => toast.error("Copie impossible"));
                        }}
                      >
                        <Copy className="size-3.5" /> Copier le lien
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => revoke.mutate({ invitation, user: user?.name })}
                    >
                      <Trash2 className="size-3.5" /> Révoquer
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      <Panel
        title={`${filtered.length} collaborateur${filtered.length > 1 ? "s" : ""}`}
        description="Recherche multi-mots et filtres croisés (pôle, statut, chantier)"
        bodyClassName="p-0"
      >
        <FilterBar
          query={query}
          onQuery={setQuery}
          placeholder="Rechercher un nom, un matricule, une fonction, un chantier…"
          onReset={reset}
          chips={[
            ...(department !== "all" ? [{ label: department, onClear: () => setDepartment("all") }] : []),
            ...(status !== "all" ? [{ label: `Statut : ${status}`, onClear: () => setStatus("all") }] : []),
            ...(site !== "all" ? [{ label: site, onClear: () => setSite("all") }] : []),
          ]}
        >
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger className="w-[170px]">
              <SelectValue placeholder="Pôle" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les pôles</SelectItem>
              {DEPARTMENTS.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={site} onValueChange={setSite}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Chantier" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les chantiers</SelectItem>
              {(sites ?? []).map((s) => (
                <SelectItem key={s.id} value={s.name}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              <SelectItem value="active">Actif</SelectItem>
              <SelectItem value="leave">En congé</SelectItem>
              <SelectItem value="inactive">Inactif</SelectItem>
            </SelectContent>
          </Select>
        </FilterBar>

        {!employees ? (
          <div className="p-5">
            <TableSkeleton rows={8} cols={6} />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={UserRoundX}
            title="Aucun collaborateur"
            description="Aucun résultat ne correspond à vos filtres. Réinitialisez la recherche pour afficher l'annuaire complet."
            action={
              <Button variant="outline" onClick={reset}>
                Réinitialiser
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3 font-normal">Collaborateur</th>
                  <th className="px-5 py-3 font-normal">Fonction</th>
                  <th className="px-5 py-3 font-normal">Pôle</th>
                  <th className="px-5 py-3 font-normal">Chantier</th>
                  <th className="px-5 py-3 font-normal">Assiduité</th>
                  <th className="px-5 py-3 font-normal">Statut</th>
                  <th className="px-5 py-3 text-right font-normal">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((e) => (
                  <tr key={e.id} className="transition-colors hover:bg-surface">
                    <td className="px-5 py-3">
                      <Link to="/employes/$id" params={{ id: e.id }} className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-9 shrink-0">
                          <AvatarImage src={e.photo} alt="" />
                          <AvatarFallback>{initials(e.firstName, e.lastName)}</AvatarFallback>
                        </Avatar>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {e.firstName} {e.lastName}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {e.employeeNumber} · {e.email}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-5 py-3">{e.role}</td>
                    <td className="px-5 py-3 text-muted-foreground">{e.department}</td>
                    <td className="px-5 py-3">
                      <Link
                        to="/chantiers"
                        className="text-primary underline-offset-4 hover:underline"
                        aria-label={`Chantier ${e.site}`}
                      >
                        {e.site || "—"}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <Progress value={e.attendanceRate} className="w-20" />
                        <span className="tabular-nums text-xs">{e.attendanceRate} %</span>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={e.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canManageAccounts ? (
                        <Button variant="ghost" size="sm" onClick={() => openEdit(e)}>
                          <Pencil className="size-3.5" /> Modifier
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Lecture seule</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {scope === "all" && <Panel
        title="Historique RH"
        description="Créations, mutations de chantier et changements de statut des collaborateurs."
      >
        <ChangeTimeline scope="employe" emptyHint="Modifiez une fiche collaborateur pour alimenter le journal RH." />
      </Panel>}

      <EmployeeDialog employee={editing} open={dialog} onOpenChange={setDialog} />
    </div>
  );
}

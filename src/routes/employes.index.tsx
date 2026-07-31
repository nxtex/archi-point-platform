import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, Search, SlidersHorizontal, UserRoundX } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EmptyState, PageHeader, Panel, Progress, StatusBadge, TableSkeleton } from "@/components/kit";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { initials } from "@/data/demo";
import { useEmployees } from "@/data/hooks";

export const Route = createFileRoute("/employes/")({
  head: () => ({
    meta: [
      { title: "Employés — ArchiPoint." },
      { name: "description", content: "Annuaire des collaborateurs Archimed : fonction, pôle, ancienneté et performance." },
      { property: "og:title", content: "Employés — ArchiPoint." },
      { property: "og:description", content: "Annuaire premium des collaborateurs et de leur performance de présence." },
      { property: "og:url", content: "/employes" },
    ],
    links: [{ rel: "canonical", href: "/employes" }],
  }),
  component: EmployeesPage,
});

function EmployeesPage() {
  const { data: employees } = useEmployees();
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [status, setStatus] = useState("all");

  const filtered = useMemo(() => {
    return (employees ?? []).filter((e) => {
      const matches = `${e.firstName} ${e.lastName} ${e.role} ${e.site}`.toLowerCase().includes(query.toLowerCase());
      return matches && (department === "all" || e.department === department) && (status === "all" || e.status === status);
    });
  }, [employees, query, department, status]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ressources humaines"
        title="Employés"
        description="Annuaire complet des collaborateurs, avec suivi d'assiduité et accès aux fiches détaillées."
        actions={
          <Dialog>
            <DialogTrigger asChild>
              <Button>
                <Plus className="size-4" /> Nouvel employé
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Ajouter un collaborateur</DialogTitle>
                <DialogDescription>Les champs seront reliés au backend lors du branchement.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="fn">Prénom</Label>
                  <Input id="fn" placeholder="Camille" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ln">Nom</Label>
                  <Input id="ln" placeholder="Sarrazin" />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="fx">Fonction</Label>
                  <Input id="fx" placeholder="Architecte de projet" />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="em">E-mail professionnel</Label>
                  <Input id="em" type="email" placeholder="prenom.nom@archimed.studio" />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => toast.success("Collaborateur enregistré")}>Enregistrer</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <Panel
        title={`${filtered.length} collaborateurs`}
        description="Filtres rapides"
        bodyClassName="p-0"
        actions={<SlidersHorizontal className="size-4 text-muted-foreground" />}
      >
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un nom, une fonction, un chantier…"
              className="pl-9"
            />
          </div>
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger className="sm:w-44">
              <SelectValue placeholder="Pôle" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les pôles</SelectItem>
              {["Conception", "Chantier", "BIM", "Administration", "Urbanisme"].map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="sm:w-40">
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              <SelectItem value="active">Actif</SelectItem>
              <SelectItem value="leave">En congé</SelectItem>
              <SelectItem value="inactive">Inactif</SelectItem>
            </SelectContent>
          </Select>
        </div>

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
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setDepartment("all");
                  setStatus("all");
                }}
              >
                Réinitialiser
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3 font-normal">Collaborateur</th>
                  <th className="px-5 py-3 font-normal">Fonction</th>
                  <th className="px-5 py-3 font-normal">Pôle</th>
                  <th className="px-5 py-3 font-normal">Entrée</th>
                  <th className="px-5 py-3 font-normal">Assiduité</th>
                  <th className="px-5 py-3 font-normal">Statut</th>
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
                          <span className="block truncate text-xs text-muted-foreground">{e.email}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-5 py-3">{e.role}</td>
                    <td className="px-5 py-3 text-muted-foreground">{e.department}</td>
                    <td className="px-5 py-3 tabular-nums text-muted-foreground">
                      {new Date(e.hiredAt).toLocaleDateString("fr-FR")}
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
import { createFileRoute } from "@tanstack/react-router";
import { History, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAudit } from "@/data/hooks";

export const Route = createFileRoute("/audit")({
  head: () => ({
    meta: [
      { title: "Journal d'audit — ArchiPoint." },
      { name: "description", content: "Traçabilité complète des modifications : utilisateur, champ, avant/après, IP." },
      { property: "og:title", content: "Journal d'audit — ArchiPoint." },
      { property: "og:description", content: "Traçabilité des modifications de présence et de configuration." },
      { property: "og:url", content: "/audit" },
    ],
    links: [{ rel: "canonical", href: "/audit" }],
  }),
  component: Page,
});

function Page() {
  const { data } = useAudit();
  const [query, setQuery] = useState("");
  const [user, setUser] = useState("all");

  const users = useMemo(() => [...new Set((data ?? []).map((a) => a.user))], [data]);

  const rows = useMemo(
    () =>
      (data ?? []).filter((a) => {
        const hay = `${a.user} ${a.action} ${a.entity} ${a.field} ${a.before} ${a.after}`.toLowerCase();
        return hay.includes(query.toLowerCase()) && (user === "all" || a.user === user);
      }),
    [data, query, user],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Conformité"
        title="Journal d'audit"
        description="Chaque modification de présence ou de configuration est horodatée, attribuée et conservée."
      />

      <Panel title={`${rows.length} entrées`} description="Historique immuable" bodyClassName="p-0">
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher une action, une entité, une valeur…"
              className="pl-9"
            />
          </div>
          <Select value={user} onValueChange={setUser}>
            <SelectTrigger className="sm:w-52">
              <SelectValue placeholder="Utilisateur" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les utilisateurs</SelectItem>
              {users.map((u) => (
                <SelectItem key={u} value={u}>
                  {u}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {!data ? (
          <div className="p-5">
            <TableSkeleton rows={9} cols={6} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={History} title="Aucune entrée" description="Aucune trace ne correspond à cette recherche." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3 font-normal">Horodatage</th>
                  <th className="px-5 py-3 font-normal">Utilisateur</th>
                  <th className="px-5 py-3 font-normal">Action</th>
                  <th className="px-5 py-3 font-normal">Entité</th>
                  <th className="px-5 py-3 font-normal">Avant → Après</th>
                  <th className="px-5 py-3 font-normal">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((a) => (
                  <tr key={a.id} className="transition-colors hover:bg-surface">
                    <td className="px-5 py-3 tabular-nums text-muted-foreground">
                      {new Date(a.at).toLocaleString("fr-FR")}
                    </td>
                    <td className="px-5 py-3">{a.user}</td>
                    <td className="px-5 py-3">{a.action}</td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {a.entity} · {a.field}
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-muted-foreground line-through">{a.before}</span>{" "}
                      <span className="text-primary">→ {a.after}</span>
                    </td>
                    <td className="px-5 py-3 tabular-nums text-muted-foreground">{a.ip}</td>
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
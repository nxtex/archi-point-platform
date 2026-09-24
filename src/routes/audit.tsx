import { createFileRoute } from "@tanstack/react-router";
import { History, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { matches } from "@/lib/search";

import { EmptyState, PageHeader, Panel, TableSkeleton } from "@/components/kit";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useChangelog } from "@/data/hooks";
import { ChangeTimeline } from "@/components/kit/history";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import type { ChangeScope } from "@/data/store";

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

const SCOPES = [
  { value: "all", label: "Tout" },
  { value: "projet", label: "Projets" },
  { value: "chantier", label: "Chantiers" },
  { value: "tache", label: "Tâches" },
  { value: "employe", label: "Employés" },
  { value: "rh", label: "RH" },
  { value: "evenement", label: "Calendrier" },
  { value: "document", label: "Documents" },
  { value: "parametre", label: "Paramètres" },
] as const;

function Page() {
  const { data } = useChangelog();
  const [query, setQuery] = useState("");
  const [user, setUser] = useState("all");

  const users = useMemo(() => [...new Set((data ?? []).map((a) => a.user))], [data]);

  const rows = useMemo(
    () =>
      (data ?? []).filter((a) => {
        const fields = a.fields.map((f) => [f.field, f.before, f.after]).flat();
        return matches(query, a.user, a.action, a.entityLabel, ...fields) && (user === "all" || a.user === user);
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

      <Panel
        title="Historique par module"
        description="Traçabilité des créations, modifications et suppressions, module par module."
        bodyClassName="p-5"
      >
        <Tabs defaultValue="all">
          <TabsList className="mb-5 flex-wrap">
            {SCOPES.map((s) => (
              <TabsTrigger key={s.value} value={s.value}>
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {SCOPES.map((s) => (
            <TabsContent key={s.value} value={s.value}>
              <ChangeTimeline
                {...(s.value === "all" ? {} : { scope: s.value as ChangeScope })}
                limit={20}
              />
            </TabsContent>
          ))}
        </Tabs>
      </Panel>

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
                    <td className="px-5 py-3 tabular-nums text-muted-foreground">{new Date(a.at).toLocaleString("fr-FR")}</td>
                    <td className="px-5 py-3">{a.user}</td>
                    <td className="px-5 py-3">{a.action}</td>
                    <td className="px-5 py-3 text-muted-foreground">{a.entityLabel}</td>
                    <td className="px-5 py-3">
                      {a.fields.length ? (
                        <span>
                          <span className="text-muted-foreground line-through">{a.fields[0]?.before}</span>{" "}
                          <span className="text-primary">→ {a.fields[0]?.after}</span>
                          {a.fields.length > 1 ? " · plusieurs champs" : ""}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-muted-foreground">—</td>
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
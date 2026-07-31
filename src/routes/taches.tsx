import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/taches")({
  head: () => ({
    meta: [
      { title: "Tâches — ArchiPoint." },
      { name: "description", content: "Vue Kanban : à faire, en cours, en revue, terminé." },
      { property: "og:title", content: "Tâches — ArchiPoint." },
      { property: "og:description", content: "Vue Kanban : à faire, en cours, en revue, terminé." },
      { property: "og:url", content: "/taches" },
    ],
    links: [{ rel: "canonical", href: "/taches" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Production" title="Tâches" description="Vue Kanban : à faire, en cours, en revue, terminé." />
      <Panel>
        <EmptyState
          icon={Construction}
          title="Module en cours de finalisation"
          description="Cette section du produit sera livrée dans le prochain lot, avec les mêmes composants premium que le reste de la plateforme."
        />
      </Panel>
    </div>
  );
}

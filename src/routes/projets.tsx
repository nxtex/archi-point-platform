import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/projets")({
  head: () => ({
    meta: [
      { title: "Projets — ArchiPoint." },
      { name: "description", content: "Budget, statut, priorité, responsable et progression de chaque projet." },
      { property: "og:title", content: "Projets — ArchiPoint." },
      { property: "og:description", content: "Budget, statut, priorité, responsable et progression de chaque projet." },
      { property: "og:url", content: "/projets" },
    ],
    links: [{ rel: "canonical", href: "/projets" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Production" title="Projets" description="Budget, statut, priorité, responsable et progression de chaque projet." />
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

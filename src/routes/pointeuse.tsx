import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/pointeuse")({
  head: () => ({
    meta: [
      { title: "Géo-pointeuse — ArchiPoint." },
      { name: "description", content: "Pointage GPS avec rayon autorisé, validation de position et historique." },
      { property: "og:title", content: "Géo-pointeuse — ArchiPoint." },
      { property: "og:description", content: "Pointage GPS avec rayon autorisé, validation de position et historique." },
      { property: "og:url", content: "/pointeuse" },
    ],
    links: [{ rel: "canonical", href: "/pointeuse" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Terrain" title="Géo-pointeuse" description="Pointage GPS avec rayon autorisé, validation de position et historique." />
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

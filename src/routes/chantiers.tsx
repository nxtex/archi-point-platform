import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { EmptyState, PageHeader, Panel } from "@/components/kit";

export const Route = createFileRoute("/chantiers")({
  head: () => ({
    meta: [
      { title: "Chantiers — ArchiPoint." },
      { name: "description", content: "Suivi des chantiers : responsable, équipe affectée, localisation, avancement et priorité." },
      { property: "og:title", content: "Chantiers — ArchiPoint." },
      { property: "og:description", content: "Suivi des chantiers : responsable, équipe affectée, localisation, avancement et priorité." },
      { property: "og:url", content: "/chantiers" },
    ],
    links: [{ rel: "canonical", href: "/chantiers" }],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Terrain" title="Chantiers" description="Suivi des chantiers : responsable, équipe affectée, localisation, avancement et priorité." />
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
